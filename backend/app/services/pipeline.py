from uuid import uuid4

from .detector import detect_viral_moments
from .transcriber import transcribe_video
from .clipper import generate_clips
from .captions import style_captions
from .enhancer import apply_enhancements
from .exporter import prepare_exports


def run_clip_pipeline(youtube_url: str, target_duration: tuple[int, int]) -> dict:
    transcript = transcribe_video(youtube_url)
    moments = detect_viral_moments(transcript)
    clips = generate_clips(moments, target_duration)

    enhanced = []
    for clip in clips:
        clip = style_captions(clip, transcript)
        clip = apply_enhancements(clip)
        clip = prepare_exports(clip)
        enhanced.append(clip)

    return {
        "job_id": str(uuid4()),
        "status": "completed",
        "transcript_excerpt": transcript[:220],
        "clips": enhanced,
    }
