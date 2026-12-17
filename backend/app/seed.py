"""Development seed: categories always, demonstration records only with --demo.

Demo rows are flagged is_demo=True and use example.com emails. Never run --demo against production data.
Usage: python -m app.seed [--demo]
"""

import sys
from datetime import date, timedelta

from sqlalchemy import select

from app.config import get_settings
from app.database import SessionLocal
from app.models import FoundItemReport, ItemCategory, LostItemReport, ReportStatus, User, UserRole
from app.security import hash_password

CATEGORIES = ["Electronics", "Wallets", "Bags", "Documents", "Keys", "Clothing", "Accessories", "Books", "Other"]
DEMO_PASSWORD = "Demo12345"  # demonstration accounts only


def seed(demo: bool = False) -> None:
    s = get_settings()
    with SessionLocal() as db:
        existing = {c.name: c for c in db.scalars(select(ItemCategory))}
        for name in CATEGORIES:
            if name not in existing:
                db.add(ItemCategory(name=name, description=f"{name} items"))
        db.flush()
        if s.seed_admin_email and s.seed_admin_password and not db.scalar(select(User).where(User.email == s.seed_admin_email.lower())):
            db.add(User(full_name="Administrator", email=s.seed_admin_email.lower(), password_hash=hash_password(s.seed_admin_password), role=UserRole.admin))
        if demo and not db.scalar(select(User).where(User.email == "demo-admin@example.com")):
            cats = {c.name: c.id for c in db.scalars(select(ItemCategory))}
            admin = User(full_name="Demo Admin", email="demo-admin@example.com", password_hash=hash_password(DEMO_PASSWORD), role=UserRole.admin, is_demo=True)
            owner = User(full_name="Demo Owner", email="demo-owner@example.com", password_hash=hash_password(DEMO_PASSWORD), is_demo=True)
            finder = User(full_name="Demo Finder", email="demo-finder@example.com", password_hash=hash_password(DEMO_PASSWORD), is_demo=True)
            db.add_all([admin, owner, finder])
            db.flush()
            d = date.today()
            db.add(LostItemReport(user_id=owner.id, category_id=cats["Wallets"], title="[DEMO] Black leather wallet", description="Slim black leather bifold wallet lost near the library.",
                                  color="Black", brand="Hidesign", approximate_location="Main Library", lost_date=d - timedelta(days=5), status=ReportStatus.active, is_demo=True))
            db.add(FoundItemReport(user_id=finder.id, category_id=cats["Wallets"], title="[DEMO] Black leather wallet", description="Black leather wallet found at the library entrance.",
                                   color="Black", approximate_location="Main Library entrance", found_date=d - timedelta(days=3), status=ReportStatus.active, is_demo=True,
                                   private_verification_details="Demo hidden detail"))
        db.commit()


if __name__ == "__main__":
    seed(demo="--demo" in sys.argv)
    print("Seed complete" + (" (with demo records)" if "--demo" in sys.argv else ""))
