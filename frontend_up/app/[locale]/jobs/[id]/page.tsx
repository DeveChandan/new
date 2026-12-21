import JobDetailClient from "@/components/JobDetailClient";
import { Metadata } from "next";
import {
  BRAND_NAME,
  PLAY_STORE_URL,
  SITE_URL,
  buildLocaleAlternates,
  getBackendApiBase,
} from "@/lib/seo";

interface PageProps {
  params: Promise<{ id: string; locale: string }>;
}

async function getJob(id: string, locale: string) {
  try {
    const apiUrl = getBackendApiBase();
    const res = await fetch(`${apiUrl}/jobs/${id}?locale=${locale}`, {
      next: { revalidate: 60 },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return null;
    return await res.json();
  } catch (error) {
    console.error("Error fetching job in page.tsx:", error);
    return null;
  }
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id, locale } = await params;
  const job = await getJob(id, locale);
  const alternates = buildLocaleAlternates(locale, `/jobs/${id}`);

  if (!job) {
    return {
      title: `Job Details | ${BRAND_NAME}`,
      alternates,
    };
  }

  const employerName = job.employer?.companyName || job.employer?.name || BRAND_NAME;
  const city = job.location?.city || "";
  const title = `${job.title}${city ? ` in ${city}` : ""} at ${employerName} | ${BRAND_NAME}`;
  const description = `${(job.description || "").slice(0, 145)}... Apply directly with zero commission on ${BRAND_NAME} web or Android app.`;

  return {
    title,
    description,
    keywords: [
      job.title,
      ...(Array.isArray(job.workerType) ? job.workerType : []),
      ...(Array.isArray(job.skills) ? job.skills.slice(0, 8) : []),
      city ? `${job.title} ${city}` : "",
      BRAND_NAME,
    ].filter(Boolean),
    alternates,
    openGraph: {
      title,
      description,
      type: "website",
      url: alternates.canonical,
      siteName: BRAND_NAME,
      images: [{ url: job.employer?.profileImage || `${SITE_URL}/logo.png` }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
    },
  };
}

export default async function Page({ params }: PageProps) {
  const { id, locale } = await params;
  const job = await getJob(id, locale);
  const jobUrl = `${SITE_URL}/${locale}/jobs/${id}`;

  const numericSalary = Number(job?.salary);
  const jsonLd = job
    ? {
        "@context": "https://schema.org",
        "@type": "JobPosting",
        title: job.title,
        description: job.description,
        identifier: {
          "@type": "PropertyValue",
          name: BRAND_NAME,
          value: job._id || id,
        },
        url: jobUrl,
        directApply: true,
        datePosted: job.createdAt || new Date().toISOString(),
        validThrough: job.expiresAt || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
        employmentType: job.workType === "temporary" ? "TEMPORARY" : "FULL_TIME",
        ...(Array.isArray(job.skills) && job.skills.length > 0 ? { skills: job.skills.join(", ") } : {}),
        ...(Array.isArray(job.workerType) && job.workerType.length > 0
          ? { occupationalCategory: job.workerType.join(", ") }
          : {}),
        hiringOrganization: {
          "@type": "Organization",
          name: job.employer?.companyName || job.employer?.name || BRAND_NAME,
          sameAs: SITE_URL,
        },
        jobLocation: {
          "@type": "Place",
          address: {
            "@type": "PostalAddress",
            streetAddress: job.location?.address || undefined,
            addressLocality: job.location?.city || "India",
            addressRegion: job.location?.state || "India",
            addressCountry: "IN",
          },
        },
        applicantLocationRequirements: {
          "@type": "Country",
          name: "IN",
        },
        ...(Number.isFinite(numericSalary) && numericSalary > 0
          ? {
              baseSalary: {
                "@type": "MonetaryAmount",
                currency: "INR",
                value: {
                  "@type": "QuantitativeValue",
                  value: numericSalary,
                  unitText: job.workType === "temporary" ? "DAY" : "MONTH",
                },
              },
            }
          : {}),
      }
    : null;

  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: BRAND_NAME, item: `${SITE_URL}/${locale}` },
      { "@type": "ListItem", position: 2, name: "Jobs", item: `${SITE_URL}/${locale}/jobs` },
      ...(job ? [{ "@type": "ListItem", position: 3, name: job.title, item: jobUrl }] : []),
    ],
  };

  return (
    <>
      {jsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
        />
      )}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema).replace(/</g, "\\u003c") }}
      />
      <link rel="alternate" href={PLAY_STORE_URL} />
      <JobDetailClient initialJob={job} />
    </>
  );
}
