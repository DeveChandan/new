import type React from "react";
import type { Metadata } from "next";
import { BRAND_NAME, COMPANY_NAME, buildPageMetadata } from "@/lib/seo";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;

  return buildPageMetadata({
    locale,
    path: "/terms",
    title: `Terms & Conditions | ${BRAND_NAME}`,
    description: `Read the Terms and Conditions governing workers, employers, and subscriptions on ${BRAND_NAME} (${COMPANY_NAME}).`,
  });
}

export default function TermsLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
