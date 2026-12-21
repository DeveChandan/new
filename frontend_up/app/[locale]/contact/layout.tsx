import type React from "react";
import type { Metadata } from "next";
import { BRAND_NAME, COMPANY_NAME, SITE_URL, SUPPORT_EMAIL, buildPageMetadata } from "@/lib/seo";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;

  return buildPageMetadata({
    locale,
    path: "/contact",
    title: `Contact ${BRAND_NAME} & Support Helpline | ${BRAND_NAME}`,
    description: `Contact ${BRAND_NAME} (${COMPANY_NAME}) in Kolkata with branch offices across Ranchi, Jamshedpur, Lucknow, Noida, Pune, Odisha, and Surat for hiring or worker support.`,
    keywords: [
      "Shramik Seva contact",
      "Shramik Seva customer care number",
      "SDR Security Management Kolkata",
      "Shramik Seva helpline",
    ],
  });
}

export default async function ContactLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const contactSchema = {
    "@context": "https://schema.org",
    "@type": "ContactPage",
    name: `Contact ${BRAND_NAME}`,
    url: `${SITE_URL}/${locale}/contact`,
    mainEntity: {
      "@type": "Organization",
      name: COMPANY_NAME,
      url: SITE_URL,
      email: SUPPORT_EMAIL,
      telephone: "+91-9305651274",
      address: {
        "@type": "PostalAddress",
        streetAddress: "33/A, Manoranjan Roy Chowdhury Road",
        addressLocality: "Kolkata",
        addressRegion: "West Bengal",
        addressCountry: "IN",
      },
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(contactSchema).replace(/</g, "\\u003c") }}
      />
      {children}
    </>
  );
}
