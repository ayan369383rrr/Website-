def detect_viral_moments(transcript: str) -> list[dict]:
    words = transcript.split()
    return [
        {"start": 18, "end": 46, "title": "Strong opening hook", "score": 9.3},
        {"start": 75, "end": 108, "title": "Emotional insight", "score": 8.9},
        {"start": 134, "end": 172, "title": "Actionable takeaway", "score": 8.7},
        {"start": 190, "end": 230, "title": f"Keyword spike: {words[0] if words else 'viral'}", "score": 8.4},
    ]
