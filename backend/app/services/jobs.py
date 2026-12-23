"""Database-backed job queue for AI processing.

enqueue() writes a row; run_job() claims and executes it with retries. In "inline" mode the API process runs the job after the
response is sent (simple local setup). In "external" mode only `python -m app.worker` runs jobs, so heavy inference never shares
a process with request handling. Interrupted jobs (a crashed worker) are re-queued after job_stale_minutes.
"""

import logging
import uuid
from datetime import datetime, timedelta, timezone

from fastapi import BackgroundTasks
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app import database
from app.config import get_settings
from app.models import EmbeddingStatus, ProcessingJob
from app.services import embeddings
from app.services.matching import process_report
from app.services.reports import model_for

log = logging.getLogger("findly.jobs")


def enqueue(kind: str, report_id: uuid.UUID, tasks: BackgroundTasks | None = None) -> uuid.UUID:
    """Idempotent: a report that already has a queued job does not get a second one."""
    s = get_settings()
    with database.SessionLocal() as db:
        job = db.scalar(select(ProcessingJob).where(ProcessingJob.report_id == report_id, ProcessingJob.status == "queued"))
        if job is None:
            job = ProcessingJob(kind=kind, report_id=report_id, max_attempts=s.job_max_attempts)
            db.add(job)
            report = db.get(model_for(kind), report_id)
            if report:
                report.processing_status, report.processing_error = EmbeddingStatus.pending, None
            db.commit()
        job_id = job.id
    if tasks is not None and s.worker_mode == "inline":
        tasks.add_task(run_job, job_id)
    return job_id


def _claim(db: Session, job_id: uuid.UUID) -> ProcessingJob | None:
    """Atomically move queued -> running so two runners never execute the same job."""
    res = db.execute(update(ProcessingJob).where(ProcessingJob.id == job_id, ProcessingJob.status == "queued")
                     .values(status="running", locked_at=datetime.now(timezone.utc), attempts=ProcessingJob.attempts + 1))
    db.commit()
    return db.get(ProcessingJob, job_id) if res.rowcount else None


def run_job(job_id: uuid.UUID) -> bool:
    """Run one job. Returns True when it finished successfully."""
    with database.SessionLocal() as db:
        job = _claim(db, job_id)
        if job is None:
            return False
        try:
            process_report(db, job.kind, job.report_id, embeddings.get_embedder())
            job.status, job.last_error, job.finished_at = "done", None, datetime.now(timezone.utc)
            db.commit()
            return True
        except Exception as exc:  # noqa: BLE001 - recorded, never hidden
            log.exception("Job %s failed (attempt %s)", job.id, job.attempts)
            db.rollback()
            job = db.get(ProcessingJob, job_id)
            job.last_error = f"{type(exc).__name__}"[:255]
            exhausted = job.attempts >= job.max_attempts
            job.status = "failed" if exhausted else "queued"
            job.finished_at = datetime.now(timezone.utc) if exhausted else None
            if exhausted:
                report = db.get(model_for(job.kind), job.report_id)
                if report:
                    report.processing_status, report.processing_error = EmbeddingStatus.failed, f"Processing error: {job.last_error}"
            db.commit()
            return False


def recover_stale(db: Session) -> int:
    """Jobs stuck in 'running' (the worker died) go back to the queue."""
    cutoff = datetime.now(timezone.utc) - timedelta(minutes=get_settings().job_stale_minutes)
    res = db.execute(update(ProcessingJob).where(ProcessingJob.status == "running", ProcessingJob.locked_at < cutoff).values(status="queued", locked_at=None))
    db.commit()
    return res.rowcount


def next_queued(db: Session) -> uuid.UUID | None:
    return db.scalar(select(ProcessingJob.id).where(ProcessingJob.status == "queued").order_by(ProcessingJob.created_at).limit(1))


def retry(db: Session, job: ProcessingJob) -> None:
    job.status, job.attempts, job.last_error, job.finished_at, job.locked_at = "queued", 0, None, None, None
    db.commit()
