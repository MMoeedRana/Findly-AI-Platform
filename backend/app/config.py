from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Environment-based configuration. No secrets are stored in source code."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+psycopg://findly:findly@localhost:5432/findly"
    jwt_secret_key: str = "change-me"
    access_token_expire_minutes: int = 60
    reset_token_expire_minutes: int = 30
    cookie_secure: bool = False  # set true behind HTTPS
    frontend_url: str = "http://localhost:3000"
    backend_url: str = "http://localhost:8000"
    require_report_review: bool = False  # true: new reports start as pending_review

    # Storage
    storage_provider: str = "local"  # local | cloudinary
    local_upload_directory: str = "./uploads"
    cloudinary_cloud_name: str = ""
    cloudinary_api_key: str = ""
    cloudinary_api_secret: str = ""
    cloudinary_folder: str = "findly"
    max_image_bytes: int = 5 * 1024 * 1024
    max_images_per_report: int = 5

    # Email (optional). Without SMTP_HOST no email is sent.
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_username: str = ""
    smtp_password: str = ""
    smtp_from: str = "no-reply@findly.local"

    # AI. Models are pretrained and downloaded on first use (see README).
    ai_enabled: bool = True
    clip_model_name: str = "ViT-B-32"
    clip_pretrained: str = "laion2b_s34b_b79k"
    text_model_name: str = "sentence-transformers/all-MiniLM-L6-v2"

    # Matching: initial heuristic weights, not scientifically validated.
    weight_image: float = 0.40
    weight_text: float = 0.30
    weight_attributes: float = 0.20
    weight_context: float = 0.10  # location and date compatibility
    threshold_strong: float = 0.75
    threshold_potential: float = 0.55
    threshold_store: float = 0.40  # below this no suggestion is stored
    image_cosine_floor: float = 0.50  # cosine at or below this maps to image score 0
    max_date_gap_days: int = 60
    max_candidates: int = 200
    worker_mode: str = "inline"  # inline: the API process runs jobs; external: only `python -m app.worker` does
    job_max_attempts: int = 3
    job_stale_minutes: int = 10

    # Optional seed admin (only used by `python -m app.seed`)
    seed_admin_email: str = ""
    seed_admin_password: str = ""


@lru_cache
def get_settings() -> Settings:
    return Settings()
