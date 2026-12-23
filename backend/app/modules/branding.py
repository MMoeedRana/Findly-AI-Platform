"""Platform branding: name, colors and navigation links. Anyone can read it; only administrators can change it."""

import base64
import io
import re
from typing import Literal

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from PIL import Image, UnidentifiedImageError
from pydantic import BaseModel, Field, field_validator
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import require_admin
from app.models import PlatformSetting, User
from app.services.records import audit

router = APIRouter(tags=["branding"])
KEY = "branding"
HEX = re.compile(r"^#[0-9a-fA-F]{6}$")
COLOR_KEYS = ("primary", "accent", "sidebar", "footer", "background", "text", "card", "border", "muted")
ICONS = ("home", "search", "info", "help", "dashboard", "lost", "found", "reports", "matches", "claims", "bell", "user", "settings", "users", "flag", "gavel", "chart", "palette", "link")

DEFAULT_COLORS = {"primary": "#4f46e5", "accent": "#0d9488", "sidebar": "#0f1b3d", "footer": "#0a1230", "background": "#f4f6fa", "text": "#0f172a", "card": "#ffffff", "border": "#e2e8f0", "muted": "#64748b"}


def _l(label: str, href: str, icon: str, visible: bool = True) -> dict:
    return {"label": label, "href": href, "icon": icon, "visible": visible}


DEFAULT_LINKS = {
    "public": [_l("Home", "/", "home"), _l("Search items", "/search", "search"), _l("About", "/about", "info"), _l("Help", "/help", "help")],
    "user": [_l("Dashboard", "/dashboard", "dashboard"), _l("Report Lost", "/report/lost", "lost"), _l("Report Found", "/report/found", "found"), _l("My Reports", "/reports", "reports"), _l("Matches", "/matches", "matches"),
             _l("Claims", "/claims", "claims"), _l("Notifications", "/notifications", "bell"), _l("Profile", "/profile", "user"), _l("Settings", "/settings", "settings")],
    "admin": [_l("Overview", "/admin", "dashboard"), _l("Users", "/admin/users", "users"), _l("Reports", "/admin/reports", "flag"), _l("Claims", "/admin/claims", "gavel"), _l("Matches", "/admin/matches", "matches"), _l("AI processing", "/admin/ai", "chart"),
              _l("Analytics", "/admin/analytics", "chart"), _l("Branding", "/admin/branding", "palette"), _l("Settings", "/admin/settings", "settings")],
}
# Links an administrator can never hide or remove, so the branding page cannot be locked out.
REQUIRED_ADMIN = ("/admin", "/admin/branding")
DEFAULTS = {"name": "Findly AI", "tagline": "A smart lost and found platform for universities. AI-assisted suggestions help people find their belongings faster.",
            "footer_text": "Final year project, Department of Computer Science.", "colors": DEFAULT_COLORS, "links": DEFAULT_LINKS, "logo": None, "favicon": None}


