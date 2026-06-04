from __future__ import annotations

import logging
from importlib import resources
from pathlib import Path
from typing import ClassVar

from dotenv import load_dotenv
from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

from ..._metadata import app_name, app_slug

# --- Config ---

project_root = Path(__file__).parent.parent.parent.parent.parent
env_file = project_root / ".env"

if env_file.exists():
    load_dotenv(dotenv_path=env_file)


class AppConfig(BaseSettings):
    model_config: ClassVar[SettingsConfigDict] = SettingsConfigDict(
        env_file=env_file,
        env_prefix=f"{app_slug.upper()}_",
        extra="ignore",
        env_nested_delimiter="__",
    )
    app_name: str = Field(default=app_name)
    brand_name: str = Field(
        default="Barclays",
        description=(
            "Display name used in the export filename. Defaults to Barclays since "
            "this app is built for them; override via SIZING_TOOL_BRAND_NAME env "
            "var if you fork the repo for a different deployment."
        ),
    )
    # When false (default), FastAPI's interactive `/docs`, `/redoc`, and
    # `/openapi.json` endpoints are disabled so deployed users can't enumerate
    # the API surface. Set SIZING_TOOL_EXPOSE_DOCS=true in local dev if you
    # need them.
    expose_docs: bool = Field(default=False)

    @property
    def static_assets_path(self) -> Path:
        return Path(str(resources.files(app_slug))).joinpath("__dist__")

    def __hash__(self) -> int:
        return hash(self.app_name)


# --- Logger ---

logger = logging.getLogger(app_name)
