import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Link } from "@/navigation";
import PublicNavbar from "@/components/PublicNavbar";
import { Button } from "@/components/ui/button";
import {
  ALL_CITIES,
  ALL_TRADES,
  APP_DISPLAY_NAME,
  BRAND_NAME,
  PLAY_STORE_URL,
  SITE_URL,
  buildPageMetadata,
  fetchJobsForSeo,
  findTradeBySlug,
} from "@/lib/seo";
import { ArrowRight, Briefcase, CheckCircle2, MapPin, ShieldCheck, Smartphone } from "lucide-react";

interface TradePageProps {
  params: Promise<{ locale: string; slug: string }>;
}

export async function generateMetadata({ params }: TradePageProps): Promise<Metadata> {
  const { locale, slug } = await params;
  const trade = findTradeBySlug(slug);

  if (!trade) {
    return { title: `Trade Jobs | ${BRAND_NAME}` };
  }

  return buildPageMetadata({
    locale,
    path: `/trades/${trade.slug}`,
    title: `${trade.workerType} Jobs & Hiring Across India | ${BRAND_NAME}`,
    description: `Find verified ${trade.workerType} jobs or hire experienced ${trade.workerType} staff directly across India on ${BRAND_NAME} web and ${APP_DISPLAY_NAME} Android app with zero commission.`,
    keywords: [
      `${trade.workerType} jobs`,
      `${trade.workerType} jobs India`,
      `hire ${trade.workerType}`,
      ...trade.aliases,
      ...trade.skills.slice(0, 6),
    ],
  });
}

