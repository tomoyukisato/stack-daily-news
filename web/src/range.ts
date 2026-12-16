export type Preset = "thisWeek" | "lastWeek" | "thisMonth";

const iso = (d: Date) => d.toISOString().slice(0, 10);
const utc = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d));

// 日付はAPI（UTC基準）に合わせてUTCで扱う。週は月曜始まり。
export function range(preset: Preset, now: Date): { from: string; to: string } {
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  const d = now.getUTCDate();
  if (preset === "thisMonth") return { from: iso(utc(y, m, 1)), to: iso(utc(y, m + 1, 0)) };
  const monday = d - ((now.getUTCDay() + 6) % 7) - (preset === "lastWeek" ? 7 : 0);
  return { from: iso(utc(y, m, monday)), to: iso(utc(y, m, monday + 6)) };
}