class BrandLink(BaseModel):
    label: str = Field(min_length=1, max_length=30)
    href: str = Field(min_length=1, max_length=200)
    icon: Literal[ICONS] = "link"  # type: ignore[valid-type]
    visible: bool = True

    @field_validator("label")
    @classmethod
    def _label(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("must not be empty")
        return v

    @field_validator("href")
    @classmethod
    def _href(cls, v: str) -> str:
        v = v.strip()
        # Only site-internal paths or https links. Blocks javascript:, data: and protocol-relative links.
        if not ((v.startswith("/") and not v.startswith("//")) or v.startswith("https://")) or " " in v:
            raise ValueError("must start with / or https://")
        return v


class BrandLinks(BaseModel):
    public: list[BrandLink] = Field(max_length=10)
    user: list[BrandLink] = Field(max_length=14)
    admin: list[BrandLink] = Field(max_length=14)


class Branding(BaseModel):
    name: str = Field(min_length=2, max_length=40)
    tagline: str = Field(max_length=200)
    footer_text: str = Field(max_length=160)
    colors: dict[str, str]
    links: BrandLinks
    logo: str | None = None  # data URI written only by the upload endpoints, never accepted from the PUT body
    favicon: str | None = None

    @field_validator("name", "tagline", "footer_text")
    @classmethod
    def _strip(cls, v: str) -> str:
        return v.strip()

    @field_validator("colors")
    @classmethod
    def _colors(cls, v: dict[str, str]) -> dict[str, str]:
        if set(v) != set(COLOR_KEYS):
            raise ValueError(f"must contain exactly: {', '.join(COLOR_KEYS)}")
        bad = [k for k, c in v.items() if not HEX.match(c)]
        if bad:
            raise ValueError(f"must be #rrggbb hex values: {', '.join(bad)}")
        return {k: c.lower() for k, c in v.items()}


def _ensure_required(links: list[dict]) -> list[dict]:
    out = [dict(l) for l in links]
    for i, req in enumerate(REQUIRED_ADMIN):
        found = next((l for l in out if l["href"] == req), None)
        if found:
            found["visible"] = True
        else:
            default = next(l for l in DEFAULT_LINKS["admin"] if l["href"] == req)
            out.insert(min(i, len(out)), dict(default))
    return out


def load(db: Session) -> dict:
    row = db.get(PlatformSetting, KEY)
    stored = row.value if row else {}
    try:
        merged = Branding.model_validate({**DEFAULTS, **stored, "colors": {**DEFAULT_COLORS, **stored.get("colors", {})}, "links": {**DEFAULT_LINKS, **stored.get("links", {})}}).model_dump()
    except ValueError:
        merged = Branding.model_validate(DEFAULTS).model_dump()  # a damaged row never breaks the site
    merged["links"]["admin"] = _ensure_required(merged["links"]["admin"])
    return merged


@router.get("/branding", response_model=Branding)
def get_branding(db: Session = Depends(get_db)):
    return load(db)


@router.put("/admin/branding", response_model=Branding)
def save_branding(body: Branding, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    data = body.model_dump()
    data["links"]["admin"] = _ensure_required(data["links"]["admin"])
    row = db.get(PlatformSetting, KEY)
    data["logo"], data["favicon"] = (row.value.get("logo"), row.value.get("favicon")) if row else (None, None)  # images change only via upload
    if row:
        row.value = data
    else:
        db.add(PlatformSetting(key=KEY, value=data))
    audit(db, admin.id, "branding_updated", "platform_settings", None, {"name": data["name"]})
    db.commit()
    return load(db)


@router.post("/admin/branding/reset", response_model=Branding)
def reset_branding(admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    row = db.get(PlatformSetting, KEY)
    if row:
        db.delete(row)
    audit(db, admin.id, "branding_reset", "platform_settings")
    db.commit()
    return load(db)


MAX_UPLOAD = 2 * 1024 * 1024
IMAGE_RULES = {"logo": (256, "PNG"), "favicon": (64, "PNG")}  # max edge in px, stored format


def _normalise(raw: bytes, edge: int) -> str:
    """Decode with Pillow (rejects non-images and SVG), drop metadata, shrink and re-encode as PNG. Returns a data URI."""
    try:
        img = Image.open(io.BytesIO(raw))
        img.load()
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "That file is not a valid PNG, JPEG, WebP or ICO image")
    if img.format not in ("PNG", "JPEG", "WEBP", "ICO"):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Use a PNG, JPEG, WebP or ICO image")
    img = img.convert("RGBA")
    img.thumbnail((edge, edge))
    out = io.BytesIO()
    img.save(out, "PNG", optimize=True)
    return "data:image/png;base64," + base64.b64encode(out.getvalue()).decode()


def _set_image(db: Session, admin: User, field: str, value: str | None) -> dict:
    row = db.get(PlatformSetting, KEY)
    data = dict(row.value) if row else {}
    data[field] = value
    if row:
        row.value = data
    else:
        db.add(PlatformSetting(key=KEY, value=data))
    audit(db, admin.id, f"branding_{field}_{'set' if value else 'removed'}", "platform_settings", None)
    db.commit()
    return load(db)


@router.post("/admin/branding/{field}", response_model=Branding)
async def upload_brand_image(field: Literal["logo", "favicon"], file: UploadFile = File(...), admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    raw = await file.read(MAX_UPLOAD + 1)
    if len(raw) > MAX_UPLOAD:
        raise HTTPException(status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, "The image must be 2 MB or smaller")
    return _set_image(db, admin, field, _normalise(raw, IMAGE_RULES[field][0]))


@router.delete("/admin/branding/{field}", response_model=Branding)
def remove_brand_image(field: Literal["logo", "favicon"], admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    return _set_image(db, admin, field, None)
