"""Image upload, delete and file serving. Files are served by id, never by a client-supplied path."""

import uuid

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.deps import get_current_user, get_optional_user
from app.models import EmbeddingStatus, ItemImage, ReportType, User
from app.schemas import ImageOut, Kind
from app.services.reports import EDITABLE, can_view, get_owned, run_processing
from app.services.storage import ImageRejected, StorageNotConfigured, get_storage, new_storage_key, validate_image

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
    storage, saved = get_storage(), []
    try:
        for data, info in checked:
            key = new_storage_key(info.ext)
            storage.save(key, data)
            img = ItemImage(report_type=ReportType(kind), image_url="", storage_key=key, image_mime_type=info.mime, image_size=info.size,
                            image_embedding_status=EmbeddingStatus.pending, **{f"{kind}_report_id": report.id})
            db.add(img)
            db.flush()
            img.image_url = f"/api/v1/images/{img.id}/file"
            saved.append(img)
    except StorageNotConfigured as exc:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, str(exc)) from None
    return saved


@router.post("/{kind}/{report_id}", response_model=list[ImageOut], status_code=status.HTTP_201_CREATED)
async def upload(kind: Kind, report_id: uuid.UUID, files: list[UploadFile], tasks: BackgroundTasks,
                 user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    report = get_owned(db, kind, report_id, user)
    if report.status not in EDITABLE:
        raise HTTPException(status.HTTP_409_CONFLICT, "This report can no longer be edited")
    saved = await save_images(db, report, kind, files)
    db.commit()
    tasks.add_task(run_processing, kind, report.id)
    return [ImageOut(id=i.id, url=i.image_url) for i in saved]


@router.delete("/{image_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_image(image_id: uuid.UUID, tasks: BackgroundTasks, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    img = db.get(ItemImage, image_id)
    if not img:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Image not found")
    kind = img.report_type.value
    report = get_owned(db, kind, img.lost_report_id or img.found_report_id, user)
    try:
        get_storage().delete(img.storage_key)
    except StorageNotConfigured:
        pass
    db.delete(img)
    db.commit()
    tasks.add_task(run_processing, kind, report.id)


@router.get("/{image_id}/file")
def image_file(image_id: uuid.UUID, user: User | None = Depends(get_optional_user), db: Session = Depends(get_db)):
    img = db.get(ItemImage, image_id)
    report = img and (img.lost_report or img.found_report)
    if not img or not report or not can_view(report, user):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Image not found")
    try:
        path = get_storage().path(img.storage_key)
    except StorageNotConfigured as exc:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, str(exc)) from None
    if not path:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Image file is missing")
    return FileResponse(path, media_type=img.image_mime_type, headers={"Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff"})
