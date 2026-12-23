"""Structured attribute comparison: category, color, brand and title wording.

Everything returns a number in [0, 1] plus human-readable notes, so the match page can show exactly why a pair scored as it did.
A clear contradiction (different color family AND different brand) caps the result so such a pair cannot rank as a strong match.
"""

import re
from dataclasses import dataclass, field

# Colors people use for the same thing. Names inside one family count as a close (not identical) match.
COLOR_FAMILIES = [
    {"black", "charcoal", "dark grey", "dark gray"}, {"white", "cream", "ivory", "off white", "beige"}, {"grey", "gray", "silver", "steel"},
    {"blue", "navy", "navy blue", "light blue", "sky blue", "teal", "turquoise"}, {"red", "maroon", "burgundy", "crimson", "wine"},
    {"green", "olive", "dark green", "lime", "mint"}, {"brown", "tan", "khaki", "camel", "chocolate", "leather"}, {"yellow", "gold", "golden", "mustard"},
    {"orange", "rust", "copper"}, {"pink", "rose", "magenta", "fuchsia"}, {"purple", "violet", "lavender", "indigo"},
]
# Category pairs where users commonly pick the wrong one. These are retrieved as candidates with a lower attribute score.
COMPATIBLE_CATEGORIES = [{"Wallets", "Bags", "Accessories"}, {"Electronics", "Accessories"}, {"Documents", "Wallets"}, {"Keys", "Accessories"}, {"Clothing", "Accessories", "Bags"}]
GENERIC = {"item", "items", "thing", "things", "lost", "found", "my", "a", "an", "the", "of", "and", "with", "small", "big", "old", "new"}
UNKNOWN_BRANDS = {"", "unknown", "none", "n/a", "na", "no brand", "unbranded", "generic", "-"}


def tokens(text: str) -> set[str]:
    return {t for t in re.findall(r"[a-z0-9]+", (text or "").lower()) if t not in GENERIC and len(t) > 1}


def jaccard(a: set[str], b: set[str]) -> float:
    return len(a & b) / len(a | b) if a and b else 0.0


def compatible_categories(name: str) -> set[str]:
    out = {name}
    for g in COMPATIBLE_CATEGORIES:
        if name in g:
            out |= g
    return out


def color_similarity(a: str, b: str) -> float:
    a, b = (a or "").strip().lower(), (b or "").strip().lower()
    if not a or not b:
        return 0.5  # unknown, neither a match nor a contradiction
    if a == b:
        return 1.0
    if "other" in (a, b) or "multi" in a or "multi" in b:
        return 0.5
    fa = {i for i, f in enumerate(COLOR_FAMILIES) if a in f or any(w in f for w in a.split())}
    fb = {i for i, f in enumerate(COLOR_FAMILIES) if b in f or any(w in f for w in b.split())}
    return 0.7 if fa & fb else 0.0


def brand_similarity(a: str | None, b: str | None) -> float | None:
    """None when either brand is missing or unknown: no evidence either way."""
    a, b = (a or "").strip().lower(), (b or "").strip().lower()
    if a in UNKNOWN_BRANDS or b in UNKNOWN_BRANDS:
        return None
    if a == b:
        return 1.0
    return 0.7 if (a in b or b in a) and min(len(a), len(b)) >= 3 else 0.0


@dataclass
class AttributeResult:
    score: float
    notes: list[str] = field(default_factory=list)
    contradiction: bool = False


def compare(lost, found, lost_category: str, found_category: str) -> AttributeResult:
    parts: list[tuple[float, float]] = []
    notes: list[str] = []
    if lost.category_id == found.category_id:
        parts.append((1.0, 0.35))
        notes.append("same category")
    elif lost_category and found_category and found_category in compatible_categories(lost_category):
        parts.append((0.5, 0.35))
        notes.append(f"related categories ({lost_category} / {found_category})")
    else:
        parts.append((0.0, 0.35))
    cs = color_similarity(lost.color, found.color)
    parts.append((cs, 0.30))
    notes.append(f"same color ({found.color})" if cs == 1.0 else "similar colors" if cs >= 0.7 else "different colors" if cs == 0.0 else "color uncertain")
    bs = brand_similarity(lost.brand, found.brand)
    if bs is not None:
        parts.append((bs, 0.20))
        notes.append(f"same brand ({found.brand})" if bs == 1.0 else "related brand names" if bs > 0 else "different brands")
    lt, ft = tokens(lost.title), tokens(found.title)
    if lt and ft:
        parts.append((jaccard(lt, ft), 0.15))
    total = sum(w for _, w in parts)
    score = sum(v * w for v, w in parts) / total
    contradiction = cs == 0.0 and bs == 0.0
    if contradiction:
        score = min(score, 0.25)
        notes.append("color and brand both contradict")
    return AttributeResult(score, notes, contradiction)
