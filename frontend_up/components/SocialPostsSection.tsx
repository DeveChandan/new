"use client";

import { useEffect, useState } from "react";
import { ExternalLink, Share2 } from "lucide-react";
import { apiClient } from "@/lib/api";
import { buildSafeSocialEmbedUrl, type SocialPost } from "@/lib/socialEmbeds";

export default function SocialPostsSection() {
  const [posts, setPosts] = useState<SocialPost[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    apiClient
      .getSettings()
      .then((settings: any) => {
        if (!active) return;
        const raw = Array.isArray(settings?.social_posts) ? settings.social_posts : [];
        const valid = raw.filter(
          (post: SocialPost) => post && post.isActive !== false && Boolean(buildSafeSocialEmbedUrl(post))
        );
        setPosts(valid);
      })
      .catch(() => {
        // Keep homepage clean if settings fetch fails
      })
      .finally(() => {
        if (active) setLoaded(true);
      });

    return () => {
      active = false;
    };
  }, []);

  if (!loaded || posts.length === 0) {
    return null;
  }

  return (
    <section className="py-12 sm:py-16 px-4 sm:px-6 lg:px-8 relative z-10 border-t border-border/60 bg-muted/20">
      <div className="max-w-7xl mx-auto">
        <div className="text-center max-w-2xl mx-auto mb-8 sm:mb-10">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-bold mb-3 border border-primary/20">
            <Share2 className="w-3.5 h-3.5" />
            Latest Social Updates
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-foreground">
            From Facebook &amp; Instagram
          </h2>
          <p className="text-xs sm:text-sm text-muted-foreground mt-1">
            Recent announcements, hiring drives, and stories shared by Shramik Seva.
          </p>
        </div>

        <div
          className={`grid gap-6 ${
            posts.length === 1
              ? "grid-cols-1 max-w-lg mx-auto"
              : posts.length === 2
                ? "grid-cols-1 md:grid-cols-2 max-w-4xl mx-auto"
                : "grid-cols-1 md:grid-cols-2 lg:grid-cols-3"
          }`}
        >
          {posts.map((post) => {
            const embedUrl = buildSafeSocialEmbedUrl(post);
            if (!embedUrl) return null;
            const isInstagram = post.platform === "instagram";

            return (
              <div
                key={post.id}
                className="rounded-2xl bg-card border border-border/80 shadow-sm overflow-hidden flex flex-col"
              >
                {post.title ? (
                  <div className="px-4 py-3 border-b border-border/60 flex items-center justify-between gap-2">
                    <span className="text-sm font-bold truncate">{post.title}</span>
                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-muted text-muted-foreground shrink-0">
                      {post.platform}
                    </span>
                  </div>
                ) : null}

                <div className="w-full flex-1 flex justify-center bg-white">
                  <iframe
                    src={embedUrl}
                    title={post.title || `Shramik Seva ${post.platform} post`}
                    className="w-full border-0"
                    style={{ height: isInstagram ? 520 : 460 }}
                    loading="lazy"
                    allow="encrypted-media; picture-in-picture; web-share"
                    sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
                  />
                </div>

                <div className="px-4 py-2.5 border-t border-border/60 bg-card flex items-center justify-between text-xs">
                  <span className="text-muted-foreground capitalize font-medium">
                    {post.platform} Post
                  </span>
                  <a
                    href={post.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                  >
                    <span>Open on {isInstagram ? "Instagram" : "Facebook"}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
