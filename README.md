# ClipGenius AI

ClipGenius AI is a full-stack AI SaaS web application that transforms long-form YouTube videos into viral-ready short clips for TikTok, Instagram Reels, and YouTube Shorts.

## Stack

- **Frontend**: Next.js + React + TypeScript
- **Backend**: FastAPI (Python)
- **Pipeline modules** (stubbed with production-oriented interfaces):
  - YouTube ingest + transcription
  - NLP-based viral moment detection
  - Short clip generation (15-60s)
  - Caption styling and subtitle animation metadata
  - Editing enhancements (smart crop, zoom/jump cuts, auto color)
  - Export metadata for one-click platform publishing

## Project Structure

- `frontend/` — dashboard UI and clip previews
- `backend/` — API, AI pipeline orchestration, and tests

## Run Locally

### 1) Backend

```bash
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

### 2) Frontend

```bash
cd frontend
npm install
npm run dev
```

Then open `http://localhost:3000`.

## API

### POST `/api/v1/jobs`

Request:

```json
{
  "youtube_url": "https://www.youtube.com/watch?v=...",
  "target_duration": [15, 60],
  "vertical_ratio": "9:16"
}
```

Response includes:

- Job status
- Transcript excerpt
- Ranked clips with score, timestamps, and platform targeting

## Notes for Production Hardening

- Replace simulated services with:
  - `yt-dlp` + `ffmpeg` for ingest and media cutting
  - Whisper / Deepgram for timestamped transcription
  - Vision models for face/speaker tracking smart crop
  - LLM + signal heuristics for viral ranking
- Add async queue (Celery/RQ/Temporal) for long-running jobs
- Add auth, billing, usage quotas, and persistent storage
