"use client";

import { useState, useEffect, useCallback } from "react";
import { apiClient } from "@/lib/api";
import {
  buildSafeSocialEmbedUrl,
  detectSocialPlatform,
  type SocialPost,
} from "@/lib/socialEmbeds";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import {
  ArrowDown,
  ArrowUp,
  ExternalLink,
  Eye,
  Loader2,
  Plus,
  Save,
  Share2,
  Trash2,
} from "lucide-react";

const MAX_POSTS = 12;

export default function AdminSocialPostsPage() {
  const [posts, setPosts] = useState<SocialPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [newUrl, setNewUrl] = useState("");
  const [newTitle, setNewTitle] = useState("");
  const [previewId, setPreviewId] = useState<string | null>(null);

  const loadPosts = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const settings: any = await apiClient.getSettings();
      const loaded = Array.isArray(settings?.social_posts) ? settings.social_posts : [];
      setPosts(loaded);
    } catch (err: any) {
      setError(err?.message || "Failed to load social posts");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPosts();
  }, [loadPosts]);

  const detectedPlatform = newUrl.trim() ? detectSocialPlatform(newUrl) : null;

  const handleAddPost = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (posts.length >= MAX_POSTS) {
      setError(`Maximum ${MAX_POSTS} social posts allowed.`);
      return;
    }

    const platform = detectSocialPlatform(newUrl);
    if (!platform) {
      setError("Please enter a valid https:// Facebook or Instagram post/reel/video URL.");
      return;
    }

    const candidate: SocialPost = {
      id: `post-${Date.now()}`,
      platform,
      url: newUrl.trim(),
      title: newTitle.trim(),
      isActive: true,
    };

    if (!buildSafeSocialEmbedUrl(candidate)) {
      setError(
        platform === "instagram"
          ? "Use a direct Instagram post or reel URL (e.g., https://www.instagram.com/p/SHORTCODE/)."
          : "Use a valid public Facebook post, video, or reel URL."
      );
      return;
    }

    setPosts((prev) => [candidate, ...prev]);
    setNewUrl("");
    setNewTitle("");
    toast.info("Post added to list — click Save Changes to publish on the homepage.");
  };

  const handleToggle = (id: string) => {
    setPosts((prev) =>
      prev.map((post) => (post.id === id ? { ...post, isActive: !post.isActive } : post))
    );
  };

  const handleDelete = (id: string) => {
    setPosts((prev) => prev.filter((post) => post.id !== id));
    if (previewId === id) setPreviewId(null);
  };

  const handleMove = (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= posts.length) return;
    setPosts((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(targetIndex, 0, moved);
      return next;
    });
  };

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    setError("");
    try {
      await apiClient.updateSetting("social_posts", posts);
      toast.success("Social posts saved! Changes are now live on the homepage.");
    } catch (err: any) {
      const msg = err?.message || "Failed to save social posts";
      setError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold flex items-center gap-2">
            <Share2 className="w-7 h-7 text-primary" />
            Homepage Social Posts
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Add or swap public Facebook and Instagram posts shown on the home landing page — no API token or redeploy needed.
          </p>
        </div>

        <Button onClick={handleSave} disabled={saving} className="gap-2 shrink-0">
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          {saving ? "Saving..." : "Save Changes"}
        </Button>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-destructive/15 border border-destructive/30 text-sm text-destructive flex items-center justify-between gap-4">
          <span>{error}</span>
          <Button variant="outline" size="sm" onClick={loadPosts}>
            Retry
          </Button>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Add Facebook or Instagram Post</CardTitle>
          <CardDescription>
            Paste a public post, reel, or video URL (e.g.{" "}
            <code className="text-xs bg-muted px-1 py-0.5 rounded">https://www.instagram.com/p/...</code> or{" "}
            <code className="text-xs bg-muted px-1 py-0.5 rounded">https://www.facebook.com/.../posts/...</code>).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleAddPost} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-2 space-y-2">
                <Label htmlFor="social-url">Post / Reel URL</Label>
                <div className="flex items-center gap-2">
                  <Input
                    id="social-url"
                    type="url"
                    required
                    placeholder="https://www.instagram.com/p/..."
                    value={newUrl}
                    onChange={(e) => setNewUrl(e.target.value)}
                  />
                  {detectedPlatform && (
                    <Badge variant="secondary" className="capitalize shrink-0">
                      {detectedPlatform}
                    </Badge>
                  )}
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="social-title">Card Label (Optional)</Label>
                <Input
                  id="social-title"
                  placeholder="e.g. Hiring Drive Update"
                  maxLength={120}
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                />
              </div>
            </div>

            <Button type="submit" variant="secondary" className="gap-2">
              <Plus className="w-4 h-4" />
              Add to List
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">
            Configured Posts ({posts.length}/{MAX_POSTS})
          </CardTitle>
          <CardDescription>
            Active posts appear on the homepage in the order shown below. Remember to click <strong>Save Changes</strong> after editing.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {posts.length === 0 ? (
            <div className="py-10 text-center text-sm text-muted-foreground border border-dashed rounded-xl">
              No social posts configured yet. The homepage section stays hidden until you add and save at least one active post.
            </div>
          ) : (
            <div className="space-y-4">
              {posts.map((post, index) => {
                const embedUrl = buildSafeSocialEmbedUrl(post);
                const isPreviewOpen = previewId === post.id;

                return (
                  <div
                    key={post.id}
                    className="rounded-xl border border-border bg-card p-4 space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <Badge variant={post.platform === "instagram" ? "default" : "secondary"} className="capitalize">
                            {post.platform}
                          </Badge>
                          <span className="font-semibold text-sm truncate">
                            {post.title || "Untitled Post"}
                          </span>
                          {!post.isActive && (
                            <Badge variant="outline" className="text-muted-foreground">
                              Hidden
                            </Badge>
                          )}
                        </div>
                        <a
                          href={post.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs text-muted-foreground hover:text-primary inline-flex items-center gap-1 break-all"
                        >
                          <span className="truncate max-w-md">{post.url}</span>
                          <ExternalLink className="w-3 h-3 shrink-0" />
                        </a>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 flex-wrap">
                        <div className="flex items-center gap-2 pr-2 border-r border-border">
                          <Switch
                            checked={post.isActive}
                            onCheckedChange={() => handleToggle(post.id)}
                            aria-label="Toggle visibility"
                          />
                          <span className="text-xs text-muted-foreground">
                            {post.isActive ? "Visible" : "Hidden"}
                          </span>
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          className="h-8 w-8"
                          disabled={index === 0}
                          onClick={() => handleMove(index, -1)}
                          aria-label="Move up"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          className="h-8 w-8"
                          disabled={index === posts.length - 1}
                          onClick={() => handleMove(index, 1)}
                          aria-label="Move down"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-8 gap-1"
                          onClick={() => setPreviewId(isPreviewOpen ? null : post.id)}
                        >
                          <Eye className="w-3.5 h-3.5" />
                          {isPreviewOpen ? "Hide" : "Preview"}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-destructive hover:bg-destructive/10"
                          onClick={() => handleDelete(post.id)}
                          aria-label="Delete post"
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </div>

                    {isPreviewOpen && embedUrl && (
                      <div className="pt-3 border-t border-border flex justify-center">
                        <iframe
                          src={embedUrl}
                          title={post.title || `${post.platform} preview`}
                          className="w-full max-w-md border rounded-xl bg-white"
                          style={{ height: post.platform === "instagram" ? 480 : 420 }}
                          loading="lazy"
                          allow="encrypted-media; picture-in-picture; web-share"
                          sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
