import { createContext, useContext, useState, useEffect, ReactNode, useCallback } from 'react'
import { api } from '@/lib/api'
import type { User, Store } from '@/types'

interface AuthContextType {
  user: User | null
  store: Store | null
  token: string | null
  loading: boolean
  login: (username: string, password: string) => Promise<void>
  register: (data: { storeName: string; fullName: string; username: string; password: string; email?: string }) => Promise<void>
  logout: () => void
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [store, setStore] = useState<Store | null>(null)
  const [token, setToken] = useState<string | null>(localStorage.getItem('token'))
  const [loading, setLoading] = useState(true)

  const logout = useCallback(() => {
    localStorage.removeItem('token')
    setToken(null)
    setUser(null)
    setStore(null)
  }, [])

  useEffect(() => {
    if (!token) {
      setLoading(false)
      return
    }

    let cancelled = false
    api.auth
      .me()
      .then((res) => {
        if (cancelled) return
        setUser(res.user)
        setStore(res.store)
      })
      .catch(() => {
        if (cancelled) return
        logout()
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [token, logout])

  useEffect(() => {
    const onUnauthorized = () => logout()
    window.addEventListener('auth:unauthorized', onUnauthorized)
    return () => window.removeEventListener('auth:unauthorized', onUnauthorized)
  }, [logout])

  const applyAuth = (res: { token: string; user: User; store: Store }) => {
    localStorage.setItem('token', res.token)
    setToken(res.token)
    setUser(res.user)
    setStore(res.store)
  }

  const login = async (username: string, password: string) => {
    const res = await api.auth.login({ username, password })
    applyAuth(res)
  }

  const register = async (data: { storeName: string; fullName: string; username: string; password: string; email?: string }) => {
    const res = await api.auth.register(data)
    applyAuth(res)
  }

  return (
    <AuthContext.Provider value={{ user, store, token, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used within AuthProvider')
  return context
}
