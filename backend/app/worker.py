"""Stand-alone worker: `python -m app.worker`. Polls the processing_jobs table and runs queued AI jobs."""

import logging
import signal
import time

from app import database
from app.services.jobs import next_queued, recover_stale, run_job

log = logging.getLogger("findly.worker")
_stop = False


def main(poll_seconds: float = 2.0) -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
    signal.signal(signal.SIGTERM, lambda *_: globals().__setitem__("_stop", True))
    signal.signal(signal.SIGINT, lambda *_: globals().__setitem__("_stop", True))
    log.info("worker started")
    last_recover = 0.0
    while not _stop:
        with database.SessionLocal() as db:
            if time.time() - last_recover > 60:
                n = recover_stale(db)
                last_recover = time.time()
                if n:
                    log.warning("re-queued %d interrupted job(s)", n)
            job_id = next_queued(db)
        if job_id:
            run_job(job_id)
        else:
            time.sleep(poll_seconds)
    log.info("worker stopped")


if __name__ == "__main__":
    main()
