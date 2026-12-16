import { drizzle } from "drizzle-orm/d1";
import { createApp } from "./routes";

interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) {
      return createApp(drizzle(env.DB)).fetch(request);
    }
    return env.ASSETS.fetch(request);
  },
};
