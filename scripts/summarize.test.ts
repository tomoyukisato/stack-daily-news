import { describe, expect, it } from "vitest";
import { summarize, weeklyOverview } from "./summarize";

const clientReturning = (text: string, seen: any[] = []) =>
  ({
    messages: {
      create: async (req: any) => {
        seen.push(req);
        return { content: [{ type: "text", text }] };
      },
    },
  }) as any;

describe("summarize", () => {
  it("parses JSON (even inside a code fence) and sends the given model", async () => {
    const seen: any[] = [];
    const json = '{"summary":"s","keyPoints":["a","b"],"whyImportant":"w"}';
    const r = await summarize(clientReturning("```json\n" + json + "\n```", seen), "m-1", {
      title: "T",
      url: "https://e.com",
    });
    expect(r).toEqual({ summary: "s", keyPoints: ["a", "b"], whyImportant: "w" });
    expect(seen[0].model).toBe("m-1");
  });

  it("throws when the model returns unparsable text", async () => {
    await expect(
      summarize(clientReturning("sorry"), "m", { title: "T", url: "u" }),
    ).rejects.toThrow();
  });
});

describe("weeklyOverview", () => {
  it("returns the trimmed model text", async () => {
    expect(await weeklyOverview(clientReturning("  今週は…  "), "m", ["a", "b"])).toBe("今週は…");
  });
});
