import { useEffect, useState } from "react";
import { fetchArticles, fetchDigests, type Article, type Channel, type Digest } from "./api";
import { ArticleCard, CHANNEL_LABEL } from "./components/ArticleCard";
import { range, type Preset } from "./range";

const PRESETS: [Preset, string][] = [
  ["thisWeek", "今週"],
  ["lastWeek", "先週"],
  ["thisMonth", "今月"],
];
const CHANNELS = Object.keys(CHANNEL_LABEL) as Channel[];

export default function App({ now = new Date() }: { now?: Date }) {
  const [preset, setPreset] = useState<Preset>("thisWeek");
  const [channel, setChannel] = useState<Channel | undefined>();
  const [articles, setArticles] = useState<Article[] | null>(null);
  const [digests, setDigests] = useState<Digest[]>([]);
  const [error, setError] = useState(false);
  const { from, to } = range(preset, now);

  useEffect(() => {
    fetchDigests().then(setDigests, () => setDigests([]));
  }, []);

  useEffect(() => {
    let cancelled = false;
    setArticles(null);
    setError(false);
    fetchArticles({ from, to, channel }).then(
      (a) => !cancelled && setArticles(a),
      () => !cancelled && setError(true),
    );
    return () => {
      cancelled = true;
    };
  }, [from, to, channel]);

  const overview = preset === "thisMonth" ? undefined : digests.find((d) => d.weekStart === from);

  return (
    <main>
      <h1>インプット帳</h1>
      <nav aria-label="期間">
        {PRESETS.map(([p, label]) => (
          <button key={p} aria-pressed={p === preset} onClick={() => setPreset(p)}>
            {label}
          </button>
        ))}
      </nav>
      <nav aria-label="チャンネル">
        <button aria-pressed={channel === undefined} onClick={() => setChannel(undefined)}>
          すべて
        </button>
        {CHANNELS.map((c) => (
          <button key={c} aria-pressed={channel === c} onClick={() => setChannel(c)}>
            {CHANNEL_LABEL[c]}
          </button>
        ))}
      </nav>
      {overview && (
        <section className="overview">
          <h2>今週の総括</h2>
          <p>{overview.overview}</p>
        </section>
      )}
      {error ? (
        <p role="alert">読み込みに失敗しました。時間をおいて再読み込みしてください。</p>
      ) : articles === null ? (
        <p>読み込み中…</p>
      ) : articles.length === 0 ? (
        <p>記事がありません</p>
      ) : (
        articles.map((a) => <ArticleCard key={a.id} a={a} />)
      )}
    </main>
  );
}
