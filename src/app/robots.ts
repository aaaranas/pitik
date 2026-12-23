import type { MetadataRoute } from "next";

/** Only the front door is for search engines; everything else is somebody's. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/auth/", "/join/", "/rolls/"] },
  };
}
