import type React from "react";
import type { Metadata } from "next";
import {
  ANDROID_PACKAGE_NAME,
  APP_DISPLAY_NAME,
  BRAND_NAME,
  COMPANY_NAME,
  PLAY_STORE_URL,
  SITE_URL,
  buildPageMetadata,
} from "@/lib/seo";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;

  return buildPageMetadata({
    locale,
    path: "/download",
    title: `${APP_DISPLAY_NAME} (${BRAND_NAME}) — Official Android App on Google Play`,
    description: `Download ${APP_DISPLAY_NAME} by ${COMPANY_NAME} from Google Play Store (${ANDROID_PACKAGE_NAME}). Find Aadhaar-verified skilled workers, direct employer calls, GPS shift attendance, and zero-commission jobs across India.`,
    keywords: [
      "Shramik Job Find & Hire",
      "Shramik Seva Android app",
      "com.shramikseva.app",
      "Shramik Seva app download",
      "Google Play worker job app India",
      "majdoor kaam app",
      "contractor worker hiring app",
      "daily wage job app India",
    ],
    image: `${SITE_URL}/playstore-icon.png`,
  });
}

export default async function DownloadLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const pageUrl = `${SITE_URL}/${locale}/download`;

  const mobileAppSchema = {
    "@context": "https://schema.org",
    "@type": "MobileApplication",
    name: APP_DISPLAY_NAME,
    alternateName: ["Shramik Seva App", "Shramik Seva Android App"],
    applicationCategory: "BusinessApplication",
    operatingSystem: "ANDROID",
    softwareVersion: "1.0.5",
    url: pageUrl,
    installUrl: PLAY_STORE_URL,
    downloadUrl: PLAY_STORE_URL,
    sameAs: [PLAY_STORE_URL, `${SITE_URL}/${locale}`],
    image: `${SITE_URL}/playstore-icon.png`,
    description:
      "Official Android app for Shramik Seva. Connect skilled workers (security guards, electricians, plumbers, carpenters, housekeepers, masons, welders) directly with verified employers across India with zero brokerage.",
    inLanguage: ["en", "hi", "bn", "te", "ta", "mr", "gu", "kn", "ml", "pa", "or", "as"],
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "INR",
    },
    publisher: {
      "@type": "Organization",
      name: COMPANY_NAME,
      url: SITE_URL,
    },
  };

  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: [
      {
        "@type": "Question",
        name: "Where can I install the official application?",
        acceptedAnswer: {
          "@type": "Answer",
          text: `The application is officially published on Google Play Store as '${APP_DISPLAY_NAME}' by SDR Security Management (${PLAY_STORE_URL}).`,
        },
      },
      {
        "@type": "Question",
        name: "Is the app free for job seekers and workers?",
        acceptedAnswer: {
          "@type": "Answer",
          text: "Yes. Downloading the app, creating a worker profile, browsing job openings, and receiving direct calls from employers is completely free with zero commission deducted from wages.",
        },
      },
      {
        "@type": "Question",
        name: "How does registration and login work?",
        acceptedAnswer: {
          "@type": "Answer",
          text: "You only need your 10-digit mobile number and a 6-digit SMS OTP to verify your account in seconds without complicated paperwork.",
        },
      },
      {
        "@type": "Question",
        name: "How does the work verification and attendance feature work?",
        acceptedAnswer: {
          "@type": "Answer",
          text: "Workers verify shift start and end using employer OTPs and geo-tagged worksite photos to keep transparent digital attendance records.",
        },
      },
      {
        "@type": "Question",
        name: "How are payments handled between employers and workers?",
        acceptedAnswer: {
          "@type": "Answer",
          text: "Employers pay workers directly according to agreed daily, weekly, or monthly terms via Cash, UPI, or Bank Transfer.",
        },
      },
    ],
  };

  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: BRAND_NAME, item: `${SITE_URL}/${locale}` },
      { "@type": "ListItem", position: 2, name: "Download Mobile App", item: pageUrl },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(mobileAppSchema).replace(/</g, "\\u003c") }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema).replace(/</g, "\\u003c") }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema).replace(/</g, "\\u003c") }}
      />
      {children}
    </>
  );
}
