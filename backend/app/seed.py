"""Development seed: categories always, demonstration records only with --demo.

Demo rows are flagged is_demo=True and use example.com emails. Never run --demo against production data.
The demo goes through the real code paths: photos are stored and validated, embeddings come from the configured embedder
(real OpenCLIP/MiniLM when AI_ENABLED=true), matches are created by the matching service and claims use the real claim functions.
Usage: python -m app.seed [--demo] [--reset-demo]
"""

import sys
from datetime import date, timedelta
from pathlib import Path

from sqlalchemy import delete, or_, select

from app.config import get_settings
from app.database import SessionLocal
from app.models import (AuditLog, Claim, SavedSearch, FoundItemReport, ItemCategory, ItemImage, LostItemReport, Match, Notification, ReportStatus, ReportType, User, UserRole)
from app.security import hash_password
from app.services import embeddings
from app.services.matching import process_report
from app.services.storage import dhash, get_storage, new_storage_key, validate_image

CATEGORIES = ["Electronics", "Wallets", "Bags", "Documents", "Keys", "Clothing", "Accessories", "Books", "Other"]
DEMO_PASSWORD = "Demo12345"  # demonstration accounts only
IMAGES = Path(__file__).parent / "demo_images"  # real photographs, see docs for their source and license note

# (kind, owner, title, category, color, brand, description, features, location, days_ago, photo, private detail)
REPORTS = [
    ("lost", "owner", "[DEMO] Black leather wallet", "Wallets", "Black", "Hidesign", "Slim black leather bifold wallet with card slots, lost near the library.", "Small scratch on the front flap", "Main Library", 5, "wallet-lost", "Contains a student card ending in 42"),
    ("found", "finder", "[DEMO] Black leather wallet", "Wallets", "Black", None, "Black leather wallet found at the library entrance.", None, "Main Library entrance", 3, "wallet-found", "Student card with a name starting with M; PKR 500 note inside"),
    ("lost", "owner", "[DEMO] Casio digital watch", "Accessories", "Silver", "Casio", "Silver Casio digital watch with a metal strap, lost in the sports complex.", "Cracked corner on the strap clasp", "Sports Complex", 4, "watch-lost", "Engraved initials on the back"),
    ("found", "finder", "[DEMO] Digital wristwatch", "Accessories", "Silver", None, "Silver digital wristwatch with a bracelet strap found on a bench.", None, "Sports Complex bench", 2, "watch-found", "Engraving on the case back"),
    ("lost", "owner2", "[DEMO] Red and black backpack", "Bags", "Red", None, "Red and black backpack with laptop compartment, lost in the cafeteria.", "Keychain with a small blue star", "Cafeteria", 6, "backpack-lost", "Chemistry notebook inside"),
    ("found", "finder", "[DEMO] Grey backpack", "Bags", "Grey", "Lowepro", "Grey camera backpack found in lecture hall B.", None, "Lecture Hall B", 3, "backpack-found", "Camera lens inside"),
    ("lost", "owner2", "[DEMO] Pink umbrella", "Accessories", "Pink", None, "Pink folding umbrella lost near the bus stop.", None, "Bus Stop", 3, "umbrella-lost", None),
    ("found", "finder", "[DEMO] Orange umbrella", "Accessories", "Orange", None, "Orange paper umbrella found at the arts block.", None, "Arts Block", 2, "umbrella-found", None),
    ("lost", "owner", "[DEMO] Maroon mobile phone", "Electronics", "Maroon", None, "Maroon slide phone lost in the computer lab.", "Blue circular button", "Computer Lab", 2, "phone-lost", None),
    ("found", "finder", "[DEMO] Clear water bottle", "Other", "Clear", None, "Reusable water bottle found in the gym.", None, "Gym", 1, "bottle-found", None),
    ("lost", "owner2", "[DEMO] Mirrored sunglasses", "Accessories", "Silver", None, "Mirrored aviator sunglasses lost in the garden.", None, "University Garden", 1, "sunglasses-lost", None),
]


def _user(db, name: str, email: str, role=UserRole.user) -> User:
    u = db.scalar(select(User).where(User.email == email))
    if not u:
        u = User(full_name=name, email=email, password_hash=hash_password(DEMO_PASSWORD), role=role, is_demo=True)
        db.add(u)
        db.flush()
    return u


def reset_demo(db) -> None:
    """Remove every demonstration row (and its stored photos). Real data is never touched."""
    lost = [r for r in db.scalars(select(LostItemReport).where(LostItemReport.is_demo.is_(True)))]
    found = [r for r in db.scalars(select(FoundItemReport).where(FoundItemReport.is_demo.is_(True)))]
    ids_l, ids_f = [r.id for r in lost], [r.id for r in found]
    storage = get_storage()
    for img in db.scalars(select(ItemImage).where(or_(ItemImage.lost_report_id.in_(ids_l), ItemImage.found_report_id.in_(ids_f)))):
        try:
            storage.delete(img.storage_key)
        except Exception:  # noqa: BLE001
            pass
    mids = [m for m in db.scalars(select(Match.id).where(or_(Match.lost_report_id.in_(ids_l), Match.found_report_id.in_(ids_f))))]
    db.execute(delete(Claim).where(Claim.match_id.in_(mids)))
    db.execute(delete(SavedSearch).where(SavedSearch.user_id.in_(select(User.id).where(User.is_demo.is_(True)))))
    db.execute(delete(Notification).where(or_(Notification.related_match_id.in_(mids), Notification.user_id.in_(select(User.id).where(User.is_demo.is_(True))))))
    db.execute(delete(Match).where(Match.id.in_(mids)))
    for r in lost + found:
        db.delete(r)
    db.flush()
    db.execute(delete(AuditLog).where(AuditLog.actor_user_id.in_(select(User.id).where(User.is_demo.is_(True)))))
    db.execute(delete(User).where(User.is_demo.is_(True)))
    db.commit()


