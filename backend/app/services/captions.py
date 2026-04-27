def style_captions(clip: dict, transcript: str) -> dict:
    clip["captions"] = f"🔥 {clip['title']} — {transcript[:65]}..."
    return clip
