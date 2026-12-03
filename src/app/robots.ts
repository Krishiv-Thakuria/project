import type { MetadataRoute } from "next";

const base = (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, "");

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/api/", "/mod", "/dev/", "/settings", "/notifications", "/contributions", "/pose/drafts", "/sign-in", "/sign-up", "/search"],
      },
    ],
    sitemap: `${base}/sitemap.xml`,
  };
}
