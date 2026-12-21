"use client";

import React, { useEffect, useMemo, useRef } from "react";
import { useLocale } from "next-intl";
import { usePathname } from "@/navigation";

declare global {
  interface Window {
    google?: {
      translate?: {
        TranslateElement?: new (
          options: {
            pageLanguage: string;
            includedLanguages?: string;
            autoDisplay?: boolean;
          },
          elementId: string
        ) => unknown;
      };
    };
    googleTranslateElementInit?: () => void;
  }
}

export const UNTRANSLATED_ROUTE_PREFIXES = [
  "/about",
  "/contact",
  "/download",
  "/privacy-policy",
  "/refund-policy",
  "/terms",
  "/trades",
  "/checkout",
  "/admin/activity-logs",
  "/admin/notification-center",
];

export function isUntranslatedPath(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  if (pathname === "/") return true;
  return UNTRANSLATED_ROUTE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

const SUPPORTED_GOOGLE_LANGS = "en,hi,bn,te,ta,mr,gu,kn,ml,pa,or,as";

export function setGoogleTranslateCookie(targetLang: string) {
  if (typeof document === "undefined") return;
  const value = targetLang === "en" ? "" : `/en/${targetLang}`;

  if (!value) {
    document.cookie = "googtrans=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/";
    const host = window.location.hostname;
    if (host && host !== "localhost") {
      document.cookie = `googtrans=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/; domain=.${host}`;
    }
    return;
  }

  document.cookie = `googtrans=${value}; path=/`;
  const host = window.location.hostname;
  if (host && host !== "localhost") {
    document.cookie = `googtrans=${value}; path=/; domain=.${host}`;
  }
}

function triggerGoogleCombo(targetLang: string): boolean {
  if (typeof document === "undefined") return false;
  const combo = document.querySelector<HTMLSelectElement>(".goog-te-combo");
  if (!combo) return false;
  if (combo.value !== targetLang) {
    combo.value = targetLang;
    combo.dispatchEvent(new Event("change", { bubbles: true }));
  }
  return true;
}

export default function AutoPageTranslate({
  children,
}: {
  children: React.ReactNode;
}) {
  const locale = useLocale();
  const pathname = usePathname();
  const scriptLoadedRef = useRef(false);

  const isUntranslatedRoute = useMemo(() => isUntranslatedPath(pathname), [pathname]);
  const shouldTranslate = isUntranslatedRoute && locale !== "en";

  useEffect(() => {
    const targetLang = shouldTranslate ? locale : "en";
    setGoogleTranslateCookie(targetLang);

    // If user navigated via <Link> from a Google-translated page to a native page or English,
    // reload once so React DOM is clean without leftover <font> nodes.
    const isDomTranslated =
      document.documentElement.classList.contains("translated-ltr") ||
      document.documentElement.classList.contains("translated-rtl");

    if (!shouldTranslate) {
      if (isDomTranslated) {
        window.location.reload();
      }
      return;
    }

    let attempts = 0;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;

    const applyTranslation = () => {
      if (triggerGoogleCombo(targetLang)) return;
      if (attempts < 20) {
        attempts += 1;
        retryTimer = setTimeout(applyTranslation, 150);
      }
    };

    window.googleTranslateElementInit = () => {
      const TranslateElement = window.google?.translate?.TranslateElement;
      if (!TranslateElement) return;
      const container = document.getElementById("google_translate_element");
      if (container && container.childElementCount === 0) {
        new TranslateElement(
          {
            pageLanguage: "en",
            includedLanguages: SUPPORTED_GOOGLE_LANGS,
            autoDisplay: false,
          },
          "google_translate_element"
        );
      }
      applyTranslation();
    };

    if (window.google?.translate?.TranslateElement) {
      window.googleTranslateElementInit();
    } else if (!scriptLoadedRef.current && !document.getElementById("google-translate-script")) {
      scriptLoadedRef.current = true;
      const script = document.createElement("script");
      script.id = "google-translate-script";
      script.src = "https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit";
      script.async = true;
      document.body.appendChild(script);
    }

    return () => {
      if (retryTimer) clearTimeout(retryTimer);
    };
  }, [locale, shouldTranslate]);

  return (
    <>
      <div id="google_translate_element" className="hidden" aria-hidden="true" />
      <div
        lang={isUntranslatedRoute ? "en" : undefined}
        translate={isUntranslatedRoute ? "yes" : undefined}
      >
        {children}
      </div>
    </>
  );
}
