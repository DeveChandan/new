import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "Shramik Job : Find & Hire — Official Google Play App (5.0★)",
  description: "Download Shramik Job : Find & Hire by SDR Security Management on Google Play Store. 100% Aadhaar Verified Workers, Live GPS Attendance & 0% Commission Jobs.",
  openGraph: {
    title: "Shramik Job : Find & Hire — Official Google Play App (5.0★)",
    description: "Install official Android app from Google Play Store. Rated 5.0★. Direct phone call with employers & contractors with 0% brokerage.",
    images: ["/playstore-icon.png"],
    type: "website",
  },
  twitter: {
    card: "summary",
    title: "Shramik Job : Find & Hire — Official Google Play App",
    description: "Rated 5.0★ on Google Play Store. 100% safe, verified, and free.",
    images: ["/playstore-icon.png"],
  },
}

export default function DownloadLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return <>{children}</>
}
