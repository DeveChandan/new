"use client"

import { useEffect, useState, useRef, Suspense } from "react"
import { useSearchParams } from "next/navigation"
import { useRouter } from "@/navigation"
import { Link } from "@/navigation"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle, CardFooter } from "@/components/ui/card"
import { CheckCircle2, XCircle, Loader2, LayoutDashboard, RefreshCcw, ArrowRight } from "lucide-react"
import { useTranslations } from "next-intl"
import { useSubscription } from "@/contexts/SubscriptionContext"
import { apiClient } from "@/lib/api"
import { getSafeRedirectPath } from "@/lib/utils"

function PaymentStatusContent() {
    const t = useTranslations("Subscriptions")
    const tCommon = useTranslations("Common")
    const searchParams = useSearchParams()
    const router = useRouter()
    const { refreshSubscription } = useSubscription()

    const paramStatus = searchParams.get("status")
    const orderId = searchParams.get("orderId") || ""
    const txnIdParam = searchParams.get("txnId") || ""
    const planKey = searchParams.get("plan") || ""
    const returnUrl = searchParams.get("returnUrl") || ""

    const [status, setStatus] = useState<'pending' | 'success' | 'failed'>(
        paramStatus === 'success' ? 'success' : paramStatus === 'failed' || paramStatus === 'failure' ? 'failed' : 'pending'
    )
    const [txnId, setTxnId] = useState(txnIdParam)
    const [verifying, setVerifying] = useState(false)
    const [countdown, setCountdown] = useState(5)
    const refreshedRef = useRef(false)

    // 1. Proactive Backend Verification (Idempotent check to confirm gateway fulfillment)
    useEffect(() => {
        let isMounted = true
        let pollCount = 0

        const verifyWithBackend = async () => {
            if (!orderId) {
                if (paramStatus === 'success') setStatus('success')
                else if (paramStatus) setStatus('failed')
                return
            }

            try {
                setVerifying(true)
                const res = await apiClient.getPaymentStatus(orderId)

                if (!isMounted) return

                if (res.success && res.status === 'success') {
                    setStatus('success')
                    if (res.txnId) setTxnId(res.txnId)
                    if (!refreshedRef.current) {
                        refreshedRef.current = true
                        refreshSubscription().catch(console.error)
                    }
                } else if (res.status === 'failure' || res.status === 'failed') {
                    setStatus('failed')
                } else if (res.status === 'pending' && pollCount < 3) {
                    // Short polling fallback for delayed gateway webhooks
                    pollCount++
                    setTimeout(verifyWithBackend, 2000)
                    return
                } else if (paramStatus === 'success') {
                    setStatus('success')
                } else {
                    setStatus('failed')
                }
            } catch (err) {
                console.warn('Backend payment verification error:', err)
                if (paramStatus === 'success') {
                    setStatus('success')
                } else {
                    setStatus('failed')
                }
            } finally {
                if (isMounted) setVerifying(false)
            }
        }

        verifyWithBackend()

        return () => {
            isMounted = false
        }
    }, [orderId, paramStatus, refreshSubscription])

    // 2. Countdown redirect on confirmed success
    useEffect(() => {
        if (status === "success") {
            if (!refreshedRef.current) {
                refreshedRef.current = true
                refreshSubscription().catch(console.error)
            }

            const targetUrl = getSafeRedirectPath(returnUrl, "/dashboard/employer")
            const timer = setInterval(() => {
                setCountdown((prev) => {
                    if (prev <= 1) {
                        clearInterval(timer)
                        router.push(targetUrl)
                        return 0
                    }
                    return prev - 1
                })
            }, 1000)
            return () => clearInterval(timer)
        }
    }, [status, router, returnUrl, refreshSubscription])

    const isSuccess = status === "success"
    const isPending = status === "pending" || verifying
    const destinationUrl = getSafeRedirectPath(returnUrl, "/dashboard/employer")
    const retryUrl = planKey ? `/checkout?plan=${encodeURIComponent(planKey)}` : "/subscriptions"

    return (
        <div className="min-h-screen bg-gradient-to-br from-background to-accent/10 flex items-center justify-center p-4">
            <Card className="max-w-md w-full border-none shadow-2xl bg-card/80 backdrop-blur-lg">
                <CardHeader className="text-center pb-2">
                    <div className="flex justify-center mb-4">
                        {isPending ? (
                            <div className="bg-primary/10 p-3 rounded-full">
                                <Loader2 className="w-16 h-16 text-primary animate-spin" />
                            </div>
                        ) : isSuccess ? (
                            <div className="bg-green-100 p-3 rounded-full dark:bg-green-950/40">
                                <CheckCircle2 className="w-16 h-16 text-green-600 dark:text-green-400" />
                            </div>
                        ) : (
                            <div className="bg-red-100 p-3 rounded-full dark:bg-red-950/40">
                                <XCircle className="w-16 h-16 text-red-600 dark:text-red-400" />
                            </div>
                        )}
                    </div>
                    <CardTitle className={`text-2xl font-bold ${isPending ? "text-primary" : isSuccess ? "text-green-700 dark:text-green-400" : "text-red-700 dark:text-red-400"}`}>
                        {isPending
                            ? "Verifying Payment..."
                            : isSuccess
                            ? t("status.successTitle")
                            : t("status.failedTitle")}
                    </CardTitle>
                </CardHeader>

                <CardContent className="text-center space-y-4">
                    <p className="text-muted-foreground text-sm">
                        {isPending
                            ? "We are confirming your transaction with the bank and payment gateway. Please wait..."
                            : isSuccess
                            ? t("status.successMessage")
                            : t("status.failedMessage")}
                    </p>

                    <div className="bg-muted/50 p-4 rounded-lg text-sm space-y-2 border border-border/50">
                        <div className="flex justify-between items-center">
                            <span className="text-muted-foreground">Order ID:</span>
                            <span className="font-mono font-medium text-xs sm:text-sm">{orderId || "N/A"}</span>
                        </div>
                        {txnId && (
                            <div className="flex justify-between items-center">
                                <span className="text-muted-foreground">Transaction ID:</span>
                                <span className="font-mono font-medium text-xs sm:text-sm">{txnId}</span>
                            </div>
                        )}
                        <div className="flex justify-between items-center">
                            <span className="text-muted-foreground">Status:</span>
                            <span className={`font-semibold capitalize text-xs sm:text-sm ${isSuccess ? 'text-green-600' : isPending ? 'text-primary' : 'text-red-600'}`}>
                                {isPending ? 'Verifying' : isSuccess ? 'Paid & Activated' : 'Payment Incomplete'}
                            </span>
                        </div>
                    </div>

                    {isSuccess && (
                        <p className="text-xs text-muted-foreground animate-pulse">
                            Redirecting to your dashboard in {countdown} seconds...
                        </p>
                    )}
                </CardContent>

                <CardFooter className="flex flex-col gap-2 pt-4">
                    {isSuccess ? (
                        <Link href={destinationUrl} className="w-full">
                            <Button className="w-full gap-2 rounded-full h-11 bg-primary font-semibold">
                                <LayoutDashboard className="w-4 h-4" />
                                {returnUrl ? "Return to Job" : "Go to Dashboard"}
                                <ArrowRight className="w-4 h-4 ml-1" />
                            </Button>
                        </Link>
                    ) : (
                        <Link href={retryUrl} className="w-full">
                            <Button className="w-full gap-2 rounded-full h-11 font-semibold" variant="default">
                                <RefreshCcw className="w-4 h-4" />
                                {planKey ? "Retry Payment" : "Choose a Plan"}
                            </Button>
                        </Link>
                    )}

                    <Link href="/subscriptions" className="w-full">
                        <Button variant="ghost" className="w-full rounded-full text-muted-foreground text-xs">
                            View All Subscription Plans
                        </Button>
                    </Link>
                </CardFooter>
            </Card>
        </div>
    )
}

export default function PaymentStatusPage() {
    return (
        <Suspense fallback={
            <div className="min-h-screen bg-background flex items-center justify-center">
                <Loader2 className="w-8 h-8 animate-spin text-primary" />
            </div>
        }>
            <PaymentStatusContent />
        </Suspense>
    )
}
