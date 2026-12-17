"""Embedding service. Pretrained models are loaded lazily and never trained here.

Image: OpenCLIP (default ViT-B-32). Text: Sentence Transformers (default all-MiniLM-L6-v2).
If a model cannot be loaded, ModelUnavailable is raised and the caller records a failed status.
The keyword fallback for text is NOT an AI model and is labeled as such in stored metadata.
"""

import hashlib
import io
import logging
import math
import re
from typing import Protocol

from app.config import get_settings

log = logging.getLogger("findly.embeddings")
KEYWORD_MODEL_ID = "keyword-fallback"
KEYWORD_DIM = 256


class ModelUnavailable(RuntimeError):
    pass


class Embedder(Protocol):
    image_model_id: str
    text_model_id: str

    def embed_image(self, data: bytes) -> list[float]: ...
    def embed_text(self, text: str) -> list[float]: ...


def normalize(vec: list[float]) -> list[float]:
    n = math.sqrt(sum(v * v for v in vec))
    return [v / n for v in vec] if n else vec


def keyword_vector(text: str) -> list[float]:
    """Hashed bag-of-words vector. A transparent fallback, not a trained model."""
    vec = [0.0] * KEYWORD_DIM
    for tok in re.findall(r"[a-z0-9]+", text.lower()):
        h = int(hashlib.md5(tok.encode()).hexdigest(), 16)
        vec[h % KEYWORD_DIM] += 1.0
    return normalize(vec)


class PretrainedEmbedder:
    def __init__(self) -> None:
        s = get_settings()
        self.image_model_id = f"openclip:{s.clip_model_name}:{s.clip_pretrained}"
        self.text_model_id = f"sentence-transformers:{s.text_model_name}"
        self._clip = None
        self._text = None

    def _load_clip(self):
        if self._clip is None:
            s = get_settings()
            try:
                import open_clip  # noqa: PLC0415
                import torch  # noqa: PLC0415

                model, _, preprocess = open_clip.create_model_and_transforms(s.clip_model_name, pretrained=s.clip_pretrained)
                model.eval()
                self._clip = (model, preprocess, torch)
            except Exception as exc:  # missing package, no network, bad name
                raise ModelUnavailable(f"CLIP model unavailable: {type(exc).__name__}") from exc
        return self._clip

    def embed_image(self, data: bytes) -> list[float]:
        from PIL import Image  # noqa: PLC0415

        model, preprocess, torch = self._load_clip()
        with Image.open(io.BytesIO(data)) as img:
            tensor = preprocess(img.convert("RGB")).unsqueeze(0)
        with torch.no_grad():
            feats = model.encode_image(tensor)[0].tolist()
        return normalize(feats)

    def embed_text(self, text: str) -> list[float]:
        if self._text is None:
            try:
                from sentence_transformers import SentenceTransformer  # noqa: PLC0415

                self._text = SentenceTransformer(get_settings().text_model_name)
            except Exception as exc:
                raise ModelUnavailable(f"Text model unavailable: {type(exc).__name__}") from exc
        return normalize(self._text.encode(text).tolist())


class UnavailableEmbedder:
    """Used when AI is disabled. Every call reports the model as unavailable."""

    image_model_id = text_model_id = "disabled"

    def embed_image(self, data: bytes) -> list[float]:
        raise ModelUnavailable("AI is disabled (AI_ENABLED=false)")

    embed_text = embed_image  # type: ignore[assignment]


_embedder: Embedder | None = None


def get_embedder() -> Embedder:
    global _embedder
    if _embedder is None:
        _embedder = PretrainedEmbedder() if get_settings().ai_enabled else UnavailableEmbedder()
    return _embedder
