from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .schemas import JobCreateRequest, JobCreateResponse
from .services.pipeline import run_clip_pipeline

app = FastAPI(title="ClipGenius AI API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health() -> dict:
    return {"status": "ok"}


@app.post("/api/v1/jobs", response_model=JobCreateResponse)
def create_job(payload: JobCreateRequest) -> JobCreateResponse:
    result = run_clip_pipeline(str(payload.youtube_url), payload.target_duration)
    return JobCreateResponse(**result)
