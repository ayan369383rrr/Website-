export type Clip = {
  id: string;
  title: string;
  start: number;
  end: number;
  score: number;
  platform: string[];
  captions: string;
};

export function ClipCard({ clip }: { clip: Clip }) {
  return (
    <article className="clip-card">
      <h3>{clip.title}</h3>
      <p>
        {Math.floor(clip.start)}s - {Math.floor(clip.end)}s · Score {clip.score.toFixed(1)}
      </p>
      <p>{clip.captions}</p>
      <div className="platform-tags">
        {clip.platform.map((tag) => (
          <span key={tag}>{tag}</span>
        ))}
      </div>
      <button type="button">Export 1080p</button>
    </article>
  );
}
