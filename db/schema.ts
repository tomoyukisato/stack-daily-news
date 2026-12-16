import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const CHANNELS = ["wrestling", "ai-dev", "other"] as const;
export type Channel = (typeof CHANNELS)[number];

const createdAt = () =>
  text("created_at").notNull().$defaultFn(() => new Date().toISOString());

export const feeds = sqliteTable("feeds", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  url: text("url").notNull().unique(),
  channel: text("channel", { enum: CHANNELS }).notNull(),
  createdAt: createdAt(),
});

export const articles = sqliteTable("articles", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  urlHash: text("url_hash").notNull().unique(),
  url: text("url").notNull(),
  title: text("title").notNull(),
  source: text("source").notNull(),
  channel: text("channel", { enum: CHANNELS }).notNull(),
  publishedAt: text("published_at").notNull(),
  summary: text("summary").notNull(),
  keyPoints: text("key_points").notNull(),
  whyImportant: text("why_important").notNull(),
  createdAt: createdAt(),
});

export const digests = sqliteTable("digests", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  weekStart: text("week_start").notNull().unique(),
  overview: text("overview").notNull(),
  createdAt: createdAt(),
});

// 将来用（今回は定義のみ）
export const memos = sqliteTable("memos", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  articleId: integer("article_id").references(() => articles.id),
  body: text("body").notNull(),
  createdAt: createdAt(),
});

export const notes = sqliteTable("notes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  articleId: integer("article_id").references(() => articles.id),
  title: text("title").notNull(),
  body: text("body").notNull().default(""),
  createdAt: createdAt(),
});

export const themes = sqliteTable("themes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull().unique(),
  createdAt: createdAt(),
});

export type Article = typeof articles.$inferSelect;
export type NewArticle = typeof articles.$inferInsert;
