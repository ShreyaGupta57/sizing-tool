"""CRUD endpoints for use cases + per-user settings."""

from __future__ import annotations

from datetime import datetime, timezone
from fastapi import HTTPException
from sqlmodel import select

from .core import Dependencies, create_router
from .use_case_models import (
    UseCase,
    UseCaseIn,
    UseCaseList,
    UseCaseOut,
    UserSettings,
    UserSettingsIn,
    UserSettingsOut,
)

router = create_router()


def _email_from_user(user_ws) -> str:
    me = user_ws.current_user.me()
    if me.emails:
        for e in me.emails:
            if e.value:
                return e.value
    if me.user_name:
        return me.user_name
    raise HTTPException(status_code=401, detail="Could not resolve user email")


def _to_out(row: UseCase) -> UseCaseOut:
    return UseCaseOut(
        id=row.id,
        name=row.name,
        region=row.region or "eu-west-2",
        workloads=row.workloads,
        created_at=row.created_at,
        updated_at=row.updated_at,
    )


@router.get(
    "/use-cases",
    response_model=UseCaseList,
    operation_id="listUseCases",
)
def list_use_cases(
    session: Dependencies.Session,
    user_ws: Dependencies.UserClient,
) -> UseCaseList:
    email = _email_from_user(user_ws)
    rows = session.exec(
        select(UseCase).where(UseCase.user_email == email).order_by(UseCase.created_at)
    ).all()
    return UseCaseList(use_cases=[_to_out(r) for r in rows])


@router.post(
    "/use-cases",
    response_model=UseCaseOut,
    operation_id="createUseCase",
)
def create_use_case(
    payload: UseCaseIn,
    session: Dependencies.Session,
    user_ws: Dependencies.UserClient,
) -> UseCaseOut:
    email = _email_from_user(user_ws)
    # Frontend may supply an id (preserves the locally-generated UUID across
    # localStorage migrations); if it collides with an existing row owned by
    # the same user, treat as update — keeps the sync layer idempotent.
    region = payload.region or "eu-west-2"
    if payload.id:
        existing = session.get(UseCase, payload.id)
        if existing and existing.user_email == email:
            existing.name = payload.name
            existing.region = region
            existing.workloads = payload.workloads
            existing.updated_at = datetime.now(timezone.utc)
            session.add(existing)
            session.commit()
            session.refresh(existing)
            return _to_out(existing)
        row = UseCase(
            id=payload.id,
            user_email=email,
            name=payload.name,
            region=region,
            workloads=payload.workloads,
        )
    else:
        row = UseCase(
            user_email=email,
            name=payload.name,
            region=region,
            workloads=payload.workloads,
        )
    session.add(row)
    session.commit()
    session.refresh(row)
    return _to_out(row)


@router.put(
    "/use-cases/{use_case_id}",
    response_model=UseCaseOut,
    operation_id="updateUseCase",
)
def update_use_case(
    use_case_id: str,
    payload: UseCaseIn,
    session: Dependencies.Session,
    user_ws: Dependencies.UserClient,
) -> UseCaseOut:
    email = _email_from_user(user_ws)
    row = session.get(UseCase, use_case_id)
    if not row or row.user_email != email:
        raise HTTPException(status_code=404, detail="Use case not found")
    row.name = payload.name
    if payload.region:
        row.region = payload.region
    row.workloads = payload.workloads
    row.updated_at = datetime.now(timezone.utc)
    session.add(row)
    session.commit()
    session.refresh(row)
    return _to_out(row)


@router.delete(
    "/use-cases/{use_case_id}",
    operation_id="deleteUseCase",
)
def delete_use_case(
    use_case_id: str,
    session: Dependencies.Session,
    user_ws: Dependencies.UserClient,
) -> dict[str, bool]:
    email = _email_from_user(user_ws)
    row = session.get(UseCase, use_case_id)
    if not row or row.user_email != email:
        raise HTTPException(status_code=404, detail="Use case not found")
    session.delete(row)
    session.commit()
    return {"ok": True}


# --- User settings ---


@router.get(
    "/user-settings",
    response_model=UserSettingsOut,
    operation_id="getUserSettings",
)
def get_user_settings(
    session: Dependencies.Session,
    user_ws: Dependencies.UserClient,
) -> UserSettingsOut:
    email = _email_from_user(user_ws)
    row = session.get(UserSettings, email)
    if not row:
        row = UserSettings(user_email=email)
        session.add(row)
        session.commit()
        session.refresh(row)
    return UserSettingsOut(region=row.region, has_seeded_example=row.has_seeded_example)


@router.put(
    "/user-settings",
    response_model=UserSettingsOut,
    operation_id="updateUserSettings",
)
def update_user_settings(
    payload: UserSettingsIn,
    session: Dependencies.Session,
    user_ws: Dependencies.UserClient,
) -> UserSettingsOut:
    email = _email_from_user(user_ws)
    row = session.get(UserSettings, email)
    if not row:
        row = UserSettings(user_email=email)
    if payload.region is not None:
        row.region = payload.region
    if payload.has_seeded_example is not None:
        row.has_seeded_example = payload.has_seeded_example
    row.updated_at = datetime.now(timezone.utc)
    session.add(row)
    session.commit()
    session.refresh(row)
    return UserSettingsOut(region=row.region, has_seeded_example=row.has_seeded_example)
