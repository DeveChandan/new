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
    path: "/privacy-policy",
    title: `Privacy Policy | ${BRAND_NAME}`,
    description: `Read the Privacy Policy for ${BRAND_NAME} web and Google Play mobile applications operated by ${COMPANY_NAME}.`,
  });
}

export default function PrivacyPolicyLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
