"""Application configuration.

All deployment-specific values come from environment variables.
See backend/.env.example for the documented variable names.
"""
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_prefix="RMS_", extra="ignore")

    app_name: str = "Repair Shop Management System"
    environment: str = "development"  # development | test | production
    api_prefix: str = "/api/v1"

    # Token lifetimes (seconds)
    access_token_ttl: int = 60 * 30            # 30 minutes
    refresh_token_ttl: int = 60 * 60 * 24 * 14  # 14 days
    reset_token_ttl: int = 60 * 15              # 15 minutes

    # Repository backend: "memory" (mock, pre-DB-approval) or "mysql"
    repository_backend: str = "memory"

    # MySQL settings (used only after schema approval; repository_backend=mysql)
    mysql_host: str = "127.0.0.1"
    mysql_port: int = 3306
    mysql_user: str = "rms_app"
    mysql_password: str = ""
    mysql_database: str = "repair_shop"

    # CORS: comma-separated approved origins
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    # Uploads
    upload_dir: str = "uploads"
    upload_max_bytes: int = 5 * 1024 * 1024  # 5 MB
    upload_allowed_ext: str = ".png,.jpg,.jpeg,.webp,.pdf"

    # Rate limiting (requests per window seconds)
    rate_limit_attempts: int = 10
    rate_limit_window: int = 60

    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    def allowed_upload_exts(self) -> set[str]:
        return {e.strip().lower() for e in self.upload_allowed_ext.split(",") if e.strip()}


settings = Settings()
