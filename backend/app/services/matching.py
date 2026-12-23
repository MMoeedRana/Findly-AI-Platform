"""Explainable matching: image, text, attribute and context (location + date) scores with configurable weights.

All numbers are heuristic similarity scores in [0, 1]. They are not ownership probabilities.
"""

import logging
import math
import re
import uuid
from dataclasses import dataclass, field
from datetime import date

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.config import Settings, get_settings
from app.models import (Claim, EmbeddingStatus, FoundItemReport, ItemCategory, ItemImage, LostItemReport, Match, MatchStatus,
                        NotificationType, ReportStatus)
from app.services import attributes
from app.services.embeddings import KEYWORD_MODEL_ID, Embedder, ModelUnavailable, keyword_vector
from app.services.records import notify
from app.services.storage import get_storage

log = logging.getLogger("findly.matching")
GENERIC = {"item", "items", "thing", "things", "lost", "found", "my", "a", "an", "the", "of", "and", "with", "small", "big", "old", "new"}
OPEN = (ReportStatus.active, ReportStatus.matched)


def tokens(text: str) -> set[str]:
    return {t for t in re.findall(r"[a-z0-9]+", (text or "").lower()) if t not in GENERIC and len(t) > 1}


def jaccard(a: set[str], b: set[str]) -> float:
    return len(a & b) / len(a | b) if a and b else 0.0


def cosine(a: list[float], b: list[float]) -> float:
    if not a or not b or len(a) != len(b):
        return 0.0
    na, nb = math.sqrt(sum(x * x for x in a)), math.sqrt(sum(x * x for x in b))
    return sum(x * y for x, y in zip(a, b)) / (na * nb) if na and nb else 0.0


def image_score(lost: list[list[float]], found: list[list[float]], floor: float) -> float | None:
    """Best valid image pair, blended with the mean of per-image bests so one odd photo cannot dominate."""
    if not lost or not found:
        return None
    norm = lambda c: max(0.0, min(1.0, (c - floor) / (1 - floor)))  # noqa: E731
    per_lost = [max(norm(cosine(a, b)) for b in found) for a in lost]
    best = max(per_lost)
    return best if len(lost) == 1 or len(found) == 1 else 0.7 * best + 0.3 * (sum(per_lost) / len(per_lost))


def text_score(a: list[float] | None, b: list[float] | None) -> float | None:
    return max(0.0, min(1.0, cosine(a, b))) if a and b else None


def attribute_score(lost, found) -> float:
    name = lambda r: getattr(getattr(r, "category", None), "name", "")  # noqa: E731
    return attributes.compare(lost, found, name(lost), name(found)).score


def haversine_km(a, b, c, d) -> float:
    p = math.pi / 180
    h = math.sin((c - a) * p / 2) ** 2 + math.cos(a * p) * math.cos(c * p) * math.sin((d - b) * p / 2) ** 2
    return 12742 * math.asin(math.sqrt(h))


def location_score(lost, found) -> float:
    if None not in (lost.latitude, lost.longitude, found.latitude, found.longitude):
        km = haversine_km(lost.latitude, lost.longitude, found.latitude, found.longitude)
        return max(0.0, min(1.0, 1 - (km - 0.5) / 4.5))
    return jaccard(tokens(lost.approximate_location), tokens(found.approximate_location))


def date_compatibility(lost_date: date, found_date: date, max_gap: int) -> float | None:
    """None means incompatible: found before it was lost, or too long afterwards."""
    gap = (found_date - lost_date).days
    return None if gap < 0 or gap > max_gap else 1 - gap / (max_gap + 1)


@dataclass
class Scores:
    image: float | None = None
    text: float | None = None
    attributes: float = 0.0
    location: float = 0.0
    date: float = 0.0
    combined: float = 0.0
    notes: list[str] = field(default_factory=list)
    attr_notes: list[str] = field(default_factory=list)
    contradiction: bool = False


