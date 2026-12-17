# Findly AI: project instructions

Smart lost and found system for a university FYP. Phase 1 (foundation and UI) is done. Phase 2 (real backend, AI matching) is next.

## Layout
- `frontend/` Next.js 16 App Router, TypeScript, Tailwind 4. Pages are grouped: `(public)`, `(auth)`, `(user)`, `(admin)/admin`.
  - `components/ui.tsx` primitives, `layout.tsx` navbar/footer/sidebar shell, `shared.tsx` cards/tables/upload, `forms.tsx` and `report-form.tsx` forms.
  - `lib/api.ts` is the only data layer. Phase 1 returns preview data from `lib/data.ts`. Phase 2 replaces it with `apiFetch` calls.
  - `lib/schemas.ts` holds Zod validation. `lib/types.ts` holds shared types.
- `backend/` FastAPI (`app/main.py`), SQLAlchemy models in `app/models.py`, Pydantic schemas in `app/schemas.py`, feature modules in `app/modules/*.py` (currently return 501), Alembic in `alembic/` (revision 0001 verified on PostgreSQL 16).
- `screenshots/` laptop (1440) and mobile (390) full-page screenshots. `docs/Findly_AI_Phase1_Report.docx` is the single project document.

## Commands
- Frontend: `cd frontend && npm install && npm run dev | lint | build`
- Backend: `cd backend && pip install -r requirements.txt && alembic upgrade head && uvicorn app.main:app --reload && python -m pytest`
- Config: copy `backend/.env.example` to `.env`; frontend uses `NEXT_PUBLIC_API_URL`.

## Conventions and decisions
- Keep the file count low. Reuse components in `components/` instead of adding new ones.
- All sample data is labeled "Preview data" in the UI. Never present it as real.
- No paid AI APIs, no model training. Phase 2 uses OpenCLIP and Sentence Transformers, pgvector optional with a Python cosine fallback.
- Matching score is a similarity score, never an ownership probability. Show the disclaimer on match pages.
- Privacy: public views use approximate location only. Coordinates and private verification details are never in public schemas.
- Do not claim auth, persistence, AI matching, notifications or admin authorization work until implemented and tested.

## Status
Done: 25 responsive routes, validation, backend skeleton, schema and migration, docs, screenshots.
Not done (Phase 2): auth, real APIs, uploads, AI matching, claims workflow, notifications, admin authorization, tests beyond the 3 foundation tests.
