"use client"

import React, { useEffect } from "react"
import Script from "next/script"

export const DEFAULT_PIXEL_ID = "1022725966824889"

interface MetaPixelProps {
  pixelId?: string
}

/**
 * Global helper to track standard Meta Pixel events (PageView, ViewContent, Lead, etc.)
 */
export const trackMetaEvent = (
  eventName: "PageView" | "ViewContent" | "Lead" | "InitiateCheckout" | "Contact" | string,
  params?: Record<string, any>
) => {
  if (typeof window !== "undefined" && (window as any).fbq) {
    try {
      (window as any).fbq("track", eventName, params)
    } catch (err) {
      console.warn("[MetaPixel] Failed to track event:", eventName, err)
    }
  }
}

/**
 * Global helper to track custom Meta Pixel events (AppDownloadClick, DirectApkDownload, etc.)
 */
export const trackMetaCustomEvent = (
  eventName: string,
  params?: Record<string, any>
) => {
  if (typeof window !== "undefined" && (window as any).fbq) {
    try {
      (window as any).fbq("trackCustom", eventName, params)
    } catch (err) {
      console.warn("[MetaPixel] Failed to track custom event:", eventName, err)
    }
  }
}

/**
 * Specialized helper fired whenever user clicks any App Download action
 */
export const trackAppDownloadClick = ({
  platform,
  channel,
  targetRole,
  campaign,
}: {
  platform: "android" | "ios" | "desktop" | "apk"
  channel: "google_play" | "app_store" | "direct_apk" | "qr_code"
  targetRole?: string
  campaign?: string
}) => {
  // Fire high-value standard 'Lead' event for Meta ad delivery optimization
  trackMetaEvent("Lead", {
    content_name: "Shramik Seva App Download",
    content_category: "Mobile App",
    platform,
    channel,
    target_role: targetRole || "general",
    campaign: campaign || "meta_promotion",
    value: 1.0,
    currency: "INR",
  })

  // Also fire granular custom event
  trackMetaCustomEvent("AppDownloadClick", {
    platform,
    channel,
    target_role: targetRole || "general",
    campaign: campaign || "meta_promotion",
    timestamp: new Date().toISOString(),
  })
}

export default function MetaPixel({ pixelId }: MetaPixelProps) {
  const activePixelId =
    pixelId ||
    process.env.NEXT_PUBLIC_META_PIXEL_ID ||
    DEFAULT_PIXEL_ID

  useEffect(() => {
    // Track initial page view on mount
    if (typeof window !== "undefined" && (window as any).fbq) {
      (window as any).fbq("track", "PageView")
    }
  }, [])

  if (!activePixelId) return null

  return (
    <>
      <Script
        id="meta-pixel-script"
        strategy="afterInteractive"
        dangerouslySetInnerHTML={{
          __html: `
            !function(f,b,e,v,n,t,s)
            {if(f.fbq)return;n=f.fbq=function(){n.callMethod?
            n.callMethod.apply(n,arguments):n.queue.push(arguments)};
            if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
            n.queue=[];t=b.createElement(e);t.async=!0;
            t.src=v;s=b.getElementsByTagName(e)[0];
            s.parentNode.insertBefore(t,s)}(window, document,'script',
            'https://connect.facebook.net/en_US/fbevents.js');
            fbq('init', '${activePixelId}');
            fbq('track', 'PageView');
          `,
        }}
      />
      <noscript>
        <img
          height="1"
          width="1"
          style={{ display: "none" }}
          src={`https://www.facebook.com/tr?id=${activePixelId}&ev=PageView&noscript=1`}
          alt=""
        />
      </noscript>
    </>
  )
}
