import type { MetadataRoute } from "next";

const SITE = process.env.APP_URL ?? "https://sema-ai-beta.vercel.app";

export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: SITE, changeFrequency: "weekly", priority: 1 }];
}
