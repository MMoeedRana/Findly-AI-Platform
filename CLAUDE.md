# Findly AI: project instructions

Smart lost and found system for a university FYP. Phase 1 (UI, schema) and Phase 2 (real backend, AI matching, claims, admin) are implemented on branch `phase-2`.

## Layout
- `frontend/` Next.js 16 App Router, TypeScript, Tailwind 4. Route groups `(public)`, `(auth)`, `(user)`, `(admin)/admin`.
  - `lib/api.ts` is the only data layer (cookie auth, typed services). `lib/schemas.ts` Zod, `lib/types.ts` types.
  - `components/`: `ui.tsx`, `layout.tsx`, `shared.tsx`, `forms.tsx`, `report-form.tsx`, `auth.tsx` (AuthGuard, useMe). Reuse these, keep file count low.
- `backend/` FastAPI. `app/modules/*` routers (73 operations under `/api/v1`, incl. `branding.py`, `saved_searches.py`), `app/services/*` (storage, embeddings, matching, reports, records, emailer), `app/models.py`, `app/schemas.py`, `alembic/` (0001 to 0005), `tests/`.
- `screenshots/laptop|mobile` full-page captures. `docs/` holds two Word documents: `Findly_AI_FYP_Proposal.docx` (GCUF proposal/SRS format) and `Findly_AI_Final_Report.docx` (GCUF final report format).

## Commands
- Frontend: `cd frontend && npm install && npm run dev | lint | test | build`
- Backend: `cd backend && pip install -r requirements.txt && cp .env.example .env && alembic upgrade head && python -m app.seed [--demo] && uvicorn app.main:app --reload && python -m pytest`
- Real AI: `pip install -r requirements-ai.txt` (models download from huggingface.co on first use), set `AI_ENABLED=true`.
- Frontend env: `NEXT_PUBLIC_API_URL` (see `frontend/.env.example`).

## Conventions and decisions
- No paid AI APIs, no training. OpenCLIP ViT-B-32 (images) + all-MiniLM-L6-v2 (text), cosine similarity in Python (no pgvector yet).
- Matching weights 40/30/20/10 (image/text/attributes/context), thresholds strong 0.75, potential 0.55, store 0.40; all env-configurable. Missing signals are renormalized and discounted. Score is a similarity score, never an ownership probability; keep the disclaimer on match pages.
- Privacy: public views use approximate location only; coordinates and private verification details never appear in public schemas or to claimants.
- Branding (name, 9 colors, nav links) is stored in `platform_settings` and edited at `/admin/branding`. `components/brand.tsx` applies it as CSS variables (Tailwind `@theme` tokens, not `inline`); use `bg-card`, `text-foreground`, `bg-navy-900` tokens instead of hard-coded colors. Overview and Branding admin links are always kept. Link addresses must be `/path` or `https://`.
- Storage: `STORAGE_PROVIDER=local` (default, `./uploads`) or `cloudinary` (`CLOUDINARY_CLOUD_NAME/API_KEY/API_SECRET/FOLDER`). Cloudinary uploads are `authenticated` (private); images are always served by `/images/{id}/file` after the privacy check, never by a Cloudinary URL. Old local files keep working after switching. The adapter is tested only with a stand-in SDK, not a live account.
- Secrets only in `.env` (gitignored). Only `.env.example` is committed.
- Demo data (`--demo`) is flagged `is_demo` and must be labeled as demo.

- Handover: approved claim -> finder `POST /claims/{id}/handover` (handover_pending) -> claimant `POST /claims/{id}/confirm-receipt` (completed, both reports resolved). The finder cannot complete alone; only admins can force completion. Status changes go to append-only `claim_events`; claim messages in `claim_messages`.
- AI jobs: `processing_jobs` table (`services/jobs.py`). `WORKER_MODE=inline` (API runs jobs) or `external` (run `python -m app.worker`). One queued job per report, retry limit, stale-job recovery. Admin page `/admin/ai`.
- Attributes: `services/attributes.py` (color families, related categories, contradiction cap). Photos get a perceptual hash; duplicates inside a report are rejected.
- Branding also has a logo and favicon (uploaded through `/admin/branding/logo|favicon`, re-encoded to PNG, stored as data URI).
- UI: framer-motion via `components/motion.tsx`; form controls use one border plus ring (global focus outline lives in `@layer base`). Demo photos are real ImageNet photographs in `backend/app/demo_images` and `frontend/public/demo`; `python -m app.seed --demo` runs them through the real pipeline, `--reset-demo` removes them.
- Saved searches (`modules/saved_searches.py`, max 20 per user): new reports are checked against them by `notify_saved_searches`; `services/records.notify` skips users whose `preferences` key (`match`, `claim`, `saved`) is false. Claim abuse: `POST /claims/{id}/messages/{mid}/report` (`message_reports`, admins notified) and `POST /claims/{id}/block-messages` (`claims.messages_blocked_by`).
- Report form is a 5-step wizard (`components/report-form.tsx`) with a localStorage text draft, XHR upload progress and an optional private Leaflet/OpenStreetMap point (`components/map-picker.tsx`; tiles load from tile.openstreetmap.org). `GET /images/{id}/file?w=` returns a resized JPEG after the same privacy check. Admin analytics separates AI suggestions from human decisions; CSV exports for reports, claims, matches. Onboarding card uses `preferences.onboarded`.

## Known limitations
No SMTP configured by default (reset email and contact form do not deliver), Cloudinary adapter not yet run against a live account, in-memory single-process rate limiter, worker not load-tested, no email delivery, no map clustering or nearby-radius search, matching quality not evaluated on real data, not production-ready.
