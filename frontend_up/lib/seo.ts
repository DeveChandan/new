import type { Metadata } from "next";
import { workerTypeSkills } from "./worker-data";

export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://shramikseva.com").replace(/\/+$/, "");
export const PLAY_STORE_URL = "https://play.google.com/store/apps/details?id=com.shramikseva.app";
export const ANDROID_PACKAGE_NAME = "com.shramikseva.app";
export const BRAND_NAME = "Shramik Seva";
export const APP_DISPLAY_NAME = "Shramik Job : Find & Hire";
export const COMPANY_NAME = "S D R Security Management and Services Private Limited";
export const SUPPORT_EMAIL = "support@sdrsecurity.in";

export const SUPPORTED_LOCALES = [
  "en",
  "hi",
  "bn",
  "te",
  "ta",
  "mr",
  "gu",
  "kn",
  "ml",
  "pa",
  "or",
  "as",
] as const;

export function normalizeLocale(locale: string): string {
  return (SUPPORTED_LOCALES as readonly string[]).includes(locale) ? locale : "en";
}

export function getBackendApiBase(): string {
  const explicitApi = process.env.NEXT_PUBLIC_API_URL;
  if (explicitApi && /^https?:\/\//i.test(explicitApi)) {
    return explicitApi.replace(/\/+$/, "");
  }
  const backendUrl = process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:5000";
  return `${backendUrl.replace(/\/+$/, "")}/api`;
}

export function normalizeRoutePath(path = ""): string {
  if (!path || path === "/") return "";
  return path.startsWith("/") ? path : `/${path}`;
}

export function buildLocaleAlternates(locale: string, path = "") {
  const safeLocale = normalizeLocale(locale);
  const cleanPath = normalizeRoutePath(path);
  const languages: Record<string, string> = {};

  for (const loc of SUPPORTED_LOCALES) {
    languages[loc] = `${SITE_URL}/${loc}${cleanPath}`;
  }

  return {
    canonical: `${SITE_URL}/${safeLocale}${cleanPath}`,
    languages: {
      ...languages,
      "x-default": `${SITE_URL}/en${cleanPath}`,
    },
  };
}

interface BuildPageMetadataOptions {
  locale: string;
  path?: string;
  title: string;
  description: string;
  keywords?: string[];
  image?: string;
  noIndex?: boolean;
}

