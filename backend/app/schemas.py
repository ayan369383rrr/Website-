from pydantic import BaseModel, Field, HttpUrl


class JobCreateRequest(BaseModel):
    youtube_url: HttpUrl
    target_duration: tuple[int, int] = Field(default=(15, 60))
    vertical_ratio: str = Field(default="9:16")


class ClipOut(BaseModel):
    id: str
    title: str
    start: float
    end: float
    score: float
    platform: list[str]
    captions: str


class JobCreateResponse(BaseModel):
    job_id: str
    status: str
    transcript_excerpt: str
    clips: list[ClipOut]