def combine(sc: Scores, s: Settings) -> Scores:
    """Weighted average over the signals that exist. Missing signals are reported, not guessed."""
    context = 0.5 * sc.date + 0.5 * sc.location
    parts = [(sc.image, s.weight_image, "image"), (sc.text, s.weight_text, "text"), (sc.attributes, s.weight_attributes, "attributes"), (context, s.weight_context, "context")]
    present = [(v, w) for v, w, _ in parts if v is not None]
    total_w = sum(w for _, w in present)
    all_w = sum(w for _, w, _ in parts)
    # Scores built from fewer signals are discounted, so a match with no image or text evidence cannot rank as "strong".
    coverage = total_w / all_w if all_w else 0.0
    sc.combined = (sum(v * w for v, w in present) / total_w) * (0.5 + 0.5 * coverage) if total_w else 0.0
    for v, _, name in parts:
        if v is None:
            sc.notes.append(f"{name} similarity unavailable")
    return sc


def level_for(score: float | None, s: Settings | None = None) -> str:
    s = s or get_settings()
    if score is None:
        return "low"
    return "strong" if score >= s.threshold_strong else "potential" if score >= s.threshold_potential else "low"


def explain(sc: Scores, lost, found) -> str:
    """Only factors that were actually computed are listed, each with its real number."""
    bits = list(sc.attr_notes)
    if sc.image is not None:
        bits.append(f"image similarity {sc.image:.0%}")
    if sc.text is not None:
        bits.append(f"description similarity {sc.text:.0%}")
    bits.append(f"date compatibility {sc.date:.0%}")
    bits.append(f"location overlap {sc.location:.0%}")
    text = "Factors: " + ", ".join(bits) + "."
    if sc.notes:
        text += " Notes: " + ", ".join(sc.notes) + "."
    return text + " This is a similarity suggestion, not proof of ownership."


def score_pair(lost: LostItemReport, found: FoundItemReport, s: Settings) -> Scores | None:
    dc = date_compatibility(lost.lost_date, found.found_date, s.max_date_gap_days)
    if dc is None:
        return None
    attr = attributes.compare(lost, found, lost.category.name if lost.category else "", found.category.name if found.category else "")
    if lost.category_id != found.category_id and lost.category.name not in attributes.compatible_categories(found.category.name):
        return None
    li = [i.embedding for i in lost.images if i.embedding]
    fi = [i.embedding for i in found.images if i.embedding]
    same_model = lost.text_embedding_model and lost.text_embedding_model == found.text_embedding_model
    sc = Scores(
        image=image_score(li, fi, s.image_cosine_floor),
        text=text_score(lost.text_embedding, found.text_embedding) if same_model else None,
        attributes=attr.score, location=location_score(lost, found), date=dc,
    )
    sc.attr_notes, sc.contradiction = attr.notes, attr.contradiction
    sc = combine(sc, s)
    if attr.contradiction:
        sc.combined = min(sc.combined, s.threshold_potential - 0.01)  # contradicting attributes can never rank as potential or strong
        sc.notes.append("attributes contradict, score capped")
    return sc


def report_text(r) -> str:
    return " . ".join(filter(None, [r.title, r.category.name if r.category else "", r.brand, r.color, r.description, r.distinguishing_features]))


def _ensure_embeddings(db: Session, report, embedder: Embedder) -> list[str]:
    """Create missing embeddings. Returns error messages (empty when everything succeeded)."""
    errors: list[str] = []
    try:
        report.text_embedding, report.text_embedding_model = embedder.embed_text(report_text(report)), embedder.text_model_id
    except ModelUnavailable as exc:
        report.text_embedding, report.text_embedding_model = keyword_vector(report_text(report)), KEYWORD_MODEL_ID
        errors.append(f"{exc}; keyword fallback used for text")
    storage = get_storage()
    for img in report.images:
        if img.embedding and img.embedding_model == embedder.image_model_id and img.image_embedding_status == EmbeddingStatus.done:
            continue  # unchanged image, do not recompute
        img.image_embedding_status = EmbeddingStatus.processing
        try:
            img.embedding, img.embedding_model = embedder.embed_image(storage.read(img.storage_key)), embedder.image_model_id
            img.image_embedding_status = EmbeddingStatus.done
        except ModelUnavailable as exc:
            img.image_embedding_status = EmbeddingStatus.failed
            errors.append(str(exc))
        except Exception:  # corrupt file or storage problem
            log.exception("Image embedding failed")
            img.image_embedding_status = EmbeddingStatus.failed
            errors.append("An image could not be processed")
    return sorted(set(errors))


