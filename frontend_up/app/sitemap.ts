import { MetadataRoute } from "next";
import { ALL_CITIES, ALL_TRADES, SITE_URL, SUPPORTED_LOCALES, getBackendApiBase } from "@/lib/seo";

export const revalidate = 3600;

interface SitemapJob {
  _id: string;
  updatedAt?: string;
  createdAt?: string;
}

async function fetchActiveJobsForSitemap(): Promise<SitemapJob[]> {
  try {
    const apiBase = getBackendApiBase();
    const res = await fetch(`${apiBase}/jobs?limit=50&pageNumber=1`, {
      next: { revalidate: 3600 },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return [];
    const data = await res.json();
    const firstPageJobs: SitemapJob[] = Array.isArray(data?.jobs) ? data.jobs : [];
    const totalPages = Math.min(4, Number(data?.pages) || 1);

    if (totalPages <= 1) return firstPageJobs;

    const restRequests = Array.from({ length: totalPages - 1 }, (_, idx) =>
      fetch(`${apiBase}/jobs?limit=50&pageNumber=${idx + 2}`, {
        next: { revalidate: 3600 },
        signal: AbortSignal.timeout(4000),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => (Array.isArray(d?.jobs) ? (d.jobs as SitemapJob[]) : []))
        .catch(() => [] as SitemapJob[])
    );

    const restPages = await Promise.all(restRequests);
    return [...firstPageJobs, ...restPages.flat()];
  } catch {
    return [];
  }
}

function buildLanguageMap(path: string): Record<string, string> {
  const languages: Record<string, string> = {};
  for (const loc of SUPPORTED_LOCALES) {
    languages[loc] = `${SITE_URL}/${loc}${path}`;
  }
  languages["x-default"] = `${SITE_URL}/en${path}`;
  return languages;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticRoutes = [
    { path: "", changeFrequency: "daily" as const, priority: 1.0 },
    { path: "/jobs", changeFrequency: "daily" as const, priority: 0.9 },
    { path: "/download", changeFrequency: "weekly" as const, priority: 0.95 },
    { path: "/subscriptions", changeFrequency: "weekly" as const, priority: 0.8 },
    { path: "/about", changeFrequency: "monthly" as const, priority: 0.7 },
    { path: "/contact", changeFrequency: "monthly" as const, priority: 0.7 },
    { path: "/privacy-policy", changeFrequency: "yearly" as const, priority: 0.4 },
    { path: "/terms", changeFrequency: "yearly" as const, priority: 0.4 },
    { path: "/refund-policy", changeFrequency: "yearly" as const, priority: 0.4 },
  ];

  const entries: MetadataRoute.Sitemap = [];
  const now = new Date();

  for (const route of staticRoutes) {
    const languages = buildLanguageMap(route.path);
    for (const locale of SUPPORTED_LOCALES) {
      entries.push({
        url: `${SITE_URL}/${locale}${route.path}`,
        lastModified: now,
        changeFrequency: route.changeFrequency,
        priority: locale === "en" || locale === "hi" ? route.priority : Math.max(0.3, route.priority - 0.1),
        alternates: { languages },
      });
    }
  }

  for (const trade of ALL_TRADES) {
    const tradePath = `/trades/${trade.slug}`;
    const languages = buildLanguageMap(tradePath);
    for (const locale of SUPPORTED_LOCALES) {
      entries.push({
        url: `${SITE_URL}/${locale}${tradePath}`,
        lastModified: now,
        changeFrequency: "daily",
        priority: locale === "en" || locale === "hi" ? 0.85 : 0.75,
        alternates: { languages },
      });
    }

    for (const city of ALL_CITIES) {
      const tradeCityPath = `/trades/${trade.slug}/${city.slug}`;
      const cityLanguages = buildLanguageMap(tradeCityPath);
      for (const locale of ["en", "hi"] as const) {
        entries.push({
          url: `${SITE_URL}/${locale}${tradeCityPath}`,
          lastModified: now,
          changeFrequency: "daily",
          priority: 0.8,
          alternates: { languages: cityLanguages },
        });
      }
    }
  }

  const activeJobs = await fetchActiveJobsForSitemap();
  for (const job of activeJobs) {
    if (!job?._id) continue;
    const jobPath = `/jobs/${job._id}`;
    const languages = buildLanguageMap(jobPath);
    const lastModified = job.updatedAt ? new Date(job.updatedAt) : job.createdAt ? new Date(job.createdAt) : now;

    // Prioritize primary indexing on English & Hindi job pages while keeping full hreflang links
    for (const locale of ["en", "hi"] as const) {
      entries.push({
        url: `${SITE_URL}/${locale}${jobPath}`,
        lastModified,
        changeFrequency: "daily",
        priority: 0.85,
        alternates: { languages },
      });
    }
  }

  return entries;
}
