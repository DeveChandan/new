import type React from "react";
import type { Metadata } from "next";
import { BRAND_NAME, COMPANY_NAME, PLAY_STORE_URL, SITE_URL, buildPageMetadata } from "@/lib/seo";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;

  return buildPageMetadata({
    locale,
    path: "/about",
    title: `About ${BRAND_NAME} — ${COMPANY_NAME}`,
    description: `Learn about ${BRAND_NAME}, built by ${COMPANY_NAME} to connect Aadhaar-verified skilled workers with verified employers across India with zero brokerage.`,
    keywords: [
      "About Shramik Seva",
      "SDR Security Management and Services Private Limited",
      "Shramik Seva company",
      "blue collar hiring platform India",
    ],
  });
}

export default async function AboutLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const aboutSchema = {
    "@context": "https://schema.org",
    "@type": "AboutPage",
    name: `About ${BRAND_NAME}`,
    url: `${SITE_URL}/${locale}/about`,
    mainEntity: {
      "@type": "Organization",
      name: BRAND_NAME,
      legalName: COMPANY_NAME,
      url: SITE_URL,
      sameAs: [PLAY_STORE_URL],
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(aboutSchema).replace(/</g, "\\u003c") }}
      />
      {children}
    </>
  );
}
