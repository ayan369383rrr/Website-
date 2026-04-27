def prepare_exports(clip: dict) -> dict:
    clip["exports"] = {
        "resolution": "1080x1920",
        "formats": ["mp4"],
        "one_click_targets": ["TikTok", "Instagram", "YouTube Shorts"],
    }
    return clip
