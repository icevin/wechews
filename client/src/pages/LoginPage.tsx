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
    <div className="flex min-h-[100dvh] flex-1 flex-col lg:grid lg:grid-cols-2">
      {/* Left Brand Showcase (Desktop split panel / Mobile top hero) */}
      <div
        className="relative flex flex-col items-center justify-center bg-cover bg-center px-6 pb-8 pt-[calc(2.25rem+env(safe-area-inset-top))] text-center lg:min-h-[100dvh] lg:px-12 lg:py-12"
        style={{ backgroundImage: `url('./assets/backgrounds/Login.png')` }}
      >
        <div className="absolute inset-0 bg-gradient-to-b from-black/35 via-black/25 to-black/70" />

        <div className="relative z-10 flex max-w-md flex-col items-center">
          <img
            src="./assets/Icon_White.png"
            alt="WeChews logo"
            className="h-16 w-16 object-contain drop-shadow-lg sm:h-20 sm:w-20 lg:h-28 lg:w-28"
          />
          <h1 className="mt-3 text-3xl font-black tracking-[-0.02em] text-white drop-shadow sm:mt-4 sm:text-4xl lg:text-5xl">
            WeChews
          </h1>
          <p className="mt-1.5 text-sm font-medium text-white/90 lg:mt-2 lg:text-base">
            Swipe together. Agree on where to eat in minutes.
          </p>

          {pendingJoinCode && (
            <div className="mt-4 rounded-full bg-white/95 px-4 py-1.5 text-xs font-bold text-[var(--color-brand-ink)] shadow-sm tabular-nums">
              Sign in to join Room {formatRoomCode(pendingJoinCode)}
            </div>
          )}
        </div>
      </div>

      {/* Right Form Panel */}
      <div className="flex flex-1 items-start justify-center bg-[var(--color-canvas)] px-4 pb-[max(2rem,env(safe-area-inset-bottom))] pt-6 sm:items-center sm:px-8 sm:py-10 lg:px-16">
        <div className="w-full max-w-md rounded-2xl border border-[var(--color-border-warm)] bg-white p-6 shadow-sm sm:p-8">
          {step === 'email' ? (
            <form onSubmit={handleRequestToken} className="space-y-4 sm:space-y-5">
              <div>
                <h2 className="text-2xl font-bold text-[var(--color-ink)]">Sign in</h2>
              </div>

              <label className="block">
                <span className="mb-1.5 block text-xs font-semibold text-[var(--color-ink-secondary)]">
                  Email
                </span>
                <div className="relative">
                  <Mail
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-ink-muted)]"
                    aria-hidden="true"
                  />
                  <input
                    type="email"
                    autoComplete="email"
                    required
                    autoFocus
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="min-h-[48px] w-full rounded-xl border border-[var(--color-border-warm)] bg-[var(--color-canvas)] py-3 pl-10 pr-4 text-base text-[var(--color-ink)] outline-none transition placeholder:text-[var(--color-ink-muted)] focus:border-[var(--color-brand)] focus:bg-white focus:ring-2 focus:ring-[#F15763]/20 sm:text-sm"
                  />
                </div>
              </label>

              <label className="block">
                <span className="mb-1.5 block text-xs font-semibold text-[var(--color-ink-secondary)]">
                  Display Name{' '}
                  <span className="font-normal text-[var(--color-ink-muted)]">(optional)</span>
                </span>
                <div className="relative">
                  <User
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-ink-muted)]"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    autoComplete="name"
                    maxLength={24}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="How friends see you in rooms"
                    className="min-h-[48px] w-full rounded-xl border border-[var(--color-border-warm)] bg-[var(--color-canvas)] py-3 pl-10 pr-4 text-base text-[var(--color-ink)] outline-none transition placeholder:text-[var(--color-ink-muted)] focus:border-[var(--color-brand)] focus:bg-white focus:ring-2 focus:ring-[#F15763]/20 sm:text-sm"
                  />
                </div>
              </label>

              {error && (
                <p role="alert" className="text-xs font-semibold text-red-700">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={loading}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--color-brand)] py-3 text-sm font-bold text-white shadow-sm shadow-[#F15763]/25 transition hover:bg-[var(--color-brand-dark)] active:scale-[0.99] disabled:opacity-60"
              >
                {loading ? 'Continuing...' : 'Continue'}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </form>
          ) : step === 'email-sent' ? (
            <div className="space-y-4 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
              </div>
              <h2 className="text-2xl font-bold text-[var(--color-ink)]">Check your inbox</h2>
              <p className="text-sm leading-relaxed text-[var(--color-ink-secondary)]">
                We sent a sign-in link to{' '}
                <span className="font-semibold text-[var(--color-ink)]">{email}</span>. Click the
                link to finish signing in.
              </p>
              <button
                type="button"
                onClick={() => setStep('email')}
                className="flex min-h-[44px] w-full items-center justify-center rounded-xl border border-[var(--color-border-warm)] text-sm font-bold text-[var(--color-ink)] transition hover:bg-[var(--color-surface-subtle)]"
              >
                Use a different email
              </button>
            </div>
          ) : (
            <form onSubmit={handleVerifyToken} className="space-y-4 sm:space-y-5">
              <div>
                <h2 className="text-2xl font-bold text-[var(--color-ink)]">
                  Enter verification code
                </h2>
                <p className="mt-1 text-xs text-[var(--color-ink-secondary)]">
                  Code sent to <span className="font-semibold text-[var(--color-ink)]">{email}</span>
                </p>
              </div>

              {demoToken && (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-[#F15763]/25 bg-[var(--color-canvas)] px-3.5 py-2.5">
                  <div className="flex items-center gap-2 text-xs text-[var(--color-ink-secondary)]">
                    <Sparkles className="h-4 w-4 shrink-0 text-[var(--color-brand)]" aria-hidden="true" />
                    <span>
                      Demo code:{' '}
                      <strong className="tracking-wider text-[var(--color-ink)]">
                        {demoToken}
                      </strong>
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setToken(demoToken)}
                    className="min-h-[36px] shrink-0 rounded-lg bg-[var(--color-brand-soft)] px-3 text-xs font-bold text-[var(--color-brand-ink)] transition hover:bg-[var(--color-brand-soft-hover)]"
                  >
                    Fill
                  </button>
                </div>
              )}

              <label className="block">
                <span className="mb-1.5 block text-xs font-semibold text-[var(--color-ink-secondary)]">
                  6-Digit Code
                </span>
                <div className="relative">
                  <KeyRound
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-ink-muted)]"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    required
                    autoFocus
                    value={token}
                    onChange={(e) => setToken(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="123456"
                    className="min-h-[48px] w-full rounded-xl border border-[var(--color-border-warm)] bg-[var(--color-canvas)] py-3 pl-10 pr-4 text-center text-xl font-bold tracking-[0.25em] text-[var(--color-ink)] outline-none transition placeholder:text-[var(--color-ink-muted)] focus:border-[var(--color-brand)] focus:bg-white focus:ring-2 focus:ring-[#F15763]/20"
                  />
                </div>
              </label>

              {error && (
                <p role="alert" className="text-xs font-semibold text-red-700">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={loading || token.length !== 6}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--color-brand)] py-3 text-sm font-bold text-white shadow-sm shadow-[#F15763]/25 transition hover:bg-[var(--color-brand-dark)] active:scale-[0.99] disabled:opacity-60"
              >
                {loading ? 'Verifying...' : 'Continue'}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setStep('email')
                  setToken('')
                  setError(null)
                }}
                className="flex min-h-[44px] w-full items-center justify-center text-xs font-semibold text-[var(--color-ink-secondary)] transition hover:text-[var(--color-ink)]"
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
