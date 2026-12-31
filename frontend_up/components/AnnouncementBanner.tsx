"use client"

import React, { useState, useEffect, useCallback } from "react"
import { usePathname } from "next/navigation"
import { apiClient } from "@/lib/api"
import {
  Wrench,
  AlertTriangle,
  ShieldAlert,
  Sparkles,
  X,
  ExternalLink,
  Megaphone,
  ChevronLeft,
  ChevronRight
} from "lucide-react"
import { Button } from "@/components/ui/button"

interface Announcement {
  _id: string
  title: string
  message: string
  type: "maintenance" | "info" | "warning" | "critical" | "success"
  targetAudience: "all" | "worker" | "employer"
  platform: "all" | "web" | "mobile"
  isActive: boolean
  isDismissible: boolean
  actionUrl?: string
  actionLabel?: string
  startDate?: string
  endDate?: string
}

export default function AnnouncementBanner() {
  const pathname = usePathname()
  const isAdminRoute = /^\/(?:[a-z]{2}\/)?admin(?:\/|$)/.test(pathname || "")
  const [announcements, setAnnouncements] = useState<Announcement[]>([])
  const [dismissedIds, setDismissedIds] = useState<string[]>([])
  const [activeIndex, setActiveIndex] = useState(0)
  const [isPaused, setIsPaused] = useState(false)

  useEffect(() => {
    try {
      const saved = localStorage.getItem("shramik_dismissed_announcements")
      if (saved) {
        setDismissedIds(JSON.parse(saved))
      }
    } catch {
      // ignore storage errors
    }

    const fetchActive = async () => {
      try {
        const res = await apiClient.getActiveAnnouncements({ platform: "web" })
        if (res.success && Array.isArray(res.announcements)) {
          setAnnouncements(res.announcements)
        }
      } catch {
        // quiet fail on banner fetch
      }
    }

    fetchActive()

    const interval = setInterval(() => {
      if (document.visibilityState === "visible") {
        fetchActive()
      }
    }, 60000)

    const handleRefreshEvent = () => {
      fetchActive()
    }

    const handleStorageChange = () => {
      try {
        const saved = localStorage.getItem("shramik_dismissed_announcements")
        if (saved) {
          setDismissedIds(JSON.parse(saved))
        }
      } catch {
        // ignore
      }
    }

    window.addEventListener("storage", handleStorageChange)
    window.addEventListener("shramik:announcements-updated", handleRefreshEvent)
    return () => {
      clearInterval(interval)
      window.removeEventListener("storage", handleStorageChange)
      window.removeEventListener("shramik:announcements-updated", handleRefreshEvent)
    }
  }, [])

  const visibleAnnouncements = announcements.filter(
    (a) => !a.isDismissible || !dismissedIds.includes(a._id)
  )

  const count = visibleAnnouncements.length
  const safeIndex = count > 0 ? activeIndex % count : 0

  const handleNext = useCallback(() => {
    if (count <= 1) return
    setActiveIndex((prev) => (prev + 1) % count)
  }, [count])

  const handlePrev = useCallback(() => {
    if (count <= 1) return
    setActiveIndex((prev) => (prev - 1 + count) % count)
  }, [count])

  // Auto-rotate multiple announcements smoothly every 6s unless hovered/focused
  useEffect(() => {
    if (count <= 1 || isPaused) return
    const timer = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % count)
    }, 6000)
    return () => clearInterval(timer)
  }, [count, isPaused])

  const handleDismiss = (id: string) => {
    const updated = [...dismissedIds, id]
    setDismissedIds(updated)
    setActiveIndex(0)
    try {
      localStorage.setItem("shramik_dismissed_announcements", JSON.stringify(updated))
    } catch {
      // ignore
    }
  }

  if (count === 0) {
    return null
  }

  const current = visibleAnnouncements[safeIndex]

  const getTypeStyles = (type: string) => {
    switch (type) {
      case "maintenance":
        return {
          bg: "bg-amber-600 text-white shadow-amber-900/20",
          badge: "bg-amber-800/40 text-amber-100 border-amber-400/30",
          msgText: "text-white/95",
          actionBtn: "bg-white/20 hover:bg-white/30 text-white",
          closeBtn: "text-white hover:bg-white/20 hover:text-white",
          icon: <Wrench className="w-4 h-4 shrink-0 text-amber-200" />,
          label: "Maintenance Notice"
        }
      case "critical":
        return {
          bg: "bg-rose-600 text-white shadow-rose-900/20",
          badge: "bg-rose-800/40 text-rose-100 border-rose-400/30",
          msgText: "text-white/95",
          actionBtn: "bg-white/20 hover:bg-white/30 text-white",
          closeBtn: "text-white hover:bg-white/20 hover:text-white",
          icon: <ShieldAlert className="w-4 h-4 shrink-0 text-rose-200" />,
          label: "Critical Alert"
        }
      case "warning":
        return {
          bg: "bg-amber-400 text-slate-950 shadow-amber-900/15",
          badge: "bg-slate-950/10 text-slate-950 border-slate-950/20",
          msgText: "text-slate-900",
          actionBtn: "bg-slate-950/10 hover:bg-slate-950/20 text-slate-950",
          closeBtn: "text-slate-950 hover:bg-slate-950/15 hover:text-slate-950",
          icon: <AlertTriangle className="w-4 h-4 shrink-0 text-slate-950" />,
          label: "Important Update"
        }
      case "success":
        return {
          bg: "bg-emerald-600 text-white shadow-emerald-900/20",
          badge: "bg-emerald-800/40 text-emerald-100 border-emerald-400/30",
          msgText: "text-white/95",
          actionBtn: "bg-white/20 hover:bg-white/30 text-white",
          closeBtn: "text-white hover:bg-white/20 hover:text-white",
          icon: <Sparkles className="w-4 h-4 shrink-0 text-emerald-200" />,
          label: "Announcement"
        }
      case "info":
      default:
        return {
          bg: "bg-indigo-600 text-white shadow-indigo-900/20",
          badge: "bg-indigo-800/40 text-indigo-100 border-indigo-400/30",
          msgText: "text-white/95",
          actionBtn: "bg-white/20 hover:bg-white/30 text-white",
          closeBtn: "text-white hover:bg-white/20 hover:text-white",
          icon: <Megaphone className="w-4 h-4 shrink-0 text-indigo-200" />,
          label: "Notice"
        }
    }
  }

  const theme = getTypeStyles(current.type)
  const useMarquee = `${current.title}: ${current.message}`.length > 75

  return (
    <div
      className={`group/banner relative z-30 w-full overflow-hidden animate-announcement-in ${isAdminRoute ? "lg:pl-64" : ""}`}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocus={() => setIsPaused(true)}
      onBlur={() => setIsPaused(false)}
      role="region"
      aria-label="Broadcast announcements"
    >
      <div className={`w-full px-3 sm:px-4 py-2 sm:py-2.5 transition-colors duration-300 shadow-md ${theme.bg}`}>
        <div
          key={current._id}
          className="max-w-7xl mx-auto flex items-center justify-between gap-2 sm:gap-3 text-xs sm:text-sm animate-announcement-slide"
        >
          <div className="flex items-center gap-2 sm:gap-2.5 flex-1 min-w-0">
            {theme.icon}
            <span
              className={`hidden xs:inline-flex sm:inline-flex items-center px-2 py-0.5 rounded-full text-[10px] sm:text-xs font-bold uppercase tracking-wider border shrink-0 ${theme.badge}`}
            >
              {theme.label}
            </span>

            {useMarquee ? (
              <div className="flex-1 min-w-0 overflow-hidden whitespace-nowrap [mask-image:linear-gradient(to_right,transparent,black_3%,black_97%,transparent)]">
                <div className="animate-announcement-marquee">
                  <span className="inline-flex items-center gap-1.5 pr-12">
                    <span className="font-semibold">{current.title}:</span>
                    <span className={`${theme.msgText} font-normal`}>{current.message}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 pr-12" aria-hidden="true">
                    <span className="font-semibold">{current.title}:</span>
                    <span className={`${theme.msgText} font-normal`}>{current.message}</span>
                  </span>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 flex-1 min-w-0 truncate">
                <span className="font-semibold shrink-0">{current.title}:</span>
                <span className={`${theme.msgText} font-normal truncate`}>{current.message}</span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            {count > 1 && (
              <div className="flex items-center gap-0.5 mr-1">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handlePrev}
                  className={`h-6 w-6 p-0 rounded-full ${theme.closeBtn}`}
                  aria-label="Previous announcement"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </Button>
                <span className="text-[11px] font-medium tabular-nums opacity-85 px-0.5">
                  {safeIndex + 1}/{count}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleNext}
                  className={`h-6 w-6 p-0 rounded-full ${theme.closeBtn}`}
                  aria-label="Next announcement"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </Button>
              </div>
            )}

            {current.actionUrl && (
              <a
                href={current.actionUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={`inline-flex items-center gap-1 font-medium px-2.5 py-1 rounded-md text-xs transition-colors ${theme.actionBtn}`}
              >
                {current.actionLabel || "Learn More"}
                <ExternalLink className="w-3 h-3" />
              </a>
            )}

            {current.isDismissible && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => handleDismiss(current._id)}
                className={`h-7 w-7 p-0 rounded-full ${theme.closeBtn}`}
                aria-label="Dismiss banner"
              >
                <X className="w-4 h-4" />
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
