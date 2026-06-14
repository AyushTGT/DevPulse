from arq import run_worker
from app.jobs.workers import WorkerSettings

if __name__ == "__main__":
    run_worker(WorkerSettings)
