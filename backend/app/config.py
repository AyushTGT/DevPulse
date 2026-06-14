from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    NODE_ENV: str = "development"
    PORT: int = 3000
    LOG_LEVEL: str = "info"

    DATABASE_URL: str
    DB_POOL_MIN: int = 2
    DB_POOL_MAX: int = 10

    REDIS_URL: str

    JWT_SECRET: str
    JWT_EXPIRES_IN: str = "24h"

    GITHUB_WEBHOOK_SECRET: str

    GITHUB_CLIENT_ID: str = ""
    GITHUB_CLIENT_SECRET: str = ""
    APP_URL: str = "http://localhost:3000"
    FRONTEND_URL: str = "http://localhost:5173"

    SLACK_WEBHOOK_URL: str | None = None

    SMTP_HOST: str | None = None
    SMTP_PORT: int = 587
    SMTP_USER: str | None = None
    SMTP_PASS: str | None = None
    SMTP_FROM: str = "DevPulse <devpulse@localhost>"

    CORS_ORIGIN: str = "http://localhost:5173"

    GRAFANA_PASSWORD: str = "devpulse_dev"

    @property
    def environment(self) -> str:
        return self.NODE_ENV

    @property
    def port(self) -> int:
        return self.PORT

    @property
    def github_webhook_secret(self) -> str:
        return self.GITHUB_WEBHOOK_SECRET

    @property
    def jwt_secret(self) -> str:
        return self.JWT_SECRET

    @property
    def cors_origins(self) -> list[str]:
        return [o.strip() for o in self.CORS_ORIGIN.split(",")]

    @property
    def smtp_host(self) -> str | None:
        return self.SMTP_HOST

    @property
    def smtp_port(self) -> int:
        return self.SMTP_PORT

    @property
    def smtp_user(self) -> str | None:
        return self.SMTP_USER

    @property
    def smtp_password(self) -> str | None:
        return self.SMTP_PASS

    @property
    def smtp_from(self) -> str:
        return self.SMTP_FROM

    @property
    def is_production(self) -> bool:
        return self.NODE_ENV == "production"

    @property
    def is_test(self) -> bool:
        return self.NODE_ENV == "test"


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
