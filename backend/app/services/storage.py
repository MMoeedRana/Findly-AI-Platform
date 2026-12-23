"""Image validation and storage adapters. Metadata lives in PostgreSQL, bytes live in storage."""

import io
import logging
import re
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


class StorageError(RuntimeError):
    """The storage backend failed (network, credentials, quota). The message is safe to show."""


KEY_PATTERN = re.compile(r"^[0-9a-f]{32}\.(jpg|png|webp)$")


class CloudinaryStorage:
    """Cloudinary adapter. Images are uploaded with type "authenticated", so they have no public URL.

    The API still serves every image through /images/{id}/file after the privacy check, and downloads the bytes
    from Cloudinary with a signed request. If a file exists in the local upload directory (uploaded before switching
    providers) it is used first, so local and Cloudinary storage can be mixed safely.
    """

    def __init__(self, cloud_name: str, api_key: str, api_secret: str, folder: str = "findly", legacy: "LocalStorage | None" = None):
        if not (cloud_name and api_key and api_secret):
            raise StorageNotConfigured("Cloudinary needs CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET.")
        self.opts = {"cloud_name": cloud_name, "api_key": api_key, "api_secret": api_secret, "secure": True}
        self.folder = folder.strip("/") or "findly"
        self.legacy = legacy

    def _id(self, key: str) -> tuple[str, str]:
        if not KEY_PATTERN.match(key):
            raise ValueError("Invalid storage key")
        stem, ext = key.rsplit(".", 1)
        return f"{self.folder}/{stem}", ext

    def save(self, key: str, data: bytes) -> None:
        import cloudinary.uploader
        public_id, _ = self._id(key)
        try:
            cloudinary.uploader.upload(data, public_id=public_id, type="authenticated", resource_type="image", overwrite=False, unique_filename=False, use_filename=False, **self.opts)
        except Exception:  # noqa: BLE001 - SDK raises several types; details go to the log only
            log.exception("Cloudinary upload failed")
            raise StorageError("Image storage is temporarily unavailable. Please try again.") from None

    def read(self, key: str) -> bytes:
        if self.legacy and self.legacy.path(key):
            return self.legacy.read(key)
        import cloudinary.utils
        import httpx
        public_id, ext = self._id(key)
        try:
            url = cloudinary.utils.private_download_url(public_id, ext, resource_type="image", type="authenticated", **self.opts)
            res = httpx.get(url, timeout=20, follow_redirects=True)
        except Exception:  # noqa: BLE001
            log.exception("Cloudinary download failed")
            raise StorageError("Image storage is temporarily unavailable. Please try again.") from None
        if res.status_code == 404:
            raise FileNotFoundError(key)
        if res.status_code != 200:
            log.error("Cloudinary download returned %s", res.status_code)
            raise StorageError("Image storage is temporarily unavailable. Please try again.")
        return res.content

    def path(self, key: str) -> Path | None:
        return self.legacy.path(key) if self.legacy else None  # cloud files have no local path

    def delete(self, key: str) -> None:
        if self.legacy and self.legacy.path(key):
            self.legacy.delete(key)
            return
        import cloudinary.uploader
        public_id, _ = self._id(key)
        try:
            cloudinary.uploader.destroy(public_id, type="authenticated", resource_type="image", invalidate=True, **self.opts)
        except Exception:  # noqa: BLE001
            log.exception("Cloudinary delete failed")
            raise StorageError("Image storage is temporarily unavailable. Please try again.") from None


class UnsupportedStorage:
    """Raised for provider names without an adapter (for example supabase)."""

    def __init__(self, provider: str):
        self.provider = provider

    def _fail(self, *_a, **_k):
        raise StorageNotConfigured(f"Storage provider '{self.provider}' is not supported. Use STORAGE_PROVIDER=local or cloudinary.")

    save = read = path = delete = _fail


def get_storage() -> Storage:
    s = get_settings()
    if s.storage_provider == "local":
        return LocalStorage(s.local_upload_directory)
    if s.storage_provider == "cloudinary":
        legacy_dir = Path(s.local_upload_directory)
        return CloudinaryStorage(s.cloudinary_cloud_name, s.cloudinary_api_key, s.cloudinary_api_secret, s.cloudinary_folder, LocalStorage(str(legacy_dir)) if legacy_dir.is_dir() else None)
    return UnsupportedStorage(s.storage_provider)


def new_storage_key(ext: str) -> str:
    return f"{uuid.uuid4().hex}.{ext}"


def dhash(data: bytes) -> str:
    """64-bit difference hash (16 hex chars). Similar-looking images give hashes with a small Hamming distance."""
    import io  # noqa: PLC0415

    from PIL import Image  # noqa: PLC0415

    with Image.open(io.BytesIO(data)) as img:
        px = list(img.convert("L").resize((9, 8), Image.Resampling.LANCZOS).getdata())
    bits = 0
    for row in range(8):
        for col in range(8):
            bits = (bits << 1) | (px[row * 9 + col] > px[row * 9 + col + 1])
    return f"{bits:016x}"


def hamming(a: str, b: str) -> int:
    return bin(int(a, 16) ^ int(b, 16)).count("1")
