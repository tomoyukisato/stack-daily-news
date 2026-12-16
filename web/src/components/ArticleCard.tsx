import type { Article, Channel } from "../api";

export const CHANNEL_LABEL: Record<Channel, string> = {
  wrestling: "プロレス",
  "ai-dev": "AI・開発",
  other: "その他",
};

export function ArticleCard({ a }: { a: Article }) {
  return (
    <article className="card">
      <div className="meta">
        <span className={`chip chip-${a.channel}`}>{CHANNEL_LABEL[a.channel]}</span>
        <span>{a.source}</span>
        <time>{a.publishedAt.slice(0, 10)}</time>
      </div>
      <h3>{a.title}</h3>
      <p>{a.summary}</p>
      <ul>
        {a.keyPoints.map((p, i) => (
          <li key={i}>{p}</li>
        ))}
      </ul>
      <p className="why">なぜ重要か: {a.whyImportant}</p>
      <div className="actions">
        <a href={a.url} target="_blank" rel="noreferrer noopener">
          元記事を読む
        </a>
        <button disabled>メモを書く</button>
        <button disabled>ネタ帳に追加</button>
      </div>
    </article>
  );
}
