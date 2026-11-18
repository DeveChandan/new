"use client"

import React, { useState, useEffect } from "react"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { apiClient } from "@/lib/api"
import { Loader2, ArrowRight, ArrowLeft, Eye, EyeOff, ShieldCheck, Mail, Phone, CheckCircle2 } from "lucide-react"
import { toast } from "sonner"

interface ForgotPasswordModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess?: (identifier: string) => void
}

export const ForgotPasswordModal: React.FC<ForgotPasswordModalProps> = ({
  isOpen,
  onClose,
  onSuccess
}) => {
  const [step, setStep] = useState<1 | 2>(1)
  const [identifier, setIdentifier] = useState("")
  const [channel, setChannel] = useState<"sms" | "email">("sms")
  const [otp, setOtp] = useState("")
  const [newPassword, setNewPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)
  const [destination, setDestination] = useState("")
  const [hasEmail, setHasEmail] = useState(false)
  const [hasMobile, setHasMobile] = useState(true)
  const [countdown, setCountdown] = useState(0)

  // Countdown timer for OTP resend
  useEffect(() => {
    let timer: NodeJS.Timeout
    if (countdown > 0) {
      timer = setTimeout(() => setCountdown(countdown - 1), 1000)
    }
    return () => clearTimeout(timer)
  }, [countdown])

  const resetForm = () => {
    setStep(1)
    setIdentifier("")
    setChannel("sms")
    setOtp("")
    setNewPassword("")
    setConfirmPassword("")
    setError(null)
    setSuccess(false)
    setDestination("")
    setHasEmail(false)
    setHasMobile(true)
    setCountdown(0)
  }

  const handleClose = () => {
    resetForm()
    onClose()
  }

  const formatCountdown = (seconds: number) => {
    const m = Math.floor(seconds / 60)
    const s = seconds % 60
    return `${m}:${s.toString().padStart(2, '0')}`
  }

  const handleSendOtp = async (selectedChannel?: "sms" | "email") => {
    setError(null)
    const chan = selectedChannel || channel
    if (!identifier.trim()) {
      setError("Please enter your registered mobile number or email address.")
      return
    }

    setLoading(true)
    try {
      const res = await apiClient.requestForgotPasswordOtp(identifier.trim(), chan)
      setDestination(res.destination || identifier)
      setHasEmail(!!res.hasEmail)
      setHasMobile(res.hasMobile !== false)
      setChannel(res.channel || chan)
      setStep(2)
      setCountdown(300) // 5 minutes
      toast.success(res.message || "OTP code sent successfully!")
    } catch (err: any) {
      console.error("Forgot password OTP request failed:", err)
      setError(err.message || "Unable to send OTP. Please check your details and try again.")
    } finally {
      setLoading(false)
    }
  }

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    if (!otp || otp.length !== 6) {
      setError("Please enter the 6-digit OTP code sent to you.")
      return
    }

    if (!newPassword) {
      setError("Please enter a new password.")
      return
    }

    if (newPassword.length < 6) {
      setError("Password must be at least 6 characters long.")
      return
    }

    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.")
      return
    }

    setLoading(true)
    try {
      const res = await apiClient.resetPasswordWithOtp({
        identifier: identifier.trim(),
        otp: otp.trim(),
        newPassword
      })

      setSuccess(true)
      toast.success(res.message || "Password reset successfully! You can now log in.")

      setTimeout(() => {
        if (onSuccess) {
          onSuccess(identifier)
        }
        handleClose()
      }, 1500)
    } catch (err: any) {
      console.error("Password reset error:", err)
      setError(err.message || "Failed to reset password. Please verify your OTP.")
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-[440px] rounded-2xl bg-card border-border shadow-2xl">
        <DialogHeader className="text-left space-y-1">
          <div className="flex items-center gap-2 mb-1">
            <div className="p-2 rounded-xl bg-primary/10 text-primary">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <DialogTitle className="text-xl font-bold">Reset Password</DialogTitle>
          </div>
          <DialogDescription className="text-sm text-muted-foreground">
            {step === 1
              ? "Enter your registered mobile number or email to receive a secure verification code."
              : `Enter the 6-digit OTP code sent to ${destination || "your device"} to set your new password.`}
          </DialogDescription>
        </DialogHeader>

        {error && (
          <Alert variant="destructive" className="py-2.5 px-3 rounded-xl text-sm">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {success ? (
          <div className="py-6 text-center space-y-3">
            <div className="w-12 h-12 rounded-full bg-green-500/10 text-green-600 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <h3 className="font-semibold text-lg text-foreground">Password Reset Successful!</h3>
            <p className="text-sm text-muted-foreground">Redirecting you to login with your new credentials...</p>
          </div>
        ) : step === 1 ? (
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="forgot-identifier" className="text-sm font-medium">
                Registered Mobile or Email
              </Label>
              <Input
                id="forgot-identifier"
                placeholder="e.g. 9876543210 or user@example.com"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                className="rounded-xl h-11 bg-input/40"
                disabled={loading}
                autoFocus
              />
            </div>

            {/* Delivery Channel Selector */}
            <div className="space-y-2">
              <Label className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">
                Receive OTP Code Via
              </Label>
              <div className="grid grid-cols-2 gap-2 bg-muted/40 p-1 rounded-xl border border-border/50">
                <button
                  type="button"
                  onClick={() => setChannel("sms")}
                  className={`flex items-center justify-center gap-2 py-2 text-xs font-medium rounded-lg transition-all ${
                    channel === "sms"
                      ? "bg-background text-foreground shadow-sm font-semibold"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Phone className="w-3.5 h-3.5" />
                  SMS OTP
                </button>
                <button
                  type="button"
                  onClick={() => setChannel("email")}
                  className={`flex items-center justify-center gap-2 py-2 text-xs font-medium rounded-lg transition-all ${
                    channel === "email"
                      ? "bg-background text-foreground shadow-sm font-semibold"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Mail className="w-3.5 h-3.5" />
                  Email OTP
                </button>
              </div>
            </div>

            <Button
              onClick={() => handleSendOtp()}
              disabled={loading || !identifier.trim()}
              className="w-full rounded-xl h-11 bg-primary text-primary-foreground font-medium mt-2"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Sending verification code...
                </>
              ) : (
                <>
                  Send OTP Code
                  <ArrowRight className="w-4 h-4 ml-2" />
                </>
              )}
            </Button>
          </div>
        ) : (
          <form onSubmit={handleResetPassword} className="space-y-3.5 py-1">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="forgot-otp" className="text-xs font-medium">
                  6-Digit OTP Code
                </Label>
                <span className="text-[11px] text-muted-foreground font-mono">
                  Sent to {destination}
                </span>
              </div>
              <Input
                id="forgot-otp"
                placeholder="• • • • • •"
                maxLength={6}
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                className="text-center text-xl font-mono tracking-widest rounded-xl h-11 bg-input/40"
                disabled={loading}
                autoFocus
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="forgot-new-password" text-xs font-medium>
                New Password
              </Label>
              <div className="relative">
                <Input
                  id="forgot-new-password"
                  type={showPassword ? "text" : "password"}
                  placeholder="At least 6 characters"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="rounded-xl h-11 bg-input/40 pr-10"
                  disabled={loading}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="forgot-confirm-password" text-xs font-medium>
                Confirm New Password
              </Label>
              <div className="relative">
                <Input
                  id="forgot-confirm-password"
                  type={showConfirmPassword ? "text" : "password"}
                  placeholder="Confirm your password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="rounded-xl h-11 bg-input/40 pr-10"
                  disabled={loading}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Fallback channel toggle / resend */}
            <div className="pt-1 flex flex-col gap-1 text-center">
              <div className="text-xs text-muted-foreground">
                {countdown > 0 ? (
                  <span>Resend code in {formatCountdown(countdown)}</span>
                ) : (
                  <div className="flex items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleSendOtp(channel)}
                      disabled={loading}
                      className="text-primary hover:underline font-medium text-xs"
                    >
                      Resend via {channel.toUpperCase()}
                    </button>
                    {hasEmail && channel === "sms" && (
                      <>
                        <span>•</span>
                        <button
                          type="button"
                          onClick={() => handleSendOtp("email")}
                          disabled={loading}
                          className="text-primary hover:underline font-medium text-xs"
                        >
                          Send to Email instead
                        </button>
                      </>
                    )}
                    {hasMobile && channel === "email" && (
                      <>
                        <span>•</span>
                        <button
                          type="button"
                          onClick={() => handleSendOtp("sms")}
                          disabled={loading}
                          className="text-primary hover:underline font-medium text-xs"
                        >
                          Send to SMS instead
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="flex gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setStep(1)}
                className="rounded-xl h-11 px-4"
                disabled={loading}
              >
                <ArrowLeft className="w-4 h-4 mr-1" />
                Back
              </Button>
              <Button
                type="submit"
                disabled={loading || otp.length !== 6 || !newPassword}
                className="flex-1 rounded-xl h-11 bg-primary text-primary-foreground font-medium"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Resetting...
                  </>
                ) : (
                  "Reset Password"
                )}
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}

