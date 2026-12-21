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
    path: "/refund-policy",
    title: `Refund & Cancellation Policy | ${BRAND_NAME}`,
    description: `Review the Refund and Cancellation Policy for employer plans and payments on ${BRAND_NAME} (${COMPANY_NAME}).`,
  });
}

export default function RefundPolicyLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
