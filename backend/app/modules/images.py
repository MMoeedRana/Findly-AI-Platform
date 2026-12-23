"""Image upload, delete and file serving. Files are served by id, never by a client-supplied path."""

import logging
import uuid

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, UploadFile, status
from fastapi.responses import FileResponse, Response
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.deps import get_current_user, get_optional_user
from app.models import EmbeddingStatus, ItemImage, ReportType, User
from app.schemas import ImageOut, Kind
from app.services.reports import EDITABLE, can_view, get_owned
from app.services.jobs import enqueue
from app.services.storage import ImageRejected, dhash, hamming, StorageError, StorageNotConfigured, get_storage, new_storage_key, validate_image

router = APIRouter(prefix="/images", tags=["images"])


async def save_images(db: Session, report, kind: str, files: list[UploadFile]) -> list[ItemImage]:
    """Validate everything first so a bad file never leaves a half-saved report."""
    settings = get_settings()
    if len(report.images) + len(files) > settings.max_images_per_report:
        raise HTTPException(422, f"A report can have at most {settings.max_images_per_report} images")
    checked = []
    for f in files:
        data = await f.read(settings.max_image_bytes + 1)
        try:
            checked.append((data, validate_image(data)))
        except ImageRejected as exc:
            raise HTTPException(422, str(exc)) from None
    # Duplicate detection by perceptual hash: the same photo twice in one report adds no information. This says nothing about ownership.
    seen = [i.phash for i in report.images if i.phash]
    hashes = []
    for data, _ in checked:
        h = dhash(data)
        if any(hamming(h, o) <= 3 for o in seen):
            raise HTTPException(422, "One of these photos duplicates a photo already in this report")
        seen.append(h)
        hashes.append(h)
    saved = []
    try:
        storage = get_storage()
        for (data, info), h in zip(checked, hashes):
            key = new_storage_key(info.ext)
            storage.save(key, data)
            img = ItemImage(report_type=ReportType(kind), image_url="", storage_key=key, image_mime_type=info.mime, image_size=info.size,
                            image_embedding_status=EmbeddingStatus.pending, phash=h, **{f"{kind}_report_id": report.id})
            db.add(img)
            db.flush()
            img.image_url = f"/api/v1/images/{img.id}/file"
            saved.append(img)
    except StorageNotConfigured as exc:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, str(exc)) from None
    except StorageError as exc:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, str(exc)) from None
    return saved


def delete_files(keys: list[str]) -> None:
    """Best effort: a storage problem is logged and never blocks the database change (the file may stay orphaned)."""
    try:
        storage = get_storage()
        for key in keys:
            storage.delete(key)
    except Exception:  # noqa: BLE001
        logging.getLogger("findly.storage").warning("Could not delete %d stored file(s)", len(keys), exc_info=True)


@router.post("/{kind}/{report_id}", response_model=list[ImageOut], status_code=status.HTTP_201_CREATED)
async def upload(kind: Kind, report_id: uuid.UUID, files: list[UploadFile], tasks: BackgroundTasks,
                 user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    report = get_owned(db, kind, report_id, user)
    if report.status not in EDITABLE:
        raise HTTPException(status.HTTP_409_CONFLICT, "This report can no longer be edited")
    saved = await save_images(db, report, kind, files)
    db.commit()
    enqueue(kind, report.id, tasks)
    return [ImageOut(id=i.id, url=i.image_url) for i in saved]


@router.delete("/{image_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_image(image_id: uuid.UUID, tasks: BackgroundTasks, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    img = db.get(ItemImage, image_id)
    if not img:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Image not found")
    kind = img.report_type.value
    report = get_owned(db, kind, img.lost_report_id or img.found_report_id, user)
    delete_files([img.storage_key])
    db.delete(img)
    db.commit()
    enqueue(kind, report.id, tasks)


@router.get("/{image_id}/file")
def image_file(image_id: uuid.UUID, w: int | None = Query(None, ge=64, le=1200), user: User | None = Depends(get_optional_user), db: Session = Depends(get_db)):
    img = db.get(ItemImage, image_id)
    report = img and (img.lost_report or img.found_report)
    if not img or not report or not can_view(report, user):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Image not found")
    headers = {"Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff"}
    try:
        storage = get_storage()
        path = storage.path(img.storage_key)
        if path and not w:
            return FileResponse(path, media_type=img.image_mime_type, headers=headers)
        data = path.read_bytes() if path else storage.read(img.storage_key)
        if w:  # thumbnail: resized on the fly after the same privacy check, never stored publicly
            data = _thumbnail(data, w)
            return Response(data, media_type="image/jpeg", headers=headers)  # cloud storage: bytes are fetched with a signed request, after the privacy check above
    except StorageNotConfigured as exc:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, str(exc)) from None
    except StorageError as exc:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, str(exc)) from None
    except FileNotFoundError:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Image file is missing") from None
    return Response(data, media_type=img.image_mime_type, headers=headers)


def _thumbnail(data: bytes, width: int) -> bytes:
    import io  # noqa: PLC0415

    from PIL import Image  # noqa: PLC0415

    with Image.open(io.BytesIO(data)) as im:
        im = im.convert("RGB")
        im.thumbnail((width, width * 3))
        out = io.BytesIO()
        im.save(out, "JPEG", quality=80, optimize=True)
        return out.getvalue()