def seed_demo(db) -> None:
    from app.modules import claims as claims_mod  # noqa: PLC0415

    cats = {c.name: c.id for c in db.scalars(select(ItemCategory))}
    users = {"admin": _user(db, "Demo Admin", "demo-admin@example.com", UserRole.admin), "owner": _user(db, "Demo Owner", "demo-owner@example.com"),
             "owner2": _user(db, "Demo Student", "demo-student@example.com"), "finder": _user(db, "Demo Finder", "demo-finder@example.com")}
    today, storage, made = date.today(), get_storage(), []
    for kind, who, title, cat, color, brand, desc, feat, loc, ago, photo, private in REPORTS:
        common = dict(user_id=users[who].id, category_id=cats[cat], title=title, description=desc, color=color, brand=brand, distinguishing_features=feat, approximate_location=loc, status=ReportStatus.active, is_demo=True)
        r = (LostItemReport(**common, lost_date=today - timedelta(days=ago), additional_details=private) if kind == "lost"
             else FoundItemReport(**common, found_date=today - timedelta(days=ago), private_verification_details=private))
        db.add(r)
        db.flush()
        data = (IMAGES / f"{photo}.jpg").read_bytes()
        info, key = validate_image(data), new_storage_key("jpg")
        storage.save(key, data)
        img = ItemImage(report_type=ReportType(kind), image_url="", storage_key=key, image_mime_type=info.mime, image_size=info.size, phash=dhash(data), **{f"{kind}_report_id": r.id})
        db.add(img)
        db.flush()
        img.image_url = f"/api/v1/images/{img.id}/file"
        made.append((kind, r))
    db.commit()
    embedder = embeddings.get_embedder()
    for kind, r in sorted(made, key=lambda x: x[0] != "found"):
        process_report(db, kind, r.id, embedder)
    # Scenario 1: wallet, complete journey (claim -> approval -> handover -> confirmation), so analytics have a confirmed return.
    by = lambda t, k: next(r for kk, r in made if kk == k and r.title == t)  # noqa: E731
    pairs = {}
    for m in db.scalars(select(Match).join(LostItemReport, LostItemReport.id == Match.lost_report_id).where(LostItemReport.is_demo.is_(True))):
        pairs[(m.lost_report.title, m.found_report.title, m.lost_report.approximate_location)] = m
    wallet = next((m for (lt, ft, _), m in pairs.items() if "wallet" in lt.lower()), None)
    watch = next((m for (lt, ft, _), m in pairs.items() if "watch" in lt.lower()), None)
    owner, finder = users["owner"], users["finder"]
    if wallet:
        c = claims_mod.create_claim(claims_mod.ClaimCreate(match_id=wallet.id, message="This is my black leather wallet, I lost it near the library on campus.", private_verification_details="It has my student card ending in 42 and a 500 rupee note."), owner, db)
        claim = db.get(Claim, c.id)
        claims_mod.apply_review(db, claim, finder, "approved", "Details match what is inside.")
        db.commit()
        claims_mod.mark_handed_over(claim.id, finder, db)
        claims_mod.confirm_receipt(claim.id, owner, db)
    if watch:  # Scenario 2: a claim waiting for the finder's review
        claims_mod.create_claim(claims_mod.ClaimCreate(match_id=watch.id, message="That looks like my Casio watch lost in the sports complex.", private_verification_details="My initials are engraved on the back."), owner, db)
    db.add(SavedSearch(user_id=users["owner2"].id, name="Black wallet", kind="found", q="wallet", color="Black", notify=True))  # demo of saved-search alerts
    db.commit()


def seed(demo: bool = False, reset: bool = False) -> None:
    s = get_settings()
    with SessionLocal() as db:
        existing = {c.name: c for c in db.scalars(select(ItemCategory))}
        for name in CATEGORIES:
            if name not in existing:
                db.add(ItemCategory(name=name, description=f"{name} items"))
        db.flush()
        if s.seed_admin_email and s.seed_admin_password and not db.scalar(select(User).where(User.email == s.seed_admin_email.lower())):
            db.add(User(full_name="Administrator", email=s.seed_admin_email.lower(), password_hash=hash_password(s.seed_admin_password), role=UserRole.admin))
        db.commit()
        if reset:
            reset_demo(db)
        if demo and not db.scalar(select(User).where(User.email == "demo-admin@example.com")):
            seed_demo(db)


if __name__ == "__main__":
    seed(demo="--demo" in sys.argv, reset="--reset-demo" in sys.argv)
    print("Seed complete" + (" (demo data reset)" if "--reset-demo" in sys.argv else "") + (" (with demo records)" if "--demo" in sys.argv else ""))
