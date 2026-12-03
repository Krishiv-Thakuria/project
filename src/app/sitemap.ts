import { and, desc, eq, inArray, isNotNull } from "drizzle-orm";
import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { getDb } from "@/db/client";
import { breakthroughs, campaigns, categories } from "@/db/schema";

const base = (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, "");

/** Public, indexable pages only. Demonstration content is left out. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  const db = getDb();
  const [questions, fields, results] = await Promise.all([
    db
      .select({ number: campaigns.number, slug: campaigns.slug, updatedAt: campaigns.updatedAt })
      .from(campaigns)
      .where(and(inArray(campaigns.status, ["published", "archived"]), isNotNull(campaigns.number)))
      .orderBy(desc(campaigns.updatedAt))
      .limit(5000),
    db.select({ slug: categories.slug }).from(categories),
    db
      .select({ slug: breakthroughs.slug, updatedAt: breakthroughs.updatedAt })
      .from(breakthroughs)
      .where(and(eq(breakthroughs.status, "published"), eq(breakthroughs.isSimulated, false)))
      .limit(5000),
  ]);
  return [
    { url: `${base}/`, changeFrequency: "hourly", priority: 1 },
    ...["/explore", "/breakthroughs", "/leaderboard", "/about"].map((path) => ({ url: `${base}${path}`, changeFrequency: "daily" as const, priority: 0.6 })),
    ...fields.map((field) => ({ url: `${base}/c/${field.slug}`, changeFrequency: "daily" as const, priority: 0.5 })),
    ...questions.map((question) => ({
      url: `${base}/q/${question.number}/${question.slug}`,
      lastModified: question.updatedAt,
      changeFrequency: "daily" as const,
      priority: 0.8,
    })),
    ...results.map((result) => ({ url: `${base}/breakthroughs/${result.slug}`, lastModified: result.updatedAt, priority: 0.9 })),
  ];
}
