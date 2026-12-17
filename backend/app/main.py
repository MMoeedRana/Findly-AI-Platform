from fastapi import APIRouter, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.modules import admin, auth, claims, images, matching, notifications, reports, users

settings = get_settings()

app = FastAPI(title="Findly AI API", version="0.1.0", description="Phase 1 foundation. Feature modules are implemented in Phase 2.")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.frontend_url],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

api_v1 = APIRouter(prefix="/api/v1")
for module in (auth, users, reports, images, matching, claims, notifications, admin):
    api_v1.include_router(module.router)
app.include_router(api_v1)


@app.get("/health", tags=["system"])
def health() -> dict[str, str]:
    return {"status": "ok", "phase": "1"}
