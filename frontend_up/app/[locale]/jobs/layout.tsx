import type React from "react";
import type { Metadata } from "next";
import { BRAND_NAME, SITE_URL, buildPageMetadata } from "@/lib/seo";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;

  return buildPageMetadata({
    locale,
    path: "/jobs",
    title: `Browse Skilled Worker & Daily Wage Jobs Across India | ${BRAND_NAME}`,
    description:
      "Search verified security guard, electrician, plumber, carpenter, mason, housekeeping, welder, and helper jobs across India. Connect directly with employers at zero commission.",
    keywords: [
      "browse jobs Shramik Seva",
      "electrician vacancy India",
      "security guard jobs",
      "plumber jobs near me",
      "mason rajmistri work",
      "daily wage job openings",
    ],
  });
}

export default async function JobsLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;

  const collectionSchema = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: `Skilled Worker Jobs on ${BRAND_NAME}`,
    url: `${SITE_URL}/${locale}/jobs`,
    description:
      "Live job openings for skilled technicians, security personnel, housekeeping staff, and construction workers across India.",
    isPartOf: {
      "@type": "WebSite",
      name: BRAND_NAME,
      url: SITE_URL,
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(collectionSchema).replace(/</g, "\\u003c") }}
      />
      {children}
    </>
  );
}
