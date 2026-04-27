def apply_enhancements(clip: dict) -> dict:
    clip["enhancements"] = {
        "smart_crop": "face-tracking",
        "jump_cuts": True,
        "zoom_cuts": True,
        "emoji_overlays": True,
        "auto_color": "hd-balanced",
        "bg_music": "optional",
    }
    return clip
