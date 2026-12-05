import { ChevronRight, Hash, LogOut, Plus, QrCode, Users, X } from 'lucide-react'
import { useCallback, useEffect, useId, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { QrScanner } from '../components/QrScanner'
import { logoutSession } from '../services/api'
import { isFirebaseEnabled } from '../services/firebase'
import { signOutFirebase } from '../services/firebaseAuth'
import { cleanupRoomSubscriptions, createRoom, joinRoom } from '../services/roomClient'
import { disconnectSocket } from '../services/socket'
import { useAppStore } from '../store/useAppStore'
import { extractRoomInvite, getAvatarImageUrl } from '../utils/assets'

export function HomePage() {
  const navigate = useNavigate()
  const auth = useAppStore((s) => s.auth)
  const session = useAppStore((s) => s.session)
  const clearAll = useAppStore((s) => s.clearAll)
  const addToast = useAppStore((s) => s.addToast)

  const [joinOpen, setJoinOpen] = useState(false)
  const [joinTab, setJoinTab] = useState<'code' | 'qr'>('code')
  const [codeInput, setCodeInput] = useState('')
  const [busy, setBusy] = useState(false)
  const dialogTitleId = useId()
  const codeInputId = useId()

  useEffect(() => {
    if (!joinOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setJoinOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [joinOpen])

  useEffect(() => {
    if (!session) return
    if (session.phase === 'lobby') navigate(`/group/${session.code}`, { replace: true })
    else if (session.phase === 'round') {
      const finished = auth?.user.id && session.finished.includes(auth.user.id)
      navigate(finished ? `/loading/${session.code}` : `/round/${session.code}`, { replace: true })
    } else if (session.phase === 'top3') navigate(`/top3/${session.code}`, { replace: true })
    else if (session.phase === 'match') navigate(`/match/${session.code}`, { replace: true })
  }, [session, auth, navigate])

  const handleCreateRoom = async () => {
    if (auth?.user.isGuest) {
      addToast('Sign in with email to host a new room.', 'info')
      await handleLogout()
      return
    }
    setBusy(true)
    try {
      const created = await createRoom()
      if (created) {
        navigate(`/group/${created.code}`, { replace: true })
      }
    } finally {
      setBusy(false)
    }
  }

  const joinWithCode = useCallback(
    async (raw: string) => {
      const parsed = extractRoomInvite(raw)
      if (!parsed) {
        addToast('Please enter a valid 6-digit room code.', 'error')
        return
      }
      setJoinOpen(false)
      setBusy(true)
      try {
        const joined = await joinRoom(parsed.code, parsed.inviteToken)
        if (joined) {
          if (joined.phase === 'round') {
            navigate(`/round/${joined.code}`, { replace: true })
          } else {
            navigate(`/group/${joined.code}`, { replace: true })
          }
        }
      } finally {
        setBusy(false)
      }
    },
    [addToast, navigate],
  )

  const handleJoinSubmit = (e: FormEvent) => {
    e.preventDefault()
    joinWithCode(codeInput)
  }

  const handleLogout = async () => {
    cleanupRoomSubscriptions()
    if (isFirebaseEnabled()) {
      await signOutFirebase()
    } else if (auth?.token) {
      await logoutSession(auth.token)
    }
    disconnectSocket()
    clearAll()
    navigate('/login', { replace: true })
  }

  return (
    <div
      className="relative flex min-h-[100dvh] flex-1 flex-col bg-cover bg-center"
      style={{
        backgroundImage: `url('./assets/backgrounds/${joinOpen ? 'Home_Blur' : 'Home'}.png')`,
      }}
    >
      <div className="absolute inset-0 bg-gradient-to-b from-black/50 via-black/35 to-black/75" />

      {/* Top Navigation Bar */}
      <header className="relative z-10 mx-auto flex w-full max-w-5xl items-center justify-between gap-3 px-4 pb-3 pt-[calc(1rem+env(safe-area-inset-top))] sm:px-8 sm:pb-5 sm:pt-[calc(1.25rem+env(safe-area-inset-top))]">
        <div className="flex shrink-0 items-center gap-2.5">
          <img src="./assets/Icon_White.png" alt="WeChews" className="h-9 w-9 object-contain" />
          <span className="text-xl font-black tracking-tight text-white">WeChews</span>
        </div>

        {auth && (
          <div className="flex min-w-0 items-center gap-2 rounded-full bg-white/95 py-1 pl-1.5 pr-1.5 shadow-md">
            <img
              src={getAvatarImageUrl(auth.user.avatarKey)}
              alt={auth.user.displayName}
              className="h-8 w-8 shrink-0 rounded-full bg-[var(--color-canvas)] object-contain p-0.5"
            />
            <div className="hidden min-w-0 text-left sm:block">
              <div className="truncate text-xs font-bold leading-tight text-[var(--color-ink)]">
                {auth.user.displayName}
              </div>
              <div className="truncate text-[11px] leading-tight text-[var(--color-ink-secondary)]">
                {auth.user.email}
              </div>
            </div>
            <span className="max-w-[112px] truncate text-xs font-bold text-[var(--color-ink)] sm:hidden">
              {auth.user.displayName}
            </span>
            <button
              type="button"
              onClick={handleLogout}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--color-ink-secondary)] transition hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-ink)]"
              title="Sign out"
              aria-label="Sign out"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="relative z-10 mx-auto my-auto flex w-full max-w-5xl flex-col items-center px-4 py-6 text-center sm:px-8 sm:py-8">
        <h1 className="text-balance text-3xl font-black leading-tight tracking-[-0.02em] text-white drop-shadow-md sm:text-5xl lg:text-6xl">
          Let&apos;s Get Chews-ing
        </h1>
        <p className="mt-3 max-w-md text-sm font-medium leading-relaxed text-white/90 sm:max-w-lg sm:text-base">
          Start a room and share the link, QR code, or 6-digit PIN so everyone can swipe together.
        </p>

        {/* Mobile: sleek thumb-friendly horizontal rows; Desktop: 3-column action cards */}
        <div className="mt-7 grid w-full max-w-md gap-3 sm:mt-10 sm:max-w-3xl sm:grid-cols-3 sm:gap-4">
          <button
            type="button"
            disabled={busy}
            onClick={handleCreateRoom}
            className="group flex items-center gap-4 rounded-2xl bg-[var(--color-brand)] px-4 py-4 text-left text-white shadow-lg shadow-[#F15763]/30 transition hover:bg-[var(--color-brand-dark)] active:scale-[0.98] disabled:opacity-60 sm:flex-col sm:justify-center sm:gap-2.5 sm:p-6 sm:text-center sm:hover:-translate-y-0.5"
          >
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/20">
              <Plus className="h-6 w-6" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1 sm:flex-none">
              <div className="text-base font-bold leading-snug">
                {busy ? 'Creating...' : 'Create Room'}
              </div>
              <p className="mt-0.5 text-xs text-white/85">Host a new dining session</p>
            </div>
            <ChevronRight className="h-5 w-5 shrink-0 text-white/75 sm:hidden" aria-hidden="true" />
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setJoinTab('code')
              setCodeInput('')
              setJoinOpen(true)
            }}
            className="group flex items-center gap-4 rounded-2xl bg-white/95 px-4 py-4 text-left text-[var(--color-ink)] shadow-lg transition hover:bg-white active:scale-[0.98] disabled:opacity-60 sm:flex-col sm:justify-center sm:gap-2.5 sm:p-6 sm:text-center sm:hover:-translate-y-0.5"
          >
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[var(--color-brand-soft)] text-[var(--color-brand)]">
              <Users className="h-6 w-6" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1 sm:flex-none">
              <div className="text-base font-bold leading-snug">Join with Code</div>
              <p className="mt-0.5 text-xs text-[var(--color-ink-secondary)]">
                Enter a 6-digit room PIN
              </p>
            </div>
            <ChevronRight
              className="h-5 w-5 shrink-0 text-[var(--color-ink-muted)] sm:hidden"
              aria-hidden="true"
            />
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setJoinTab('qr')
              setJoinOpen(true)
            }}
            className="group flex items-center gap-4 rounded-2xl bg-white/95 px-4 py-4 text-left text-[var(--color-ink)] shadow-lg transition hover:bg-white active:scale-[0.98] disabled:opacity-60 sm:flex-col sm:justify-center sm:gap-2.5 sm:p-6 sm:text-center sm:hover:-translate-y-0.5"
          >
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[var(--color-brand-soft)] text-[var(--color-brand)]">
              <QrCode className="h-6 w-6" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1 sm:flex-none">
              <div className="text-base font-bold leading-snug">Scan QR Code</div>
              <p className="mt-0.5 text-xs text-[var(--color-ink-secondary)]">
                Point your camera to join
              </p>
            </div>
            <ChevronRight
              className="h-5 w-5 shrink-0 text-[var(--color-ink-muted)] sm:hidden"
              aria-hidden="true"
            />
          </button>
        </div>
      </main>

      <footer className="relative z-10 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 text-center text-xs text-white/80">
        Signed in as <span className="font-semibold text-white">{auth?.user.email}</span>
      </footer>

      {/* Join Room Modal (Code + QR Scanner) */}
      {joinOpen && (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-black/55 backdrop-blur-xs sm:items-center sm:p-4"
          onClick={() => setJoinOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby={dialogTitleId}
            className="w-full rounded-t-3xl bg-white px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-5 shadow-2xl sm:max-w-md sm:rounded-2xl sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 id={dialogTitleId} className="text-lg font-bold text-[var(--color-ink)]">
                Join a Room
              </h2>
              <button
                type="button"
                onClick={() => setJoinOpen(false)}
                className="flex h-10 w-10 items-center justify-center rounded-full text-[var(--color-ink-secondary)] transition hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-ink)]"
                aria-label="Close join dialog"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div
              role="tablist"
              aria-label="Join method"
              className="mb-4 grid grid-cols-2 gap-1.5 rounded-xl bg-[var(--color-surface-subtle)] p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={joinTab === 'code'}
                onClick={() => setJoinTab('code')}
                className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition ${
                  joinTab === 'code'
                    ? 'bg-white text-[var(--color-brand-ink)] shadow-2xs'
                    : 'text-[var(--color-ink-secondary)] hover:text-[var(--color-ink)]'
                }`}
              >
                <Hash className="h-3.5 w-3.5" aria-hidden="true" /> Type Code
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={joinTab === 'qr'}
                onClick={() => setJoinTab('qr')}
                className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition ${
                  joinTab === 'qr'
                    ? 'bg-white text-[var(--color-brand-ink)] shadow-2xs'
                    : 'text-[var(--color-ink-secondary)] hover:text-[var(--color-ink)]'
                }`}
              >
                <QrCode className="h-3.5 w-3.5" aria-hidden="true" /> Scan QR
              </button>
            </div>

            {joinTab === 'code' ? (
              <form onSubmit={handleJoinSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor={codeInputId}
                    className="mb-1.5 block text-xs font-semibold text-[var(--color-ink-secondary)]"
                  >
                    6-Digit Room Code
                  </label>
                  <input
                    id={codeInputId}
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    autoFocus
                    value={codeInput}
                    onChange={(e) => setCodeInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="482910"
                    className="w-full rounded-xl border border-[var(--color-border-warm)] bg-[var(--color-canvas)] py-3.5 text-center text-2xl font-black tracking-[0.25em] text-[var(--color-ink)] outline-none transition focus:border-[var(--color-brand)] focus:bg-white focus:ring-2 focus:ring-[#F15763]/20"
                  />
                </div>
                <button
                  type="submit"
                  disabled={codeInput.length !== 6}
                  className="flex min-h-[48px] w-full items-center justify-center rounded-xl bg-[var(--color-brand)] text-sm font-bold text-white shadow-sm transition hover:bg-[var(--color-brand-dark)] active:scale-[0.99] disabled:opacity-50"
                >
                  Join Room
                </button>
              </form>
            ) : (
              <QrScanner onDetected={joinWithCode} />
            )}
          </div>
        </div>
      )}
    </div>
  )
}