export function buildPageMetadata({
  locale,
  path = "",
  title,
  description,
  keywords = [],
  image = `${SITE_URL}/logo.png`,
  noIndex = false,
}: BuildPageMetadataOptions): Metadata {
  const safeLocale = normalizeLocale(locale);
  const cleanPath = normalizeRoutePath(path);
  const pageUrl = `${SITE_URL}/${safeLocale}${cleanPath}`;
  const defaultKeywords = [
    "Shramik Seva",
    "Shramik Job Find & Hire",
    "skilled worker jobs India",
    "daily wage jobs",
    "hire skilled workers India",
    "zero commission job portal",
    "verified workers India",
  ];

  return {
    title,
    description,
    keywords: Array.from(new Set([...keywords, ...defaultKeywords])),
    alternates: buildLocaleAlternates(safeLocale, cleanPath),
    ...(noIndex
      ? {
          robots: {
            index: false,
            follow: true,
          },
        }
      : {}),
    openGraph: {
      type: "website",
      locale: `${safeLocale}_IN`,
      url: pageUrl,
      siteName: BRAND_NAME,
      title,
      description,
      images: [{ url: image, width: 512, height: 512, alt: `${BRAND_NAME} Logo` }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [image],
    },
  };
}

export interface TradeInfo {
  slug: string;
  workerType: string;
  skills: string[];
  aliases: string[];
}

export function slugifyTrade(workerType: string): string {
  return workerType
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const TRADE_ALIASES: Record<string, string[]> = {
  "Security guards": ["security guard vacancy", "watchman jobs", "guard bharti", "suraksha guard"],
  "Security Supervisor": ["security supervisor jobs", "guard supervisor vacancy", "site security supervisor"],
  "Housekeepers": ["housekeeping jobs", "cleaner jobs", "safai karamchari jobs", "facility cleaning"],
  "Facility Manager": ["facility manager jobs", "building maintenance manager", "estate manager"],
  "Electricians": ["electrician jobs", "iti electrician vacancy", "wiring technician", "bijli mistri"],
  "Plumbers": ["plumber jobs", "pipe fitter jobs", "sanitary technician", "nal mistri"],
  "Liftman": ["lift operator jobs", "elevator operator vacancy", "liftman bharti"],
  "Fireman": ["fire safety guard", "fireman jobs India", "fire fighting technician"],
  "Gardener": ["mali jobs", "gardener vacancy", "landscape maintenance jobs"],
  "Pantry Boy": ["office pantry boy jobs", "tea coffee server jobs", "office helper"],
  "Nurse": ["staff nurse jobs", "home care nurse", "gnm anm nurse vacancy"],
  "Aya": ["aya jobs", "patient caretaker jobs", "elderly care attendant"],
  "Carpenters": ["carpenter jobs", "woodworker vacancy", "badhai mistri jobs"],
  "Welders": ["welder jobs", "arc tig mig welder", "fabricator vacancy"],
  "Electronic mechanic": ["electronics technician jobs", "ac tv pcb repair jobs"],
  "Motor mechanic": ["auto mechanic jobs", "vehicle repair technician", "diesel petrol mechanic"],
  "Swimming trainer": ["swimming coach jobs", "lifeguard trainer vacancy"],
  "WTP / STP operator": ["water treatment plant operator", "stp wtp technician jobs"],
  "Accountant": ["tally gst accountant jobs", "accounts executive vacancy"],
  "Rajmistri (Masons)": ["mason jobs", "rajmistri kaam", "bricklayer plastering jobs", "construction worker"],
  "Gym Trainer": ["fitness trainer jobs", "gym coach vacancy"],
  "Housekeeper Supervisor": ["housekeeping supervisor jobs", "cleaning team leader"],
  "Ward Boy": ["hospital ward boy jobs", "nursing orderly vacancy"],
  "Ward Girl": ["hospital ward girl jobs", "female nursing assistant"],
  "Any skilled/unskilled workers": ["helper jobs", "daily wage worker jobs", "majdoor kaam", "factory helper"],
};

export const ALL_TRADES: TradeInfo[] = Object.entries(workerTypeSkills).map(([workerType, skills]) => ({
  slug: slugifyTrade(workerType),
  workerType,
  skills,
  aliases: TRADE_ALIASES[workerType] || [],
}));

export function findTradeBySlug(slug: string): TradeInfo | undefined {
  return ALL_TRADES.find((t) => t.slug === slug);
}

export interface CityInfo {
  slug: string;
  name: string;
  state: string;
  searchTerm: string;
  aliases: string[];
}

export const ALL_CITIES: CityInfo[] = [
  { slug: "delhi-ncr", name: "Delhi NCR", state: "Delhi", searchTerm: "Delhi", aliases: ["Delhi", "New Delhi", "NCR", "Gurgaon", "Faridabad"] },
  { slug: "mumbai", name: "Mumbai", state: "Maharashtra", searchTerm: "Mumbai", aliases: ["Mumbai", "Navi Mumbai", "Thane"] },
  { slug: "kolkata", name: "Kolkata", state: "West Bengal", searchTerm: "Kolkata", aliases: ["Kolkata", "Howrah", "Salt Lake", "West Bengal"] },
  { slug: "bengaluru", name: "Bengaluru", state: "Karnataka", searchTerm: "Bengaluru", aliases: ["Bengaluru", "Bangalore"] },
  { slug: "pune", name: "Pune", state: "Maharashtra", searchTerm: "Pune", aliases: ["Pune", "Pimpri Chinchwad"] },
  { slug: "hyderabad", name: "Hyderabad", state: "Telangana", searchTerm: "Hyderabad", aliases: ["Hyderabad", "Secunderabad"] },
  { slug: "chennai", name: "Chennai", state: "Tamil Nadu", searchTerm: "Chennai", aliases: ["Chennai", "Tamil Nadu"] },
  { slug: "ahmedabad", name: "Ahmedabad", state: "Gujarat", searchTerm: "Ahmedabad", aliases: ["Ahmedabad", "Gandhinagar"] },
  { slug: "surat", name: "Surat", state: "Gujarat", searchTerm: "Surat", aliases: ["Surat", "Gujarat"] },
  { slug: "noida", name: "Noida", state: "Uttar Pradesh", searchTerm: "Noida", aliases: ["Noida", "Greater Noida"] },
  { slug: "lucknow", name: "Lucknow", state: "Uttar Pradesh", searchTerm: "Lucknow", aliases: ["Lucknow", "UP"] },
  { slug: "ranchi", name: "Ranchi", state: "Jharkhand", searchTerm: "Ranchi", aliases: ["Ranchi", "Jharkhand"] },
  { slug: "jamshedpur", name: "Jamshedpur", state: "Jharkhand", searchTerm: "Jamshedpur", aliases: ["Jamshedpur", "Tatanagar"] },
  { slug: "jaipur", name: "Jaipur", state: "Rajasthan", searchTerm: "Jaipur", aliases: ["Jaipur", "Rajasthan"] },
  { slug: "chandigarh", name: "Chandigarh", state: "Chandigarh", searchTerm: "Chandigarh", aliases: ["Chandigarh", "Mohali", "Panchkula"] },
  { slug: "bhubaneswar", name: "Bhubaneswar", state: "Odisha", searchTerm: "Bhubaneswar", aliases: ["Bhubaneswar", "Odisha", "Cuttack"] },
];

export function findCityBySlug(slug: string): CityInfo | undefined {
  return ALL_CITIES.find((c) => c.slug === slug);
}

export interface SeoJobSummary {
  _id: string;
  title: string;
  description?: string;
  salary?: number;
  workType?: string;
  location?: {
    city?: string;
    state?: string;
    address?: string;
  };
  employer?: {
    name?: string;
    companyName?: string;
  };
}

export async function fetchJobsForSeo({
  workerType,
  location,
  limit = 12,
}: {
  workerType?: string;
  location?: string;
  limit?: number;
}): Promise<SeoJobSummary[]> {
  try {
    const apiBase = getBackendApiBase();
    const params = new URLSearchParams();
    if (workerType) params.set("workerType", workerType);
    if (location) params.set("location", location);
    params.set("limit", String(limit));

    const res = await fetch(`${apiBase}/jobs?${params.toString()}`, {
      next: { revalidate: 300 },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data?.jobs) ? data.jobs : [];
  } catch {
    return [];
  }
}
