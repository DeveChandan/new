export interface AuthUser {
  _id: string
  name: string
  email: string
  role: "worker" | "employer" | "admin"
  token: string
  mobile?: string
  companyName?: string
  businessType?: string
  companyDetails?: any
  availability?: "available" | "unavailable"
  rating?: number
  skills?: string[]
  workerType?: string[]
  profilePicture?: string
}

export function setAuthToken(_token: string) {
  // Authentication tokens are stored in HttpOnly cookies by the backend.
  // Avoid persisting bearer tokens in localStorage where scripts could read them.
  if (typeof window !== "undefined") {
    localStorage.removeItem("auth_token")
  }
}

export function getAuthToken(): string | null {
  return null
}

export function clearAuthToken() {
  if (typeof window !== "undefined") {
    localStorage.removeItem("auth_token")
    localStorage.removeItem("user")
    window.dispatchEvent(new Event("auth-changed"))
  }
}

export function setUser(user: AuthUser) {
  if (typeof window !== "undefined") {
    const { token: _ignoredToken, ...safeUser } = (user || {}) as Partial<AuthUser>
    localStorage.setItem("user", JSON.stringify(safeUser))
    localStorage.removeItem("auth_token")
    window.dispatchEvent(new Event("auth-changed"))
  }
}

export function getUser(): AuthUser | null {
  if (typeof window !== "undefined") {
    try {
      const user = localStorage.getItem("user")
      return user ? JSON.parse(user) : null
    } catch {
      return null
    }
  }
  return null
}

export function isAuthenticated(): boolean {
  return !!getUser()
}

