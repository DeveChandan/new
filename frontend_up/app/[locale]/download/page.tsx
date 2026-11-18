"use client"

import React, { useState, useEffect } from "react"
import { useSearchParams } from "next/navigation"
import Image from "next/image"
import { motion, AnimatePresence } from "framer-motion"
import {
  Smartphone,
  Star,
  ShieldCheck,
  PhoneCall,
  Coins,
  Users,
  Clock,
  QrCode,
  ChevronDown,
  ChevronUp,
  Sparkles,
  Zap,
  MapPin,
  CheckCircle2,
  TrendingUp,
  Building2,
  HardHat,
  Wrench,
  Paintbrush,
  Hammer,
  Share2,
  Shield,
  Download,
  MessageCircle,
  Camera,
  KeyRound,
  Check,
  Truck,
  ArrowRight,
  BadgeCheck,
  UserCheck,
  Briefcase,
  Layers,
  FileCheck,
  AlertCircle
} from "lucide-react"
import { Button } from "@/components/ui/button"
import PublicNavbar from "@/components/PublicNavbar"
import { apiClient } from "@/lib/api"
import { trackMetaEvent, trackMetaCustomEvent, trackAppDownloadClick } from "@/components/analytics/MetaPixel"

const FALLBACK_PLAY_STORE_URL = "https://play.google.com/store/apps/details?id=com.shramikseva.app"
const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api"

// Real trade categories supported by the platform (from workerTypeSkills)
const REAL_CATEGORIES = [
  { id: "security", name: "Security Guards & Supervisors", icon: ShieldCheck, typicalRole: "Commercial & Residential" },
  { id: "mason", name: "Masons & Construction Workers", icon: HardHat, typicalRole: "Civil & Building Work" },
  { id: "electrician", name: "Electricians", icon: Zap, typicalRole: "Wiring & Installations" },
  { id: "plumber", name: "Plumbers", icon: Wrench, typicalRole: "Piping & Maintenance" },
  { id: "carpenter", name: "Carpenters & Woodworkers", icon: Hammer, typicalRole: "Furniture & Fit-outs" },
  { id: "housekeeping", name: "Housekeepers & Facility Staff", icon: Sparkles, typicalRole: "Cleaning & Maintenance" },
  { id: "welder", name: "Welders & Fabricators", icon: Layers, typicalRole: "Metal & Fabrication" },
  { id: "driver", name: "Commercial Drivers", icon: Truck, typicalRole: "Transport & Deliveries" },
]

interface SiteStats {
  totalUsers?: string
  totalWorkers?: string
  totalEmployers?: string
  totalJobs?: string
  activeJobs?: string
  successRate?: string
  avgHireTime?: string
}

interface Testimonial {
  _id: string
  author: string
  role: string
  quote: string
  rating: number
  city?: string
}

