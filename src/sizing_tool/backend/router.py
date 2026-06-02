from databricks.sdk.service.iam import User as UserOut
from fastapi import Response

from .core import Dependencies, create_router
from .excel import ExportRequest, build_sizing_workbook
# Import the use_case models so SQLModel knows about the tables at startup,
# and pull in the CRUD routes for inclusion below.
from . import use_case_models as _use_case_models  # noqa: F401
from .use_case_router import router as use_case_router
from .models import (
    EtlDevSizingIn,
    EtlDevSizingOut,
    EtlSizingIn,
    EtlSizingOut,
    VersionOut,
    calculate_etl_dev_sizing,
    calculate_etl_sizing,
)
from .sql_sizing import (
    BiDailyInputs,
    BiDailyOut,
    SqlDevSizingIn,
    SqlDevSizingOut,
    SqlSizingIn,
    SqlSizingOut,
    calculate_bi_daily_sizing,
    calculate_sql_dev_sizing,
    calculate_sql_sizing,
)
from .aiml_sizing import (
    ModelServingIn,
    ModelServingOut,
    ModelTrainingIn,
    ModelTrainingOut,
    calculate_model_serving,
    calculate_model_training,
)

router = create_router()


@router.get("/version", response_model=VersionOut, operation_id="version")
async def version(config: Dependencies.Config):
    return VersionOut.from_metadata(brand_name=config.brand_name)


@router.get("/current-user", response_model=UserOut, operation_id="currentUser")
def me(user_ws: Dependencies.UserClient):
    return user_ws.current_user.me()


@router.post("/etl/size", response_model=EtlSizingOut, operation_id="estimateEtl")
def estimate_etl(inp: EtlSizingIn) -> EtlSizingOut:
    return calculate_etl_sizing(inp)


@router.post("/etl/dev-size", response_model=EtlDevSizingOut, operation_id="estimateEtlDev")
def estimate_etl_dev(inp: EtlDevSizingIn) -> EtlDevSizingOut:
    return calculate_etl_dev_sizing(inp)


@router.post("/sql/size", response_model=SqlSizingOut, operation_id="estimateSql")
def estimate_sql(inp: SqlSizingIn) -> SqlSizingOut:
    return calculate_sql_sizing(inp)


@router.post("/sql/dev-size", response_model=SqlDevSizingOut, operation_id="estimateSqlDev")
def estimate_sql_dev(inp: SqlDevSizingIn) -> SqlDevSizingOut:
    return calculate_sql_dev_sizing(inp)


@router.post("/bi/daily-size", response_model=BiDailyOut, operation_id="estimateBiDaily")
def estimate_bi_daily(inp: BiDailyInputs) -> BiDailyOut:
    return calculate_bi_daily_sizing(inp)


@router.post("/aiml/train-size", response_model=ModelTrainingOut, operation_id="estimateModelTraining")
def estimate_model_training(inp: ModelTrainingIn) -> ModelTrainingOut:
    return calculate_model_training(inp)


@router.post("/aiml/serve-size", response_model=ModelServingOut, operation_id="estimateModelServing")
def estimate_model_serving(inp: ModelServingIn) -> ModelServingOut:
    return calculate_model_serving(inp)


@router.post("/export/xlsx", operation_id="exportXlsx")
def export_xlsx(req: ExportRequest, config: Dependencies.Config) -> Response:
    content = build_sizing_workbook(req)
    # Slugify the brand name for a safe filename (lowercase, alnum + hyphen)
    import re as _re
    brand_slug = _re.sub(r"[^a-z0-9]+", "-", config.brand_name.lower()).strip("-") or "sizing"
    filename = f"{brand_slug}-sizing.xlsx"
    return Response(
        content=content,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"'
        },
    )
