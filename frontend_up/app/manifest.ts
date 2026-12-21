import { MetadataRoute } from "next";
import {
  ANDROID_PACKAGE_NAME,
  APP_DISPLAY_NAME,
  BRAND_NAME,
  PLAY_STORE_URL,
} from "@/lib/seo";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${BRAND_NAME} - ${APP_DISPLAY_NAME}`,
    short_name: BRAND_NAME,
    description:
      "Connect skilled workers and daily wage earners directly with verified employers across India with zero commission.",
    start_url: "/en",
    scope: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#6366f1",
    orientation: "portrait",
    lang: "en-IN",
    categories: ["business", "productivity"],
    icons: [
      {
        src: "/icon.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/logo.png",
        sizes: "512x512",
        type: "image/png",
      },
      {
        src: "/apple-icon.png",
        sizes: "180x180",
        type: "image/png",
      },
    ],
    related_applications: [
      {
        platform: "play",
        url: PLAY_STORE_URL,
        id: ANDROID_PACKAGE_NAME,
      },
    ],
    prefer_related_applications: false,
  };
}
