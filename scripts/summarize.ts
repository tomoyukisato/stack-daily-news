import type Anthropic from "@anthropic-ai/sdk";

type Client = Pick<Anthropic, "messages">;

export interface Summary {
  summary: string;
  keyPoints: string[];
  whyImportant: string;
}

async function ask(client: Client, model: string, prompt: string, maxTokens: number): Promise<string> {
  const res = await client.messages.create({
    model,
    max_tokens: maxTokens,
    messages: [{ role: "user", content: prompt }],
  });
  const block = res.content.find((b) => b.type === "text");
  if (!block || block.type !== "text") throw new Error("no text in model response");
  return block.text;
}

export async function summarize(
  client: Client,
  model: string,
  a: { title: string; url: string },
): Promise<Summary> {
  const out = await ask(
    client,
    model,
    `次の記事を日本語で要約してください。記事本文は取得していないため、タイトルとURLから分かる範囲で、推測と事実を混同しないこと。\n` +
      `タイトル: ${a.title}\nURL: ${a.url}\n\n` +
      `JSONのみを返してください: {"summary": "2文以内の要約", "keyPoints": ["要点を3つ以内"], "whyImportant": "なぜ重要か（1文）"}`,
    600,
  );
  const m = out.match(/\{[\s\S]*\}/);
  if (!m) throw new Error("model did not return JSON");
  const v = JSON.parse(m[0]);
  if (typeof v.summary !== "string" || !Array.isArray(v.keyPoints) || typeof v.whyImportant !== "string") {
    throw new Error("model JSON has wrong shape");
  }
  return { summary: v.summary, keyPoints: v.keyPoints.map(String), whyImportant: v.whyImportant };
}

export async function weeklyOverview(client: Client, model: string, titles: string[]): Promise<string> {
  const out = await ask(
    client,
    model,
    `次は今週集めた記事のタイトルです。今週の動きの総括を、日本語で3文以内で書いてください。\n` +
      titles.map((t) => `- ${t}`).join("\n"),
    400,
  );
  return out.trim();
}
