from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Environment-based configuration. No secrets are stored in source code."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+psycopg://findly:findly@localhost:5432/findly"
    jwt_secret_key: str = "change-me"
    access_token_expire_minutes: int = 60
    frontend_url: str = "http://localhost:3000"
    backend_url: str = "http://localhost:8000"
    storage_provider: str = "local"
    local_upload_directory: str = "./uploads"


@lru_cache
def get_settings() -> Settings:
    return Settings()
