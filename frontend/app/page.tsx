"use client";

import { FormEvent, useMemo, useState } from "react";
import { Clip, ClipCard } from "../components/ClipCard";

type JobResponse = {
  job_id: string;
  status: string;
  clips: Clip[];
  transcript_excerpt: string;
};

const API_BASE = process.env.NEXT_PUBLIC_API_BASE ?? "http://localhost:8000";

export default function HomePage() {
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<JobResponse | null>(null);

  const hasResult = useMemo(() => !!result?.clips?.length, [result]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    setLoading(true);

    try {
      const response = await fetch(`${API_BASE}/api/v1/jobs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ youtube_url: url, target_duration: [15, 60] }),
      });

      if (!response.ok) {
        throw new Error("Failed to process the YouTube link.");
      }

      const payload = (await response.json()) as JobResponse;
      setResult(payload);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unexpected error occurred.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="container">
      <header>
        <h1>ClipGenius AI</h1>
        <p>Turn long videos into viral-ready Shorts, Reels, and TikToks.</p>
      </header>

      <form onSubmit={submit} className="dashboard-card">
        <label htmlFor="youtube-url">YouTube URL</label>
        <input
          id="youtube-url"
          type="url"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://www.youtube.com/watch?v=..."
          required
        />

        <button disabled={loading}>{loading ? "Generating..." : "Generate Clips"}</button>
      </form>

      {error && <p className="error">{error}</p>}

      {result && (
        <section className="dashboard-card">
          <h2>AI Processing Summary</h2>
          <p>
            Job <strong>{result.job_id}</strong> · Status: <strong>{result.status}</strong>
          </p>
          <p>{result.transcript_excerpt}</p>
        </section>
      )}

      {hasResult && (
        <section className="clips-grid">
          {result?.clips.map((clip) => (
            <ClipCard key={clip.id} clip={clip} />
          ))}
        </section>
      )}
    </main>
  );
}