def process_report(db: Session, kind: str, report_id: uuid.UUID, embedder: Embedder, settings: Settings | None = None) -> int:
    """Embed a report and store match suggestions against compatible opposite-type reports. Returns suggestions stored."""
    s = settings or get_settings()
    model = LostItemReport if kind == "lost" else FoundItemReport
    report = db.scalar(select(model).where(model.id == report_id).options(selectinload(model.images)))
    if not report:
        return 0
    report.processing_status = EmbeddingStatus.processing
    db.commit()
    errors = _ensure_embeddings(db, report, embedder)
    other = FoundItemReport if kind == "lost" else LostItemReport
    names = attributes.compatible_categories(report.category.name)
    compat_ids = [c for c in db.scalars(select(ItemCategory.id).where(ItemCategory.name.in_(names)))]
    q = select(other).where(other.status.in_(OPEN), other.category_id.in_(compat_ids), other.user_id != report.user_id).options(selectinload(other.images), selectinload(other.category))
    if kind == "lost":
        q = q.where(other.found_date >= report.lost_date, other.found_date <= report.lost_date.fromordinal(report.lost_date.toordinal() + s.max_date_gap_days)).order_by(other.found_date.desc())
    else:
        q = q.where(other.lost_date <= report.found_date, other.lost_date >= report.found_date.fromordinal(report.found_date.toordinal() - s.max_date_gap_days)).order_by(other.lost_date.desc())
    stored, keep = 0, set()
    for cand in db.scalars(q.limit(s.max_candidates)):
        lost, found = (report, cand) if kind == "lost" else (cand, report)
        sc = score_pair(lost, found, s)
        if sc is None or sc.combined < s.threshold_store:
            continue
        match = db.scalar(select(Match).where(Match.lost_report_id == lost.id, Match.found_report_id == found.id))
        if match is None:
            match = Match(lost_report_id=lost.id, found_report_id=found.id)
            db.add(match)
            db.flush()
            for uid, who in ((lost.user_id, "found"), (found.user_id, "lost")):
                notify(db, uid, NotificationType.match_found, "Possible match found",
                       f"A {who} report may be similar to your report. This is a suggestion, not proof of ownership.",
                       lost_id=lost.id, found_id=found.id, match_id=match.id)
            stored += 1
        if match.match_status == MatchStatus.suggested:
            match.image_similarity, match.text_similarity = sc.image, sc.text
            match.attribute_similarity, match.location_similarity, match.combined_similarity = sc.attributes, sc.location, sc.combined
            match.explanation = explain(sc, lost, found)
        keep.add(match.id)
    col = Match.lost_report_id if kind == "lost" else Match.found_report_id
    for old in db.scalars(select(Match).where(col == report.id, Match.match_status == MatchStatus.suggested)):
        if old.id not in keep and not db.scalar(select(Claim.id).where(Claim.match_id == old.id)):
            db.delete(old)  # no longer compatible after the report changed
    report.processing_status = EmbeddingStatus.done if not errors else EmbeddingStatus.failed if (errors and not any(i.embedding for i in report.images) and report.text_embedding_model == KEYWORD_MODEL_ID) else EmbeddingStatus.partial
    report.processing_error = "; ".join(errors)[:255] if errors else None
    db.commit()
    return stored
