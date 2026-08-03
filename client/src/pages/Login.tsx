import { useState } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { Store, Eye, EyeOff, UserPlus, LogIn } from 'lucide-react'
import toast from 'react-hot-toast'

type Mode = 'login' | 'register'

export default function LoginPage() {
  const [mode, setMode] = useState<Mode>('login')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [storeName, setStoreName] = useState('')
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const { login, register } = useAuth()

  const isProd = import.meta.env.PROD

  const reset = () => {
    setUsername('')
    setPassword('')
    setStoreName('')
    setFullName('')
    setEmail('')
  }

  const switchMode = (m: Mode) => {
    reset()
    setMode(m)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    try {
      if (mode === 'register') {
        if (!storeName.trim() || !fullName.trim() || !username.trim() || password.length < 8) {
          toast.error('Please fill in all fields. Password must be at least 8 characters.')
          return
        }
        await register({ storeName, fullName, username, password, email: email || undefined })
        toast.success('Store created. Welcome to your POS!')
      } else {
        if (!username || !password) {
          toast.error('Please enter username and password')
          return
        }
        await login(username, password)
        toast.success('Welcome back!')
      }
    } catch (err: any) {
      toast.error(err.message || 'Something went wrong')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary-50 via-white to-primary-50 dark:from-gray-950 dark:via-gray-900 dark:to-gray-950 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="mx-auto mb-4 flex h-20 w-52 items-center justify-center overflow-hidden rounded-2xl bg-[#A9A9A9] p-2 shadow-lg shadow-primary-200 dark:bg-[#A9A9A9] dark:shadow-primary-900/30">
            <img src="/logo.png" alt="Hikkaduwa Optical logo" className="h-30 w-40 object-contain" />
          </div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Hikkaduwa Optical</h1>
          <p className="text-sm text-gray-500 mt-1">Point of Sale System</p>
        </div>

        <div className="bg-white dark:bg-[#0a0a0a] rounded-2xl shadow-xl shadow-gray-200/50 dark:shadow-gray-950/50 p-8">
          <div className="flex rounded-lg bg-gray-100 dark:bg-[#111111] p-1 mb-6">
            <button
              type="button"
              onClick={() => switchMode('login')}
              className={`flex-1 py-2 text-sm font-medium rounded-md transition-colors ${mode === 'login' ? 'bg-white dark:bg-[#1a1a1a] text-primary-700 shadow-sm' : 'text-gray-500'}`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => switchMode('register')}
              className={`flex-1 py-2 text-sm font-medium rounded-md transition-colors ${mode === 'register' ? 'bg-white dark:bg-[#1a1a1a] text-primary-700 shadow-sm' : 'text-gray-500'}`}
            >
              Create Store
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">Store Name</label>
                  <input type="text" value={storeName} onChange={(e) => setStoreName(e.target.value)} className="input-field" placeholder="e.g. Ocean View Opticals" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">Your Full Name</label>
                  <input type="text" value={fullName} onChange={(e) => setFullName(e.target.value)} className="input-field" placeholder="e.g. Nimal Silva" />
                </div>
              </>
            )}

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">Username</label>
              <input type="text" value={username} onChange={(e) => setUsername(e.target.value)} className="input-field" placeholder="Enter username" autoFocus={mode === 'login'} />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">Password</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="input-field pr-10"
                  placeholder={mode === 'register' ? 'At least 8 characters' : 'Enter password'}
                />
                <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {mode === 'register' && (
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">Email (optional)</label>
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="input-field" placeholder="owner@example.com" />
              </div>
            )}

            <button type="submit" disabled={loading} className="btn-primary w-full py-3">
              {loading ? (
                <span className="flex items-center gap-2 justify-center">
                  <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" /><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" /></svg>
                  {mode === 'register' ? 'Creating store...' : 'Signing in...'}
                </span>
              ) : mode === 'register' ? (
                <span className="flex items-center gap-2 justify-center"><UserPlus className="w-4 h-4" /> Create Store</span>
              ) : (
                <span className="flex items-center gap-2 justify-center"><LogIn className="w-4 h-4" /> Sign In</span>
              )}
            </button>
          </form>

          {!isProd && (
            <div className="mt-6 p-4 bg-gray-50 dark:bg-[#111111] rounded-lg">
              <p className="text-xs font-medium text-gray-500 uppercase mb-2"> </p>
              <div className="space-y-1 text-xs text-gray-600 dark:text-gray-400">
                <p><span className="font-medium"></span> </p>
                <p><span className="font-medium"></span> </p>
              </div>
            </div>
          )}
        </div>

        <p className="text-center text-xs text-gray-400 mt-6">
          &copy; {new Date().getFullYear()} Ceylonforce Holdings PVT LTD. All rights reserved.
        </p>
      </div>
    </div>
  )
}