export default function AppDownloadPage() {
  const searchParams = useSearchParams()
  const targetParam = searchParams.get("target") // 'worker' | 'employer'
  const utmSource = searchParams.get("utm_source") || "meta"
  const utmCampaign = searchParams.get("utm_campaign") || "app_promotion"
  const autoRedirect = searchParams.get("auto_redirect") === "1"

  // Persona Toggle: 'worker' (Job Seeker) vs 'employer' (Recruiter)
  const [activeRole, setActiveRole] = useState<"worker" | "employer">(
    targetParam === "employer" ? "employer" : "worker"
  )

  const [playStoreUrl, setPlayStoreUrl] = useState<string>(FALLBACK_PLAY_STORE_URL)
  const [deviceType, setDeviceType] = useState<"android" | "ios" | "desktop">("android")
  const [showStickyBar, setShowStickyBar] = useState(false)
  const [openFaq, setOpenFaq] = useState<number | null>(0)
  const [mockupTab, setMockupTab] = useState<"onboarding" | "jobs" | "attendance">("onboarding")
  const [countdown, setCountdown] = useState<number | null>(autoRedirect ? 2 : null)

  // Dynamic Real Data from Database
  const [stats, setStats] = useState<SiteStats | null>(null)
  const [testimonials, setTestimonials] = useState<Testimonial[]>([])

  // 1. Fetch Dynamic Google Play Link, Real Stats & Real Testimonials from Database
  useEffect(() => {
    let isMounted = true

    // Fetch dynamic Play Store link from Admin Settings
    apiClient
      .getSettings()
      .then((settings) => {
        if (isMounted && settings?.playStoreLink && typeof settings.playStoreLink === "string") {
          setPlayStoreUrl(settings.playStoreLink.trim())
        }
      })
      .catch(() => {
        // Fallback assigned
      })

    // Fetch real live platform stats from DB (/api/site/stats)
    fetch(`${API_BASE}/site/stats`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (isMounted && data) {
          setStats(data)
        }
      })
      .catch(() => {
        // Fail silently
      })

    // Fetch approved testimonials from DB (/api/site/testimonials)
    fetch(`${API_BASE}/site/testimonials`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (isMounted && Array.isArray(data) && data.length > 0) {
          setTestimonials(data)
        }
      })
      .catch(() => {
        // Fail silently
      })

    return () => {
      isMounted = false
    }
  }, [])

  // 2. Derive Native Android Market Intent from Play Store URL
  const packageMatch = playStoreUrl.match(/id=([a-zA-Z0-9._]+)/)
  const packageId = packageMatch ? packageMatch[1] : "com.shramikseva.app"
  const playStoreIntentUrl = `market://details?id=${packageId}`

  // 3. Detect Device OS & Track Initial Meta ViewContent
  useEffect(() => {
    if (typeof window !== "undefined") {
      const userAgent = navigator.userAgent || navigator.vendor || (window as any).opera || ""
      let detectedDevice: "android" | "ios" | "desktop" = "android"

      if (/android/i.test(userAgent)) {
        detectedDevice = "android"
      } else if (/iPad|iPhone|iPod/.test(userAgent) && !(window as any).MSStream) {
        detectedDevice = "ios"
      } else {
        detectedDevice = "desktop"
      }
      setDeviceType(detectedDevice)

      trackMetaEvent("ViewContent", {
        content_name: "App Download Landing Page",
        content_category: "Mobile App Install",
        target_role: targetParam || "worker",
        utm_source: utmSource,
        utm_campaign: utmCampaign,
        device: detectedDevice,
      })
    }
  }, [targetParam, utmSource, utmCampaign])

  // 4. Scroll Listener for Mobile Floating Bar
  useEffect(() => {
    const handleScroll = () => {
      if (window.scrollY > 280) {
        setShowStickyBar(true)
      } else {
        setShowStickyBar(false)
      }
    }
    window.addEventListener("scroll", handleScroll, { passive: true })
    return () => window.removeEventListener("scroll", handleScroll)
  }, [])

  // 5. Auto-Redirect Handler if auto_redirect=1
  useEffect(() => {
    if (autoRedirect && countdown !== null) {
      if (countdown > 0) {
        const timer = setTimeout(() => setCountdown(countdown - 1), 1000)
        return () => clearTimeout(timer)
      } else {
        handlePlayStoreClick("auto_redirect")
      }
    }
  }, [autoRedirect, countdown])

  // Handle Play Store Click
  const handlePlayStoreClick = (source: string = "primary_cta") => {
    trackAppDownloadClick({
      platform: "android",
      channel: "google_play",
      targetRole: activeRole,
      campaign: utmCampaign,
    })

    trackMetaCustomEvent("AppInstallIntent", {
      source,
      role: activeRole,
      url: playStoreUrl,
    })

    if (deviceType === "android") {
      window.location.href = playStoreIntentUrl
      setTimeout(() => {
        window.location.href = playStoreUrl
      }, 1500)
    } else {
      window.open(playStoreUrl, "_blank", "noopener,noreferrer")
    }
  }

  // Handle WhatsApp Share Growth Loop
  const handleWhatsAppShare = () => {
    trackMetaCustomEvent("ShareWhatsAppClick", {
      role: activeRole,
      campaign: utmCampaign,
    })

    const shareText = activeRole === "worker"
      ? `Hello! Shramik Job : Find & Hire connects workers directly with employers without agency fees. Download from Google Play Store:\n${playStoreUrl}`
      : `Looking to hire verified workers for your worksite? Install Shramik Job : Find & Hire from Google Play Store with live GPS shift tracking:\n${playStoreUrl}`

    const whatsappUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(shareText)}`
    window.open(whatsappUrl, "_blank", "noopener,noreferrer")
  }

  // Real App Features for Job Seekers (What the app actually has)
  const jobSeekerFeatures = [
    {
      icon: Coins,
      title: "Direct Payments & Zero Brokerage",
      desc: "Receive 100% of your agreed wage directly from the employer via Cash, UPI, or Bank Transfer. No commission cuts.",
      badge: "Free for Workers",
      color: "text-amber-500 bg-amber-500/10"
    },
    {
      icon: PhoneCall,
      title: "Direct Phone Call & In-App Chat",
      desc: "Speak directly with worksite managers and homeowners. Clarify project details and confirm your start date immediately.",
      badge: "Direct Contact",
      color: "text-blue-500 bg-blue-500/10"
    },
    {
      icon: MapPin,
      title: "Jobs Near Your Location",
      desc: "Filter local job openings within your city and pincode, minimizing daily commute time and travel expenses.",
      badge: "Nearby Openings",
      color: "text-emerald-500 bg-emerald-500/10"
    },
    {
      icon: Camera,
      title: "OTP & Photo Work Verification",
      desc: "Check in and check out using the employer's secret OTP and geo-tagged worksite photos, ensuring accurate shift records.",
      badge: "Dispute-Free",
      color: "text-purple-500 bg-purple-500/10"
    },
    {
      icon: BadgeCheck,
      title: "Verified Skilled Profile",
      desc: "Build credibility with a verified identity and skills portfolio, helping you secure continuous projects with reputable employers.",
      badge: "Verified Badge",
      color: "text-indigo-500 bg-indigo-500/10"
    },
    {
      icon: Smartphone,
      title: "Simple Mobile Interface",
      desc: "Fast, lightweight (~14 MB) mobile experience designed to work reliably on standard 4G and 5G Android devices.",
      badge: "Lightweight App",
      color: "text-rose-500 bg-rose-500/10"
    }
  ]

  // Real App Features for Recruiters / Employers (What the app actually has)
  const recruiterFeatures = [
    {
      icon: Zap,
      title: "Quick Worksite Hiring",
      desc: "Post your job requirements in under 60 seconds with required skills, location, and daily rate, or browse nearby active candidates.",
      badge: "Fast Turnaround",
      color: "text-amber-500 bg-amber-500/10"
    },
    {
      icon: ShieldCheck,
      title: "Verified Workforce",
      desc: "Review candidate profiles with document verification and past feedback to ensure worksite reliability and safety.",
      badge: "Verified Profiles",
      color: "text-emerald-500 bg-emerald-500/10"
    },
    {
      icon: Clock,
      title: "Live GPS & Photo Shift Attendance",
      desc: "Monitor on-site worker check-in times, GPS location validation, and shift progress photos directly on your mobile device.",
      badge: "Live Monitoring",
      color: "text-blue-500 bg-blue-500/10"
    },
    {
      icon: KeyRound,
      title: "Secure OTP Shift Validation",
      desc: "Shifts only commence and conclude when the worker enters the unique verification OTP generated by your account.",
      badge: "Accurate Records",
      color: "text-purple-500 bg-purple-500/10"
    },
    {
      icon: Coins,
      title: "Zero Agency Markups",
      desc: "Eliminate expensive middleman markups. Hire skilled tradespeople at direct, transparent wage terms.",
      badge: "Direct Terms",
      color: "text-indigo-500 bg-indigo-500/10"
    },
    {
      icon: MessageCircle,
      title: "Direct Calling & Real-Time Chat",
      desc: "Coordinate directly with your worksite team through built-in messaging and one-tap voice calls.",
      badge: "Instant Reach",
      color: "text-rose-500 bg-rose-500/10"
    }
  ]

  // Clear, factual FAQs based on actual application functionality
  const faqs = [
    {
      q: "Where can I install the official application?",
      a: "The application is officially published on Google Play Store as 'Shramik Job : Find & Hire' by SDR Security Management. You can install it directly by tapping the 'Install on Google Play' button on this page."
    },
    {
      q: "Is the app free for job seekers and workers?",
      a: "Yes. Downloading the app, creating a worker profile, browsing job openings, and receiving direct calls from employers is completely free. We do not deduct any commission from your earned wages."
    },
    {
      q: "How does registration and login work?",
      a: "You only need your 10-digit mobile number. You will receive a 6-digit SMS OTP to verify your account in seconds without complicated paperwork."
    },
    {
      q: "How does the work verification and attendance feature work?",
      a: "When a worker arrives on site, the recruiter provides a start-work OTP. The worker enters the OTP in the app and takes a geo-tagged site photo. When the shift ends, an end-work OTP is entered. This creates an unalterable digital attendance record for transparent wage settlements."
    },
    {
      q: "How are payments handled between employers and workers?",
      a: "Employers pay workers directly according to their agreed terms (daily, weekly, or upon project milestone completion) via Cash, UPI, or direct Bank Transfer. The platform does not withhold your payments."
    },
    {
      q: "Is my personal data and identity secure?",
      a: "Yes. The application is verified by Google Play Protect and rated 3+. Personal contact information is shared only between confirmed recruiters and applicants for active hiring discussions."
    }
  ]

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col selection:bg-primary selection:text-primary-foreground font-sans antialiased overflow-x-clip">
      {/* 1. STICKY TOP NAVBAR */}
      <PublicNavbar showBack={false} />

      {/* Auto-Redirect Alert Banner (Only when auto_redirect=1) */}
      {autoRedirect && countdown !== null && (
        <div className="bg-primary text-primary-foreground py-2.5 px-4 text-center text-sm font-semibold animate-pulse shadow-md">
          Redirecting to Google Play Store in {countdown} seconds...{" "}
          <button onClick={() => handlePlayStoreClick("countdown_banner")} className="underline font-bold ml-2 hover:opacity-80">
            Click here if not redirected
          </button>
        </div>
      )}

      {/* 2. HERO SECTION */}
      <section className="relative overflow-hidden pt-10 pb-16 sm:pt-16 sm:pb-24 border-b border-border/40 bg-gradient-to-b from-primary/[0.06] via-background to-background">
        {/* Subtle Ambient Glow */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[650px] h-[320px] bg-primary/10 blur-[130px] rounded-full pointer-events-none -z-10" />

        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col items-center text-center">

            {/* Real Google Play Status Badge */}
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-400 text-xs sm:text-sm font-semibold mb-6 shadow-xs"
            >
              <ShieldCheck className="w-4 h-4 text-emerald-500" />
              <span>Google Play Protect Verified</span>
            </motion.div>

            {/* Official App Profile Card with Direct Download Now Button */}
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.25 }}
              className="bg-card/95 backdrop-blur-md border border-border shadow-xl rounded-2xl p-4 sm:p-5 mb-8 max-w-lg w-full text-left"
            >
              <div className="flex items-center gap-3.5 sm:gap-4">
                <div className="relative w-16 h-16 sm:w-20 sm:h-20 rounded-2xl overflow-hidden shadow-md border border-primary/20 bg-white shrink-0 flex items-center justify-center p-1">
                  <Image
                    src="/playstore-icon.png"
                    alt="Shramik Job : Find & Hire Official Icon"
                    width={80}
                    height={80}
                    className="object-contain"
                    priority
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h3 className="font-extrabold text-base sm:text-lg text-foreground truncate">
                      Shramik Job : Find & Hire
                    </h3>
                    <BadgeCheck className="w-5 h-5 text-emerald-500 shrink-0" />
                  </div>
                  <p className="text-xs text-muted-foreground truncate font-medium">
                    SDR Security Management • Official App
                  </p>
                  <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                    <div className="flex items-center text-amber-500 text-xs font-bold bg-amber-500/10 px-2 py-0.5 rounded-md">
                      <Star className="w-3.5 h-3.5 fill-amber-500 mr-1" />
                      5.0 ★
                    </div>
                    <span className="text-xs font-semibold text-muted-foreground">49 reviews</span>
                    <span className="text-xs font-semibold text-muted-foreground">• 100+ downloads</span>
                    <span className="text-xs font-bold text-emerald-600 bg-emerald-500/10 px-2 py-0.5 rounded-md">
                      Free
                    </span>
                  </div>
                </div>

                {/* Desktop "Download Now" Button */}
                <div className="hidden sm:block shrink-0 pl-1">
                  <Button
                    onClick={() => handlePlayStoreClick("profile_card_desktop")}
                    className="h-11 px-5 rounded-xl bg-gradient-to-r from-primary to-indigo-600 hover:opacity-95 text-primary-foreground font-bold text-xs shadow-md shadow-primary/25 flex items-center gap-2 cursor-pointer active:scale-95 transition-all"
                  >
                    <Download className="w-4 h-4" />
                    <span>Download Now</span>
                  </Button>
                </div>
              </div>

              {/* Mobile "Download Now" Button */}
              <div className="mt-3.5 pt-3 border-t border-border/60 sm:hidden">
                <Button
                  onClick={() => handlePlayStoreClick("profile_card_mobile")}
                  className="w-full h-11 rounded-xl bg-gradient-to-r from-primary to-indigo-600 hover:opacity-95 text-primary-foreground font-bold text-xs shadow-md shadow-primary/25 flex items-center justify-center gap-2 cursor-pointer active:scale-95 transition-all"
                >
                  <Download className="w-4 h-4" />
                  <span>Download Now</span>
                </Button>
              </div>
            </motion.div>

            {/* Clear, Professional English Headline */}
            <motion.h1
              key={activeRole}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="text-3xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight max-w-4xl leading-[1.18] sm:leading-[1.18] mb-4 text-balance"
            >
              {activeRole === "worker" ? (
                <>
                  Find Local Jobs & Connect Directly with Employers —{" "}
                  <span className="bg-gradient-to-r from-primary to-indigo-600 bg-clip-text text-transparent">
                    Zero Brokerage.
                  </span>
                </>
              ) : (
                <>
                  Hire Verified Skilled Workers & Track Site Shifts —{" "}
                  <span className="bg-gradient-to-r from-primary to-indigo-600 bg-clip-text text-transparent">
                    Direct & Fast.
                  </span>
                </>
              )}
            </motion.h1>

            <p className="text-base sm:text-xl text-muted-foreground max-w-2xl mb-8 leading-relaxed text-balance">
              {activeRole === "worker"
                ? "Browse verified job openings in security, electrical, plumbing, masonry, and facility work. Call employers directly and track your daily shift attendance with ease."
                : "Connect directly with verified skilled tradespeople and labour for your worksites. Eliminate agency markups and track daily shifts with live GPS and OTP verification."}
            </p>

            {/* Persona Switcher (Job Seeker vs Recruiter) */}
            <div className="flex bg-muted/80 p-1.5 rounded-2xl border border-border/80 mb-8 max-w-md w-full shadow-inner">
              <button
                type="button"
                onClick={() => {
                  setActiveRole("worker")
                  trackMetaCustomEvent("ToggleRole", { role: "worker" })
                }}
                className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-sm font-bold transition-all duration-200 cursor-pointer ${activeRole === "worker"
                    ? "bg-primary text-primary-foreground shadow-md"
                    : "text-muted-foreground hover:text-foreground"
                  }`}
              >
                <Users className="w-4 h-4" />
                For Job Seekers
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveRole("employer")
                  trackMetaCustomEvent("ToggleRole", { role: "employer" })
                }}
                className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-sm font-bold transition-all duration-200 cursor-pointer ${activeRole === "employer"
                    ? "bg-primary text-primary-foreground shadow-md"
                    : "text-muted-foreground hover:text-foreground"
                  }`}
              >
                <Building2 className="w-4 h-4" />
                For Recruiters
              </button>
            </div>

            {/* Primary Action Button (Official Google Play CTA) */}
            <div className="w-full max-w-md flex flex-col gap-3">
              <Button
                onClick={() => handlePlayStoreClick("hero_primary_button")}
                size="lg"
                className="w-full h-16 py-4 rounded-2xl bg-gradient-to-r from-primary via-primary to-indigo-600 hover:opacity-95 text-primary-foreground font-bold text-base shadow-xl shadow-primary/25 flex items-center justify-center gap-3.5 transition-all duration-200 active:scale-95 cursor-pointer border border-primary/20"
              >
                {/* Official Google Play Icon */}
                <svg className="w-7 h-7 fill-current shrink-0" viewBox="0 0 24 24">
                  <path d="M3.609 1.814L13.793 12 3.61 22.186c-.347-.357-.552-.897-.552-1.579V3.393c0-.682.205-1.222.551-1.579zm11.235 11.235l2.428 2.428-11.75 6.708 9.322-9.136zm0-2.098L5.522 1.815l11.75 6.708-2.428 2.428zm1.061 1.049l3.522 2.012c.983.562.983 1.48 0 2.042l-3.522 2.012-2.128-2.128 2.128-1.938z" />
                </svg>
                <div className="text-left leading-tight">
                  <div className="text-[11px] font-medium opacity-90 uppercase tracking-wider">Get it on</div>
                  <div className="text-lg font-extrabold tracking-wide">Google Play Store</div>
                </div>
              </Button>

              {/* Sub-strip with factual details */}
              <div className="flex items-center justify-center gap-3 text-xs text-muted-foreground pt-1">
                <span className="flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                  Google Play Protect
                </span>
                <span>•</span>
                <span>Rating: 5.0 ★</span>
              </div>

              {/* WhatsApp Share Button */}
              <button
                type="button"
                onClick={handleWhatsAppShare}
                className="mt-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-400 text-xs sm:text-sm font-bold transition-all cursor-pointer"
              >
                <MessageCircle className="w-4 h-4 fill-emerald-500 text-white" />
                <span>Share App Link on WhatsApp</span>
              </button>

              {/* iOS Notice */}
              {deviceType === "ios" && (
                <div className="p-3 bg-muted/60 border border-border/80 rounded-xl text-xs text-muted-foreground text-center">
                  📱 Shramik Job : Find & Hire is currently available for Android devices on Google Play Store.
                </div>
              )}
            </div>

            {/* Desktop QR Code Scanner */}
            {deviceType === "desktop" && (
              <div className="mt-8 p-4 rounded-2xl bg-card border border-border shadow-sm flex items-center gap-4 text-left max-w-sm">
                <div className="p-2 bg-white rounded-xl border border-border/50 shrink-0 shadow-inner">
                  <img
                    src={`https://api.qrserver.com/v1/create-qr-code/?size=110x110&data=${encodeURIComponent(playStoreUrl)}`}
                    alt="Scan QR code to install Shramik Job from Google Play"
                    width={90}
                    height={90}
                    className="rounded-lg"
                  />
                </div>
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-bold text-primary mb-1">
                    <QrCode className="w-3.5 h-3.5" />
                    <span>Scan with Phone Camera</span>
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    Point your Android mobile camera at this QR code to open the Google Play Store page immediately.
                  </p>
                </div>
              </div>
            )}

            {/* Real Metrics Row (Play Store Verified Data) */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 mt-10 pt-8 border-t border-border/50 max-w-3xl w-full text-center">
              <div className="bg-card/60 border border-border/60 p-3 rounded-2xl">
                <span className="text-lg sm:text-2xl font-black text-amber-500">5.0 ★</span>
                <span className="block text-[11px] font-semibold text-muted-foreground mt-0.5">Play Store Rating (49 Reviews)</span>
              </div>
              <div className="bg-card/60 border border-border/60 p-3 rounded-2xl">
                <span className="text-lg sm:text-2xl font-black text-primary">100+</span>
                <span className="block text-[11px] font-semibold text-muted-foreground mt-0.5">Verified Downloads</span>
              </div>
              <div className="bg-card/60 border border-border/60 p-3 rounded-2xl">
                <span className="text-lg sm:text-2xl font-black text-emerald-500">
                  {stats?.activeJobs || "Live"}
                </span>
                <span className="block text-[11px] font-semibold text-muted-foreground mt-0.5">Active Job Openings</span>
              </div>
              <div className="bg-card/60 border border-border/60 p-3 rounded-2xl">
                <span className="text-lg sm:text-2xl font-black text-foreground">
                  {stats?.totalWorkers || "Verified"}
                </span>
                <span className="block text-[11px] font-semibold text-muted-foreground mt-0.5">Registered Workers</span>
              </div>
            </div>

          </div>
        </div>
      </section>

      {/* 3. REAL WORKFORCE CATEGORIES */}
      <section className="py-8 bg-muted/30 border-b border-border/40 overflow-hidden">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-xs uppercase tracking-wider font-extrabold text-muted-foreground flex items-center gap-1.5">
              <TrendingUp className="w-3.5 h-3.5 text-primary" />
              Supported Work Categories
            </h3>
            <span className="text-xs font-bold text-primary">Verified Trades</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {REAL_CATEGORIES.map((cat) => {
              const Icon = cat.icon
              return (
                <div
                  key={cat.id}
                  className="bg-card border border-border/80 rounded-xl p-3 flex items-center gap-3 shadow-xs"
                >
                  <div className="w-9 h-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-foreground truncate">{cat.name}</div>
                    <div className="text-[10px] text-muted-foreground truncate">{cat.typicalRole}</div>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </section>

      {/* 4. REAL IN-APP EXPERIENCE (REFLECTING ACTUAL GOOGLE PLAY LISTING SCREENS) */}
      <section className="py-14 sm:py-20 bg-muted/20 border-b border-border/40">
        <div className="max-w-5xl mx-auto px-4 text-center">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-bold mb-3">
            <Smartphone className="w-3.5 h-3.5" />
            Live App Walkthrough
          </div>
          <h2 className="text-2xl sm:text-4xl font-extrabold mb-3">
            Simple, Transparent, and Built for Everyday Use
          </h2>
          <p className="text-sm sm:text-base text-muted-foreground mb-8 max-w-lg mx-auto">
            Explore how registration, job discovery, and worksite attendance operate directly inside the mobile app.
          </p>

          {/* Interactive Screen Tabs */}
          <div className="flex justify-center gap-2 mb-8 max-w-md mx-auto flex-wrap">
            <button
              type="button"
              onClick={() => setMockupTab("onboarding")}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${mockupTab === "onboarding"
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "bg-card border border-border text-muted-foreground hover:text-foreground"
                }`}
            >
              1. Sign-in & Roles
            </button>
            <button
              type="button"
              onClick={() => setMockupTab("jobs")}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${mockupTab === "jobs"
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "bg-card border border-border text-muted-foreground hover:text-foreground"
                }`}
            >
              2. Job Listings
            </button>
            <button
              type="button"
              onClick={() => setMockupTab("attendance")}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${mockupTab === "attendance"
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "bg-card border border-border text-muted-foreground hover:text-foreground"
                }`}
            >
              3. OTP Attendance
            </button>
          </div>

          {/* Phone Frame Mockup */}
          <div className="relative mx-auto max-w-[340px] bg-card border-8 border-slate-900 dark:border-slate-800 rounded-[44px] shadow-2xl p-4 overflow-hidden text-left">
            {/* Phone Notch */}
            <div className="w-28 h-5 bg-slate-900 dark:bg-slate-800 rounded-b-xl mx-auto mb-3 flex items-center justify-center">
              <div className="w-3 h-3 rounded-full bg-slate-800 dark:bg-slate-700 mr-2" />
              <div className="w-8 h-1 rounded-full bg-slate-800 dark:bg-slate-700" />
            </div>

            {/* Screen 1: Real Onboarding & Role Selection */}
            {mockupTab === "onboarding" && (
              <div className="space-y-3">
                <div className="text-center py-2 border-b border-border">
                  <div className="w-12 h-12 mx-auto mb-1 bg-white rounded-xl p-1 shadow-sm border border-border">
                    <Image
                      src="/playstore-icon.png"
                      alt="Logo"
                      width={44}
                      height={44}
                      className="object-contain mx-auto"
                    />
                  </div>
                  <h4 className="font-extrabold text-sm text-foreground">Welcome to Shramik Seva</h4>
                  <p className="text-[10px] text-muted-foreground">Select your account type to continue</p>
                </div>

                <div className="space-y-2">
                  <div className="p-3 bg-primary/10 border border-primary/40 rounded-xl flex items-center gap-2.5">
                    <HardHat className="w-5 h-5 text-primary shrink-0" />
                    <div>
                      <span className="font-extrabold text-xs text-foreground block">I'm a Job Seeker</span>
                      <span className="text-[10px] text-muted-foreground">Looking for local work opportunities</span>
                    </div>
                  </div>

                  <div className="p-3 bg-muted/60 border border-border rounded-xl flex items-center gap-2.5">
                    <Building2 className="w-5 h-5 text-indigo-600 shrink-0" />
                    <div>
                      <span className="font-extrabold text-xs text-foreground block">I'm a Recruiter</span>
                      <span className="text-[10px] text-muted-foreground">Looking to hire verified workforce</span>
                    </div>
                  </div>
                </div>

                <div className="pt-2 text-center">
                  <span className="text-[10px] text-muted-foreground">Instant sign-in with 10-digit mobile OTP</span>
                </div>
              </div>
            )}

            {/* Screen 2: Real Job Seeker Feed */}
            {mockupTab === "jobs" && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between border-b border-border pb-2">
                  <div className="flex items-center gap-1.5">
                    <Briefcase className="w-4 h-4 text-primary" />
                    <span className="font-extrabold text-xs text-foreground">Nearby Job Openings</span>
                  </div>
                  <span className="text-[10px] bg-emerald-500/10 text-emerald-600 font-bold px-2 py-0.5 rounded-full">
                    Live
                  </span>
                </div>

                <div className="bg-muted/50 p-3 rounded-2xl border border-border/80 space-y-1.5">
                  <div className="flex justify-between items-start">
                    <div>
                      <span className="font-extrabold text-xs text-foreground block">Security Supervisor</span>
                      <span className="text-[10px] text-muted-foreground">Commercial Facility • Full-time</span>
                    </div>
                    <span className="text-[10px] font-bold text-emerald-600 bg-emerald-500/10 px-2 py-0.5 rounded-md">
                      Verified
                    </span>
                  </div>
                  <div className="text-[11px] text-muted-foreground flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-red-500 shrink-0" />
                    <span className="truncate">Sector 62 (1.5 km away)</span>
                  </div>
                  <button
                    onClick={() => handlePlayStoreClick("mockup_call_button")}
                    className="w-full mt-1 bg-primary hover:bg-primary/95 text-primary-foreground text-xs font-bold py-2 rounded-xl flex items-center justify-center gap-1.5 shadow-sm active:scale-95 transition-transform cursor-pointer"
                  >
                    <PhoneCall className="w-3.5 h-3.5" />
                    Direct Call Recruiter
                  </button>
                </div>

                <div className="bg-muted/50 p-3 rounded-2xl border border-border/80 space-y-1">
                  <div className="flex justify-between items-start">
                    <div>
                      <span className="font-extrabold text-xs text-foreground block">Electrician / Maintenance</span>
                      <span className="text-[10px] text-muted-foreground">Wiring & Circuit Work</span>
                    </div>
                    <span className="text-[10px] font-bold text-primary bg-primary/10 px-2 py-0.5 rounded-md">
                      Urgent
                    </span>
                  </div>
                  <div className="text-[11px] text-muted-foreground flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-red-500 shrink-0" />
                    <span className="truncate">Industrial Area (2.8 km away)</span>
                  </div>
                </div>
              </div>
            )}

            {/* Screen 3: Worklog & Attendance (Actual Feature) */}
            {mockupTab === "attendance" && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between border-b border-border pb-2">
                  <div className="flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-primary" />
                    <span className="font-extrabold text-xs text-foreground">Worksite Shift Log</span>
                  </div>
                  <span className="text-[10px] bg-emerald-500/10 text-emerald-600 font-bold px-2 py-0.5 rounded-full">
                    GPS Validated
                  </span>
                </div>

                <div className="bg-muted/50 p-3 rounded-2xl border border-border/80 space-y-2">
                  <div className="flex justify-between text-xs font-bold">
                    <span>Shift Status:</span>
                    <span className="text-emerald-600 font-extrabold">Active (Checked In)</span>
                  </div>

                  <div className="bg-card p-2 rounded-xl border border-border/60 text-xs space-y-1">
                    <div className="flex justify-between text-[11px] text-muted-foreground">
                      <span>Start Shift OTP:</span>
                      <span className="font-mono font-bold text-foreground">Verified</span>
                    </div>
                    <div className="flex justify-between text-[11px] text-muted-foreground">
                      <span>Worksite Photo:</span>
                      <span className="text-emerald-500 font-semibold flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" /> Geo-Tagged
                      </span>
                    </div>
                  </div>

                  <p className="text-[10px] text-muted-foreground leading-tight">
                    Both parties receive matching digital shift confirmation for transparent records.
                  </p>
                </div>
              </div>
            )}

            <div className="mt-4 pt-3 border-t border-border/60">
              <Button
                onClick={() => handlePlayStoreClick("mockup_bottom_cta")}
                className="w-full h-11 rounded-xl text-xs font-bold bg-primary text-primary-foreground shadow-md cursor-pointer"
              >
                Install App on Google Play
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* 5. CORE FEATURES & PLATFORM CAPABILITIES */}
      <section className="py-14 sm:py-20 bg-background border-b border-border/40">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-2xl sm:text-4xl font-extrabold mb-3">
              {activeRole === "worker"
                ? "Key Benefits for Job Seekers"
                : "Key Benefits for Worksites & Recruiters"}
            </h2>
            <p className="text-sm sm:text-base text-muted-foreground max-w-xl mx-auto leading-relaxed">
              Designed for transparency, efficiency, and zero agency friction.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
            {(activeRole === "worker" ? jobSeekerFeatures : recruiterFeatures).map((feature, idx) => {
              const Icon = feature.icon
              return (
                <div
                  key={idx}
                  className="bg-card border border-border/80 rounded-2xl p-5 shadow-xs hover:shadow-md transition-all flex flex-col justify-between hover:border-primary/40 group"
                >
                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <div className={`p-3 rounded-xl ${feature.color} transition-transform group-hover:scale-105`}>
                        <Icon className="w-5 h-5" />
                      </div>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-primary/10 text-primary">
                        {feature.badge}
                      </span>
                    </div>
                    <h3 className="font-extrabold text-base text-foreground mb-2">
                      {feature.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                      {feature.desc}
                    </p>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </section>

      {/* 6. HOW IT WORKS (3 SIMPLE STEPS) */}
      <section className="py-14 sm:py-20 bg-muted/20 border-b border-border/40">
        <div className="max-w-4xl mx-auto px-4 text-center">
          <h2 className="text-2xl sm:text-4xl font-extrabold mb-3">
            Getting Started is Simple (Takes 1 Minute)
          </h2>
          <p className="text-sm sm:text-base text-muted-foreground mb-12 max-w-lg mx-auto">
            Get up and running immediately with no complex onboarding barriers.
          </p>

          <div className="grid sm:grid-cols-3 gap-6 relative">
            <div className="bg-card p-6 rounded-2xl border border-border/80 text-center flex flex-col items-center shadow-xs">
              <div className="w-12 h-12 rounded-2xl bg-primary text-primary-foreground font-black flex items-center justify-center mb-4 text-lg shadow-md shadow-primary/20">
                1
              </div>
              <h3 className="font-extrabold text-base mb-2">Install the App</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Download the lightweight (~14 MB) application safely from the official Google Play Store.
              </p>
            </div>

            <div className="bg-card p-6 rounded-2xl border border-border/80 text-center flex flex-col items-center shadow-xs">
              <div className="w-12 h-12 rounded-2xl bg-primary text-primary-foreground font-black flex items-center justify-center mb-4 text-lg shadow-md shadow-primary/20">
                2
              </div>
              <h3 className="font-extrabold text-base mb-2">Verify Mobile OTP</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Enter your 10-digit mobile number and confirm the 6-digit SMS verification code in seconds.
              </p>
            </div>

            <div className="bg-card p-6 rounded-2xl border border-border/80 text-center flex flex-col items-center shadow-xs">
              <div className="w-12 h-12 rounded-2xl bg-primary text-primary-foreground font-black flex items-center justify-center mb-4 text-lg shadow-md shadow-primary/20">
                3
              </div>
              <h3 className="font-extrabold text-base mb-2">Connect Directly</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Job seekers apply or call recruiters; employers post jobs and review verified nearby candidates.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 7. REAL TESTIMONIALS (FROM DATABASE ONLY IF PRESENT) */}
      {testimonials.length > 0 && (
        <section className="py-14 sm:py-20 bg-background border-b border-border/40">
          <div className="max-w-5xl mx-auto px-4 sm:px-6">
            <div className="text-center mb-12">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/10 text-amber-600 text-xs font-bold mb-2">
                <Star className="w-3.5 h-3.5 fill-amber-500" />
                User Feedback
              </div>
              <h2 className="text-2xl sm:text-4xl font-extrabold mb-3">
                Verified Community Reviews
              </h2>
            </div>

            <div className="grid md:grid-cols-3 gap-6">
              {testimonials.slice(0, 3).map((test) => (
                <div
                  key={test._id}
                  className="bg-card border border-border/80 p-6 rounded-2xl shadow-xs flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center gap-1 text-amber-500 mb-3">
                      {Array.from({ length: test.rating || 5 }).map((_, i) => (
                        <Star key={i} className="w-4 h-4 fill-amber-500" />
                      ))}
                    </div>
                    <p className="text-xs sm:text-sm text-foreground/90 italic leading-relaxed mb-6">
                      "{test.quote}"
                    </p>
                  </div>
                  <div className="border-t border-border/60 pt-4">
                    <div className="font-extrabold text-sm text-foreground flex items-center gap-1">
                      <span>{test.author}</span>
                      <BadgeCheck className="w-3.5 h-3.5 text-emerald-500" />
                    </div>
                    <div className="text-xs text-muted-foreground">{test.role} {test.city ? `• ${test.city}` : ""}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 8. FAQ ACCORDION */}
      <section className="py-14 sm:py-20 bg-muted/20 border-b border-border/40">
        <div className="max-w-3xl mx-auto px-4">
          <div className="text-center mb-10">
            <h2 className="text-2xl sm:text-4xl font-extrabold mb-2">
              Frequently Asked Questions
            </h2>
            <p className="text-sm text-muted-foreground">
              Clear, direct answers to common questions about the platform.
            </p>
          </div>

          <div className="space-y-3.5">
            {faqs.map((faq, index) => (
              <div
                key={index}
                className="bg-card border border-border/80 rounded-2xl overflow-hidden transition-colors"
              >
                <button
                  type="button"
                  onClick={() => setOpenFaq(openFaq === index ? null : index)}
                  className="w-full p-4 sm:p-5 text-left flex items-center justify-between gap-4 font-bold text-sm sm:text-base cursor-pointer"
                >
                  <span>{faq.q}</span>
                  {openFaq === index ? (
                    <ChevronUp className="w-4 h-4 text-primary shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />
                  )}
                </button>
                {openFaq === index && (
                  <div className="px-4 pb-4 sm:px-5 sm:pb-5 text-xs sm:text-sm text-muted-foreground leading-relaxed border-t border-border/40 pt-3.5">
                    {faq.a}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 9. BOTTOM CONVERSION BANNER */}
      <section className="py-14 sm:py-20 bg-gradient-to-r from-primary via-primary to-indigo-700 text-primary-foreground text-center relative overflow-hidden">
        <div className="max-w-3xl mx-auto px-4 relative z-10">
          <div className="w-14 h-14 rounded-2xl bg-white/10 backdrop-blur-md border border-white/20 flex items-center justify-center mx-auto mb-5 shadow-lg">
            <Smartphone className="w-7 h-7 text-white" />
          </div>
          <h2 className="text-2xl sm:text-4xl font-black mb-3">
            Install Shramik Job : Find & Hire
          </h2>
          <p className="text-primary-foreground/90 text-sm sm:text-base mb-8 max-w-xl mx-auto leading-relaxed">
            Rated 5.0★ on Google Play Store. Connect directly with verified employers and skilled workers across India.
          </p>
          <div className="flex justify-center max-w-md mx-auto">
            <Button
              onClick={() => handlePlayStoreClick("bottom_banner_cta")}
              size="lg"
              className="w-full sm:w-auto px-10 bg-white text-primary hover:bg-white/95 font-extrabold rounded-2xl h-15 shadow-2xl text-base flex items-center justify-center gap-3 cursor-pointer"
            >
              <svg className="w-6 h-6 fill-current shrink-0" viewBox="0 0 24 24">
                <path d="M3.609 1.814L13.793 12 3.61 22.186c-.347-.357-.552-.897-.552-1.579V3.393c0-.682.205-1.222.551-1.579zm11.235 11.235l2.428 2.428-11.75 6.708 9.322-9.136zm0-2.098L5.522 1.815l11.75 6.708-2.428 2.428zm1.061 1.049l3.522 2.012c.983.562.983 1.48 0 2.042l-3.522 2.012-2.128-2.128 2.128-1.938z" />
              </svg>
              <span>Install on Google Play Store</span>
            </Button>
          </div>
        </div>
      </section>

      {/* 10. MOBILE FLOATING INSTALL BAR */}
      <AnimatePresence>
        {showStickyBar && (
          <motion.div
            initial={{ y: 80, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 80, opacity: 0 }}
            className="fixed bottom-0 left-0 right-0 z-50 p-3 bg-card/95 backdrop-blur-md border-t border-border shadow-2xl flex items-center justify-between gap-3 sm:hidden"
          >
            <div className="flex items-center gap-2.5 overflow-hidden">
              <div className="relative w-10 h-10 rounded-xl overflow-hidden shrink-0 border border-primary/20 bg-white p-0.5">
                <Image
                  src="/playstore-icon.png"
                  alt="App Icon"
                  width={40}
                  height={40}
                  className="object-contain"
                />
              </div>
              <div className="truncate">
                <div className="font-extrabold text-xs text-foreground truncate">Shramik Job : Find & Hire</div>
                <div className="text-[10px] text-muted-foreground flex items-center gap-1 font-semibold">
                  <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                  <span>5.0★ (49 reviews)</span>
                  <span>• Free</span>
                </div>
              </div>
            </div>

            <Button
              onClick={() => handlePlayStoreClick("floating_mobile_bar")}
              size="sm"
              className="h-10 px-4 rounded-xl bg-primary hover:bg-primary/95 text-primary-foreground font-extrabold text-xs shrink-0 shadow-md cursor-pointer flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Install</span>
            </Button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
