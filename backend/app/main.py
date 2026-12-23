import logging

from fastapi import APIRouter, FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.config import get_settings
from app.modules import admin, auth, branding, claims, images, matching, notifications, reports, saved_searches, users

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
settings = get_settings()

app = FastAPI(title="Findly AI API", version="1.0.0", description="Lost and found API with AI-assisted match suggestions.")
app.add_middleware(CORSMiddleware, allow_origins=[settings.frontend_url], allow_credentials=True, allow_methods=["*"], allow_headers=["*"])


def _error(status_code: int, code: str, message: str, details=None) -> JSONResponse:
    body = {"error": {"code": code, "message": message}}
    if details:
        body["error"]["details"] = details
    return JSONResponse(status_code=status_code, content=body)


@app.exception_handler(HTTPException)
async def http_error(_: Request, exc: HTTPException):
    return _error(exc.status_code, f"http_{exc.status_code}", str(exc.detail))


@app.exception_handler(RequestValidationError)
async def validation_error(_: Request, exc: RequestValidationError):
    details = [{"field": ".".join(str(p) for p in e["loc"][1:]), "message": e["msg"]} for e in exc.errors()]
    return _error(422, "validation_error", "Some fields are invalid", details)


@app.exception_handler(Exception)
async def unhandled_error(_: Request, exc: Exception):
    logging.getLogger("findly").exception("Unhandled error")  # details stay in the server log only
    return _error(500, "internal_error", "Something went wrong. Please try again later.")


api_v1 = APIRouter(prefix="/api/v1")
for module in (auth, users, reports, images, matching, claims, notifications, admin, branding, saved_searches):
    api_v1.include_router(module.router)
api_v1.include_router(reports.stats_router)
app.include_router(api_v1)


@app.get("/health", tags=["system"])
def health() -> dict[str, str]:
    return {"status": "ok"}
