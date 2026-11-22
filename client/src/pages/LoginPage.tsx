import { ArrowRight, CheckCircle2, KeyRound, Mail, Sparkles, User } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { requestAuthToken, verifyAuthToken } from '../services/api'
import { isFirebaseEnabled } from '../services/firebase'
import { sendFirebaseEmailLink } from '../services/firebaseAuth'
import { connectSocket } from '../services/socket'
import { useAppStore } from '../store/useAppStore'
import { formatRoomCode } from '../utils/assets'

export function LoginPage() {
  const navigate = useNavigate()
  const pendingJoinCode = useAppStore((s) => s.pendingJoinCode)
  const setAuth = useAppStore((s) => s.setAuth)
  const addToast = useAppStore((s) => s.addToast)
  const useFirebase = isFirebaseEnabled()

  const [step, setStep] = useState<'email' | 'token' | 'email-sent'>('email')
  const [email, setEmail] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [token, setToken] = useState('')
  const [demoToken, setDemoToken] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleRequestToken = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setLoading(true)
    try {
      if (useFirebase) {
        await sendFirebaseEmailLink(email, displayName || undefined)
        setStep('email-sent')
        addToast('Sign-in link sent! Check your inbox.', 'success')
      } else {
        const res = await requestAuthToken(email, displayName || undefined)
        setEmail(res.email)
        setDemoToken(res.demoToken)
        setStep('token')
        addToast(`Auth token: ${res.demoToken}`, 'info')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to continue.')
    } finally {
      setLoading(false)
    }
  }

  const handleVerifyToken = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setLoading(true)
    try {
      const session = await verifyAuthToken(email, token)
      setAuth(session)
      connectSocket(session.token)
      addToast(`Welcome, ${session.user.displayName}!`, 'success')

      if (pendingJoinCode) {
        navigate(`/join/${pendingJoinCode}`, { replace: true })
      } else {
        navigate('/', { replace: true })
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid verification code.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="grid min-h-[100dvh] flex-1 lg:grid-cols-2">
      {/* Left Brand Showcase (Desktop split panel / Mobile top hero) */}
      <div
        className="relative flex flex-col items-center justify-center bg-cover bg-center px-6 py-12 text-center lg:min-h-[100dvh] lg:px-12"
        style={{ backgroundImage: `url('./assets/backgrounds/Login.png')` }}
      >
        <div className="absolute inset-0 bg-gradient-to-b from-black/30 via-black/20 to-black/65" />

        <div className="relative z-10 flex max-w-md flex-col items-center">
          <img
            src="./assets/Icon_White.png"
            alt="WeChews logo"
            className="h-20 w-20 object-contain drop-shadow-lg lg:h-28 lg:w-28"
          />
          <h1 className="mt-4 text-4xl font-black tracking-tight text-white drop-shadow lg:text-5xl">
            WeChews
          </h1>
          <p className="mt-2 text-sm font-medium text-white/90 lg:text-base">
            Swipe together. Agree on where to eat in minutes.
          </p>

          {pendingJoinCode && (
            <div className="mt-5 rounded-full bg-white/95 px-4 py-1.5 text-xs font-bold text-[#F15763] shadow">
              Sign in to join Room {formatRoomCode(pendingJoinCode)}
            </div>
          )}
        </div>
      </div>

      {/* Right Form Panel */}
      <div className="flex flex-1 items-center justify-center bg-[#FFF7F5] px-5 py-8 sm:px-8 lg:px-16">
        <div className="w-full max-w-md rounded-3xl bg-white p-7 shadow-xl shadow-[#F15763]/10 ring-1 ring-black/5 sm:p-8">
          {step === 'email' ? (
            <form onSubmit={handleRequestToken} className="space-y-5">
              <div>
                <h2 className="text-2xl font-bold text-neutral-900">Sign in</h2>
              </div>

              <label className="block">
                <span className="mb-1.5 block text-xs font-semibold text-neutral-600">Email</span>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                  <input
                    type="email"
                    required
                    autoFocus
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-2xl border border-neutral-200 bg-neutral-50 py-3 pl-10 pr-4 text-sm text-neutral-900 outline-none focus:border-[#F15763] focus:bg-white"
                  />
                </div>
              </label>

              <label className="block">
                <span className="mb-1.5 block text-xs font-semibold text-neutral-600">
                  Display Name <span className="font-normal text-neutral-400">(optional)</span>
                </span>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                  <input
                    type="text"
                    maxLength={24}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="How friends see you in rooms"
                    className="w-full rounded-2xl border border-neutral-200 bg-neutral-50 py-3 pl-10 pr-4 text-sm text-neutral-900 outline-none focus:border-[#F15763] focus:bg-white"
                  />
                </div>
              </label>

              {error && <p className="text-xs font-medium text-red-600">{error}</p>}

              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#F15763] py-3.5 text-sm font-bold text-white shadow-md shadow-[#F15763]/30 transition hover:bg-[#D93E4A] disabled:opacity-60"
              >
                {loading ? 'Continuing...' : 'Continue'}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          ) : step === 'email-sent' ? (
            <div className="space-y-4 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <h2 className="text-2xl font-bold text-neutral-900">Check your inbox</h2>
              <p className="text-sm text-neutral-500">
                We sent a sign-in link to{' '}
                <span className="font-semibold text-neutral-800">{email}</span>. Click the link to
                finish signing in.
              </p>
              <button
                type="button"
                onClick={() => setStep('email')}
                className="w-full rounded-2xl border border-neutral-200 py-3 text-xs font-bold text-neutral-600 hover:bg-neutral-50"
              >
                Use a different email
              </button>
            </div>
          ) : (
            <form onSubmit={handleVerifyToken} className="space-y-5">
              <div>
                <h2 className="text-2xl font-bold text-neutral-900">Enter verification code</h2>
                <p className="mt-1 text-xs text-neutral-500">
                  Code sent to <span className="font-semibold text-neutral-700">{email}</span>
                </p>
              </div>

              {demoToken && (
                <div className="flex items-center justify-between rounded-2xl border border-[#F15763]/25 bg-[#FFF7F5] px-3.5 py-2.5">
                  <div className="flex items-center gap-2 text-xs text-neutral-700">
                    <Sparkles className="h-4 w-4 text-[#F15763]" />
                    <span>
                      Demo code:{' '}
                      <strong className="tracking-wider text-neutral-900">{demoToken}</strong>
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setToken(demoToken)}
                    className="rounded-lg bg-[#F15763]/10 px-2.5 py-1 text-xs font-bold text-[#F15763] hover:bg-[#F15763]/20"
                  >
                    Fill
                  </button>
                </div>
              )}

              <label className="block">
                <span className="mb-1.5 block text-xs font-semibold text-neutral-600">
                  6-Digit Code
                </span>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    autoFocus
                    value={token}
                    onChange={(e) => setToken(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="123456"
                    className="w-full rounded-2xl border border-neutral-200 bg-neutral-50 py-3 pl-10 pr-4 text-center text-lg font-bold tracking-[0.35em] text-neutral-900 outline-none focus:border-[#F15763] focus:bg-white"
                  />
                </div>
              </label>

              {error && <p className="text-xs font-medium text-red-600">{error}</p>}

              <button
                type="submit"
                disabled={loading || token.length !== 6}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#F15763] py-3.5 text-sm font-bold text-white shadow-md shadow-[#F15763]/30 transition hover:bg-[#D93E4A] disabled:opacity-60"
              >
                {loading ? 'Verifying...' : 'Continue'}
                <ArrowRight className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setStep('email')
                  setToken('')
                  setError(null)
                }}
                className="w-full text-center text-xs font-semibold text-neutral-500 hover:text-neutral-800"
              >
                Use a different email
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}
