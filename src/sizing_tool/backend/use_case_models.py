"""SQLModel persistence for use cases.

We store the full workload configuration as a JSON blob on the `UseCase` row.
That keeps the schema simple and lets the workload shape evolve without
running migrations every time we add a sub-toggle.
"""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Optional
from uuid import uuid4

from pydantic import BaseModel
from sqlalchemy import JSON
from sqlmodel import Column, Field, SQLModel


def _iso_now() -> datetime:
    return datetime.now(timezone.utc)


SCHEMA = "sizing_tool"


class UseCase(SQLModel, table=True):
    """A sized use case owned by a single user."""

    __tablename__ = "use_cases"
    __table_args__ = {"schema": SCHEMA}

    id: str = Field(default_factory=lambda: str(uuid4()), primary_key=True)
    user_email: str = Field(index=True, max_length=320, description="Owner — populated from OBO")
    name: str = Field(min_length=1, max_length=200, description="Human-readable use case name")
    region: str = Field(default="eu-west-2", max_length=64, description="AWS region for this use case")
    workloads: dict[str, Any] = Field(
        default_factory=dict,
        sa_column=Column(JSON, nullable=False),
        description="Full workloads config (matches the frontend shape)",
    )
    created_at: datetime = Field(default_factory=_iso_now, index=True)
    updated_at: datetime = Field(default_factory=_iso_now)


class UseCaseOut(BaseModel):
    """API output schema — what we send to the frontend."""

    id: str
    name: str
    region: str
    workloads: dict[str, Any]
    created_at: datetime
    updated_at: datetime


class UseCaseIn(BaseModel):
    """API input schema — what the frontend sends to create / update."""

    id: Optional[str] = Field(default=None, max_length=64)
    name: str = Field(min_length=1, max_length=200)
    region: Optional[str] = Field(default=None, max_length=64)
    workloads: dict[str, Any]


class UseCaseList(BaseModel):
    use_cases: list[UseCaseOut]


class UserSettings(SQLModel, table=True):
    """Per-user lightweight settings (currently just the AWS region selection)."""

    __tablename__ = "user_settings"
    __table_args__ = {"schema": SCHEMA}

    user_email: str = Field(primary_key=True)
    region: str = Field(default="eu-west-2")
    has_seeded_example: bool = Field(default=False)
    updated_at: datetime = Field(default_factory=_iso_now)


class UserSettingsOut(BaseModel):
    region: str
    has_seeded_example: bool


class UserSettingsIn(BaseModel):
    region: Optional[str] = None
    has_seeded_example: Optional[bool] = None
