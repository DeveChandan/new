import type React from "react";
import type { Metadata } from "next";
import { BRAND_NAME, buildPageMetadata } from "@/lib/seo";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;

  return buildPageMetadata({
    locale,
    path: "/subscriptions",
    title: `Employer Hiring Plans & Pricing | ${BRAND_NAME}`,
    description:
      "Compare Shramik Seva employer plans to unlock verified worker phone numbers, post skilled job openings, and access GPS shift attendance logs.",
    keywords: [
      "Shramik Seva employer plans",
      "hire workers subscription",
      "worker database unlock pricing",
    ],
  });
}

export default function SubscriptionsLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
