import type React from "react"
import type { Metadata, Viewport } from "next"
import { Noto_Sans } from "next/font/google"
import { ThemeProvider } from "@/components/theme-provider"
import { Toaster as SonnerToaster } from "@/components/ui/sonner"
import { NotificationProvider } from "@/contexts/NotificationContext"
import { SubscriptionProvider } from "@/contexts/SubscriptionContext"
import LoadingBar from "@/components/LoadingBar"
import AnnouncementBanner from "@/components/AnnouncementBanner"
import AutoPageTranslate from "@/components/AutoPageTranslate"
import MetaPixel from "@/components/analytics/MetaPixel"
import "../globals.css"
import { NextIntlClientProvider } from 'next-intl';
import { getMessages } from 'next-intl/server';
import {
  ANDROID_PACKAGE_NAME,
  BRAND_NAME,
  SITE_URL,
  buildLocaleAlternates,
} from "@/lib/seo";

const notoSans = Noto_Sans({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700", "800"],
  display: "swap",
  variable: "--font-noto-sans",
})

export async function generateMetadata({
  params
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  let messages: any = {};
  try {
    messages = await getMessages({ locale });
  } catch (e) {
    // fallback
  }

  const meta = messages.Metadata || {
    title: "Shramik Seva - Job Marketplace for Skilled Workers",
    description: "Connect skilled workers with meaningful employment opportunities. Find jobs, hire talent, and build your career with Shramik Seva - the modern job marketplace.",
    keywords: "job marketplace, skilled workers, employment, hiring, temporary jobs, permanent jobs",
    ogTitle: "Shramik Seva - Job Marketplace",
    ogDescription: "Connect skilled workers with employment opportunities"
  };

  const alternates = buildLocaleAlternates(locale, "");

  const keywordsArray = typeof meta.keywords === 'string'
    ? meta.keywords.split(',').map((k: string) => k.trim()).filter(Boolean)
    : ["job marketplace", "skilled workers", "employment", "hiring"];

  const connectedKeywords = [
    ...keywordsArray,
    "Shramik Seva",
    "Shramik Job : Find & Hire",
    "Shramik Seva app",
    "daily wage jobs India",
    "verified workers India",
    "security guard electrician plumber mason jobs",
  ];

  return {
    metadataBase: new URL(SITE_URL),
    applicationName: BRAND_NAME,
    title: meta.title,
    description: meta.description,
    keywords: Array.from(new Set(connectedKeywords)),
    authors: [{ name: "Shramik Seva Team" }],
    creator: BRAND_NAME,
    publisher: BRAND_NAME,
    category: "Jobs & Employment",
    alternates,
    other: {
      "google-play-app": `app-id=${ANDROID_PACKAGE_NAME}`,
      "fb:app_id": "4829840413903075",
    },
    openGraph: {
      type: "website",
      locale: `${locale}_IN`,
      url: alternates.canonical,
      siteName: BRAND_NAME,
      title: meta.ogTitle || meta.title,
      description: meta.ogDescription || meta.description,
      images: [{ url: `${SITE_URL}/logo.png`, width: 512, height: 512, alt: BRAND_NAME }],
    },
    twitter: {
      card: "summary_large_image",
      title: meta.ogTitle || meta.title,
      description: meta.ogDescription || meta.description,
      images: [`${SITE_URL}/logo.png`],
    },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  userScalable: true,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#6366f1" },
    { media: "(prefers-color-scheme: dark)", color: "#6366f1" },
  ],
}

export default async function RootLayout({
  children,
  params
}: Readonly<{
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}>) {
  const { locale } = await params;
  const messages = await getMessages();

  return (
    <html lang={locale} suppressHydrationWarning className="scroll-smooth" data-scroll-behavior="smooth">
      <head>
        <meta charSet="utf-8" />
        {process.env.NODE_ENV === "production" && (
          <script
            dangerouslySetInnerHTML={{
              __html: `(function(){if(typeof window!=="undefined"){var n=function(){};window.console.log=n;window.console.info=n;window.console.debug=n;window.console.trace=n;window.console.table=n;}})();`,
            }}
          />
        )}
      </head>
      <body className={`${notoSans.variable} ${notoSans.className} antialiased bg-background text-foreground`} suppressHydrationWarning>
        <MetaPixel />
        <ThemeProvider attribute="class" defaultTheme="light" enableSystem storageKey="shramik-theme">
          <AnnouncementBanner />
          <NextIntlClientProvider messages={messages}>
            <NotificationProvider>
              <SubscriptionProvider>
                <LoadingBar />
                <AutoPageTranslate>{children}</AutoPageTranslate>
              </SubscriptionProvider>
            </NotificationProvider>
          </NextIntlClientProvider>
          <SonnerToaster />
        </ThemeProvider>
      </body>
    </html>
  )
}