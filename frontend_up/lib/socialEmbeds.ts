export type SocialPlatform = "facebook" | "instagram";

export interface SocialPost {
  id: string;
  platform: SocialPlatform;
  url: string;
  title?: string;
  isActive: boolean;
}

const FACEBOOK_HOSTS = new Set(["facebook.com", "www.facebook.com", "m.facebook.com", "fb.watch"]);
const INSTAGRAM_HOSTS = new Set(["instagram.com", "www.instagram.com"]);

export function detectSocialPlatform(rawUrl: string): SocialPlatform | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== "https:") return null;
    const host = parsed.hostname.toLowerCase();
    if (INSTAGRAM_HOSTS.has(host)) return "instagram";
    if (FACEBOOK_HOSTS.has(host)) return "facebook";
    return null;
  } catch {
    return null;
  }
}

export function buildSafeSocialEmbedUrl(post: Pick<SocialPost, "platform" | "url">): string | null {
  try {
    const parsed = new URL(post.url.trim());
    if (parsed.protocol !== "https:") return null;
    const host = parsed.hostname.toLowerCase();

    if (post.platform === "instagram" || INSTAGRAM_HOSTS.has(host)) {
      const match = parsed.pathname.match(/^\/(p|reel|tv)\/([A-Za-z0-9_-]+)/);
      if (!match) return null;
      return `https://www.instagram.com/${match[1]}/${match[2]}/embed/captioned/`;
    }

    if (FACEBOOK_HOSTS.has(host)) {
      const cleanHref = parsed.toString();
      const isVideo =
        host === "fb.watch" ||
        parsed.pathname.includes("/videos/") ||
        parsed.pathname.includes("/reel/") ||
        parsed.pathname.includes("/watch");
      const pluginPath = isVideo ? "video.php" : "post.php";
      return `https://www.facebook.com/plugins/${pluginPath}?href=${encodeURIComponent(cleanHref)}&show_text=true&width=500`;
    }

    return null;
  } catch {
    return null;
  }
}