export default async function TradeLandingPage({ params }: TradePageProps) {
  const { locale, slug } = await params;
  const trade = findTradeBySlug(slug);

  if (!trade) {
    notFound();
  }

  const jobs = await fetchJobsForSeo({ workerType: trade.workerType, limit: 12 });
  const pageUrl = `${SITE_URL}/${locale}/trades/${trade.slug}`;
  const siblingTrades = ALL_TRADES.filter((t) => t.slug !== trade.slug).slice(0, 12);

  const collectionSchema = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: `${trade.workerType} Jobs in India | ${BRAND_NAME}`,
    url: pageUrl,
    description: `Active ${trade.workerType} vacancies and skilled worker hiring across India on ${BRAND_NAME} and ${APP_DISPLAY_NAME}.`,
    isPartOf: {
      "@type": "WebSite",
      name: BRAND_NAME,
      url: SITE_URL,
    },
  };

  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: BRAND_NAME, item: `${SITE_URL}/${locale}` },
      { "@type": "ListItem", position: 2, name: "Jobs", item: `${SITE_URL}/${locale}/jobs` },
      { "@type": "ListItem", position: 3, name: trade.workerType, item: pageUrl },
    ],
  };

  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: [
      {
        "@type": "Question",
        name: `How do I apply for ${trade.workerType} jobs on ${BRAND_NAME}?`,
        acceptedAnswer: {
          "@type": "Answer",
          text: `Register free with your mobile number OTP on ${BRAND_NAME} web or install '${APP_DISPLAY_NAME}' on Google Play Store, browse ${trade.workerType} openings near your city, and apply directly with zero agency commission.`,
        },
      },
      {
        "@type": "Question",
        name: `Can employers hire verified ${trade.workerType} staff directly?`,
        acceptedAnswer: {
          "@type": "Answer",
          text: `Yes. Employers can post ${trade.workerType} requirements, review Aadhaar-verified worker profiles, message candidates directly, and track shifts with GPS and OTP attendance.`,
        },
      },
    ],
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(collectionSchema).replace(/</g, "\\u003c") }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema).replace(/</g, "\\u003c") }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema).replace(/</g, "\\u003c") }}
      />

      <PublicNavbar showBack backText="All Jobs" backHref="/jobs" />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-12">
        <section className="space-y-5">
          <nav className="text-xs text-muted-foreground flex items-center gap-2">
            <Link href="/" className="hover:text-primary">Home</Link>
            <span>/</span>
            <Link href="/jobs" className="hover:text-primary">Jobs</Link>
            <span>/</span>
            <span className="text-foreground font-semibold">{trade.workerType}</span>
          </nav>

          <h1 className="text-3xl sm:text-5xl font-black tracking-tight">
            {trade.workerType} Jobs &amp; Verified Hiring Across India
          </h1>

          <p className="text-base sm:text-lg text-muted-foreground max-w-3xl leading-relaxed">
            Find daily wage and monthly <strong>{trade.workerType}</strong> jobs or hire verified{" "}
            <strong>{trade.workerType}</strong> staff directly on {BRAND_NAME} ({APP_DISPLAY_NAME}). Zero agency brokerage, direct employer contact, and OTP-verified shift tracking.
          </p>

          <div className="flex flex-wrap gap-3 pt-2">
            <Link href={`/jobs?workerType=${encodeURIComponent(trade.workerType)}`}>
              <Button size="lg" className="rounded-xl font-bold gap-2">
                <span>Browse {trade.workerType} Jobs</span>
                <ArrowRight className="w-4 h-4" />
              </Button>
            </Link>
            <Link href="/auth/register?role=employer">
              <Button size="lg" variant="outline" className="rounded-xl font-semibold">
                Hire {trade.workerType} Staff
              </Button>
            </Link>
            <a href={PLAY_STORE_URL} target="_blank" rel="noopener noreferrer">
              <Button size="lg" variant="secondary" className="rounded-xl font-semibold gap-2">
                <Smartphone className="w-4 h-4" />
                <span>Get Android App</span>
              </Button>
            </a>
          </div>
        </section>

        <section className="space-y-4">
          <h2 className="text-xl font-bold">Core {trade.workerType} Skills in Demand</h2>
          <div className="flex flex-wrap gap-2">
            {trade.skills.map((skill) => (
              <span
                key={skill}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-muted/60 border border-border text-xs font-medium"
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                {skill}
              </span>
            ))}
          </div>
        </section>

        <section className="space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-2xl font-bold">Latest Open {trade.workerType} Jobs</h2>
            <Link
              href={`/jobs?workerType=${encodeURIComponent(trade.workerType)}`}
              className="text-sm font-semibold text-primary hover:underline"
            >
              View all openings
            </Link>
          </div>

          {jobs.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {jobs.map((job) => (
                <Link
                  key={job._id}
                  href={`/jobs/${job._id}`}
                  className="block p-5 rounded-2xl bg-card border border-border hover:border-primary/40 transition-colors space-y-3"
                >
                  <div className="space-y-1">
                    <h3 className="font-bold text-base line-clamp-1">{job.title}</h3>
                    <p className="text-xs text-muted-foreground">
                      {job.employer?.companyName || job.employer?.name || "Verified Employer"}
                    </p>
                  </div>
                  <div className="flex items-center justify-between text-xs text-muted-foreground pt-1">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-primary" />
                      {job.location?.city || job.location?.address || "India"}
                    </span>
                    {job.salary ? (
                      <span className="font-bold text-foreground">
                        ₹{Number(job.salary).toLocaleString("en-IN")} / {job.workType === "temporary" ? "day" : "mo"}
                      </span>
                    ) : null}
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <div className="p-8 rounded-2xl border border-dashed border-border bg-card/50 text-center space-y-3">
              <Briefcase className="w-10 h-10 text-muted-foreground mx-auto opacity-60" />
              <p className="font-semibold">
                Register for free to receive instant SMS &amp; WhatsApp alerts when new {trade.workerType} jobs are posted near you.
              </p>
              <div className="flex justify-center gap-3 pt-1">
                <Link href="/auth/register?role=worker">
                  <Button size="sm" className="rounded-xl">Register Free as Worker</Button>
                </Link>
                <Link href="/download">
                  <Button size="sm" variant="outline" className="rounded-xl">Download App</Button>
                </Link>
              </div>
            </div>
          )}
        </section>

        <section className="p-6 sm:p-8 rounded-3xl bg-primary/5 border border-primary/20 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-xs font-bold text-primary uppercase tracking-wider">
              <ShieldCheck className="w-4 h-4" />
              Official Google Play App ({APP_DISPLAY_NAME})
            </div>
            <h2 className="text-2xl font-extrabold">Get {trade.workerType} Job Alerts on Mobile</h2>
            <p className="text-sm text-muted-foreground">
              Install {APP_DISPLAY_NAME} from Google Play Store for instant nearby job notifications, direct employer phone calls, and GPS-verified shift logs.
            </p>
          </div>
          <Link href="/download">
            <Button size="lg" className="rounded-xl font-bold shrink-0">
              Install Mobile App
            </Button>
          </Link>
        </section>

        <section className="space-y-6 border-t border-border pt-8">
          <div className="space-y-3">
            <h2 className="text-lg font-bold">Browse {trade.workerType} Jobs by City</h2>
            <div className="flex flex-wrap gap-2">
              {ALL_CITIES.map((city) => (
                <Link
                  key={city.slug}
                  href={`/trades/${trade.slug}/${city.slug}`}
                  className="px-3 py-1.5 rounded-full bg-card border border-border hover:border-primary/50 text-xs font-medium transition-colors"
                >
                  {trade.workerType} in {city.name}
                </Link>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            <h2 className="text-lg font-bold">Explore Other Skilled Trades on {BRAND_NAME}</h2>
            <div className="flex flex-wrap gap-2">
              {siblingTrades.map((other) => (
                <Link
                  key={other.slug}
                  href={`/trades/${other.slug}`}
                  className="px-3 py-1.5 rounded-full bg-card border border-border hover:border-primary/50 text-xs font-medium transition-colors"
                >
                  {other.workerType}
                </Link>
              ))}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
