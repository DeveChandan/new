import { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/seo";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/en/", "/hi/", "/bn/", "/te/", "/ta/", "/mr/", "/gu/", "/kn/", "/ml/", "/pa/", "/or/", "/as/"],
        disallow: [
          "/*/admin",
          "/*/dashboard",
          "/*/profile",
          "/*/billing",
          "/*/checkout",
          "/*/notifications",
          "/*/messages",
          "/*/auth",
          "/admin",
          "/dashboard",
          "/profile",
          "/billing",
          "/checkout",
          "/notifications",
          "/messages",
          "/auth",
          "/api/",
        ],
      },
    ],
    host: SITE_URL,
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
