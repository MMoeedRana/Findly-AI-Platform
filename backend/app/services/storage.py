"""Image validation and storage adapters. Metadata lives in PostgreSQL, bytes live in storage."""

import io
import logging
import uuid
from dataclasses import dataclass
from pathlib import Path
from typing import Protocol

from PIL import Image, UnidentifiedImageError

from app.config import get_settings

log = logging.getLogger("findly.storage")
FORMATS = {"JPEG": ("image/jpeg", "jpg"), "PNG": ("image/png", "png"), "WEBP": ("image/webp", "webp")}
MAX_PIXELS = 40_000_000


class ImageRejected(ValueError):
    """Raised with a safe, user-facing message."""


class StorageNotConfigured(RuntimeError):
    pass


@dataclass
class ValidImage:
    mime: str
    ext: str
    size: int


def validate_image(data: bytes) -> ValidImage:
    """Validate by decoding the bytes. The browser-supplied filename and content type are never trusted."""
    settings = get_settings()
    if not data:
        raise ImageRejected("The file is empty.")
    if len(data) > settings.max_image_bytes:
        raise ImageRejected(f"Each image must be {settings.max_image_bytes // (1024 * 1024)} MB or smaller.")
    try:
        with Image.open(io.BytesIO(data)) as img:
            fmt, (w, h) = img.format, img.size
            if fmt not in FORMATS:
                raise ImageRejected("Only JPEG, PNG or WebP images are allowed.")
            if w * h > MAX_PIXELS:
                raise ImageRejected("The image dimensions are too large.")
            img.verify()
    except ImageRejected:
        raise
    except (UnidentifiedImageError, OSError, SyntaxError, Image.DecompressionBombError):
        raise ImageRejected("The file is not a valid image.") from None
    mime, ext = FORMATS[fmt]
    return ValidImage(mime=mime, ext=ext, size=len(data))


class Storage(Protocol):
    def save(self, key: str, data: bytes) -> None: ...
    def read(self, key: str) -> bytes: ...
    def path(self, key: str) -> Path | None: ...
    def delete(self, key: str) -> None: ...


class LocalStorage:
    def __init__(self, base: str):
        self.base = Path(base).resolve()
        self.base.mkdir(parents=True, exist_ok=True)

    def _safe(self, key: str) -> Path:
        p = (self.base / key).resolve()
        if self.base not in p.parents:  # blocks path traversal
            raise ValueError("Invalid storage key")
        return p

    def save(self, key: str, data: bytes) -> None:
        self._safe(key).write_bytes(data)

    def read(self, key: str) -> bytes:
        return self._safe(key).read_bytes()

    def path(self, key: str) -> Path | None:
        p = self._safe(key)
        return p if p.is_file() else None

    def delete(self, key: str) -> None:
        self._safe(key).unlink(missing_ok=True)


class CloudStorage:
    """Placeholder adapter for Cloudinary or Supabase Storage. It needs credentials that are not configured."""

    def __init__(self, provider: str):
        self.provider = provider

    def _fail(self, *_a, **_k):
        raise StorageNotConfigured(f"Storage provider '{self.provider}' is not configured. Use STORAGE_PROVIDER=local.")

    save = read = path = delete = _fail


def get_storage() -> Storage:
    s = get_settings()
    if s.storage_provider == "local":
        return LocalStorage(s.local_upload_directory)
    return CloudStorage(s.storage_provider)


def new_storage_key(ext: str) -> str:
    return f"{uuid.uuid4().hex}.{ext}"
