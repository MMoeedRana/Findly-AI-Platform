"""Matching module. Phase 2 implements: CLIP and Sentence Transformers embeddings, scoring and ranking."""

from fastapi import APIRouter, HTTPException, status

router = APIRouter(prefix="/matching", tags=["matching"])


@router.get("/status")
def module_status() -> dict[str, str]:
    """Honest placeholder: the module exists but has no functionality in Phase 1."""
    raise HTTPException(status_code=status.HTTP_501_NOT_IMPLEMENTED, detail="Matching is planned for Phase 2.")
