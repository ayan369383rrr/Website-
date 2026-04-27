def generate_clips(moments: list[dict], target_duration: tuple[int, int]) -> list[dict]:
    min_len, max_len = target_duration
    clips = []

    for idx, moment in enumerate(moments, start=1):
        duration = moment["end"] - moment["start"]
        if duration < min_len:
            moment["end"] = moment["start"] + min_len
        elif duration > max_len:
            moment["end"] = moment["start"] + max_len

        clips.append(
            {
                "id": f"clip-{idx}",
                "title": moment["title"],
                "start": moment["start"],
                "end": moment["end"],
                "score": moment["score"],
                "platform": ["TikTok", "Instagram Reels", "YouTube Shorts"],
            }
        )

    return clips
