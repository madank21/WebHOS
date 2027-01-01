from pathlib import Path

from pydantic import Field, SecretStr, field_validator
from pydantic_settings import BaseSettings

class Settings(BaseSettings):
    PGHOST: str = "localhost"
    PGPORT: int = 5432
    PGDATABASE: str = "hospital_records_db"

    HOSPITAL_DATA_KEY: SecretStr = Field(min_length=32)
    SESSION_SECRET: SecretStr = Field(min_length=32)
    CORS_ORIGINS: list[str] = ["http://localhost:5173", "http://127.0.0.1:5173"]
    SESSION_IDLE_TIMEOUT_SECONDS: int = Field(default=1800, ge=60)
    SESSION_COOKIE_SECURE: bool = False
    BACKUP_MANIFEST_PATH: Path = Path(r"D:\pg_backups\base_latest.json")

    @field_validator("HOSPITAL_DATA_KEY", "SESSION_SECRET")
    @classmethod
    def reject_example_secrets(cls, value: SecretStr) -> SecretStr:
        if value.get_secret_value().startswith("replace_with_"):
            raise ValueError("Replace the example secret with a unique random value.")
        return value

    class Config:
        env_file = ".env"
        extra = "ignore"

settings = Settings()
