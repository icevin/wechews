import { ArrowRight, Loader2, ShieldCheck, User } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { signInAsGuest } from '../services/api'
import { isFirebaseEnabled } from '../services/firebase'
import { signInFirebaseGuest } from '../services/firebaseAuth'
import { joinRoom } from '../services/roomClient'
import { connectSocket } from '../services/socket'
import { useAppStore } from '../store/useAppStore'
import { extractRoomCode, formatRoomCode } from '../utils/assets'

export function JoinRedirectPage() {
  const { code: rawCode } = useParams<{ code: string }>()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const auth = useAppStore((s) => s.auth)
  const setAuth = useAppStore((s) => s.setAuth)
  const setPendingJoinCode = useAppStore((s) => s.setPendingJoinCode)
  const addToast = useAppStore((s) => s.addToast)

  const code = rawCode ? extractRoomCode(rawCode) : null
  const inviteToken = searchParams.get('t') || undefined

  const [displayName, setDisplayName] = useState('')
  const [joining, setJoining] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const navigateForSession = (phase: string, roomCode: string) => {
    if (phase === 'round') navigate(`/round/${roomCode}`, { replace: true })
    else if (phase === 'top3') navigate(`/top3/${roomCode}`, { replace: true })
    else if (phase === 'match') navigate(`/match/${roomCode}`, { replace: true })
    else navigate(`/group/${roomCode}`, { replace: true })
  }

  useEffect(() => {
    if (!code) {
      addToast('Invalid room link.', 'error')
      navigate('/', { replace: true })
      return
    }

    // Not signed in and NO invite token -> standard email login first
    if (!auth && !inviteToken) {
      setPendingJoinCode(code)
      navigate('/login', { replace: true })
      return
    }

    // Already signed in -> join immediately
    if (auth) {
      setPendingJoinCode(null)
      void joinRoom(code, inviteToken).then((session) => {
        if (session) {
          navigateForSession(session.phase, session.code)
        } else {
          navigate('/', { replace: true })
        }
      })
    }
  }, [code, inviteToken, auth, navigate, setPendingJoinCode, addToast])

  const handleGuestJoin = async (e: FormEvent) => {
    e.preventDefault()
    if (!code || !inviteToken) return
    setError(null)
    setJoining(true)

    try {
      const name = displayName.trim() || 'Guest'
      const guestSession = isFirebaseEnabled()
        ? await signInFirebaseGuest(name)
        : await signInAsGuest(code, inviteToken, name)

      setAuth(guestSession)
      if (!isFirebaseEnabled()) {
        connectSocket(guestSession.token)
      }

      const room = await joinRoom(code, inviteToken)
      if (room) {
        addToast(`Joined Room ${formatRoomCode(room.code)}!`, 'success')
        navigateForSession(room.phase, room.code)
      } else {
        setJoining(false)
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not join room.'
      // Helpful fallback if Firebase Anonymous Auth isn't toggled on yet in Firebase Console
      if (msg.includes('admin-restricted-operation') || msg.includes('operation-not-allowed')) {
        addToast(
          'Enable Anonymous sign-in in Firebase Auth to allow 1-tap QR guest joins. Falling back to email sign-in.',
          'info',
        )
        setPendingJoinCode(code)
        navigate('/login', { replace: true })
        return
      }
      setError(msg)
      setJoining(false)
    }
  }

  // Trusted QR / Share Link Fast Guest Join (no email verification needed!)
  if (!auth && code && inviteToken) {
    return (
      <div className="grid min-h-[100dvh] flex-1 lg:grid-cols-2">
        <div
          className="relative flex flex-col items-center justify-center bg-cover bg-center px-6 py-12 text-center lg:min-h-[100dvh]"
          style={{ backgroundImage: `url('./assets/backgrounds/Login.png')` }}
        >
          <div className="absolute inset-0 bg-gradient-to-b from-black/30 via-black/20 to-black/65" />
          <div className="relative z-10 flex max-w-md flex-col items-center">
            <img
              src="./assets/Icon_White.png"
              alt="WeChews"
              className="h-20 w-20 object-contain drop-shadow-lg lg:h-24 lg:w-24"
            />
            <h1 className="mt-3 text-3xl font-black text-white drop-shadow lg:text-4xl">
              You&apos;re Invited!
            </h1>
            <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white/95 px-4 py-1.5 text-xs font-bold text-[#F15763] shadow">
              <ShieldCheck className="h-4 w-4" />
              Trusted Room Invite · {formatRoomCode(code)}
            </div>
          </div>
        </div>

        <div className="flex flex-1 items-center justify-center bg-[#FFF7F5] px-5 py-8 sm:px-8">
          <form
            onSubmit={handleGuestJoin}
            className="w-full max-w-md space-y-5 rounded-3xl bg-white p-7 shadow-xl shadow-[#F15763]/10 ring-1 ring-black/5 sm:p-8"
          >
            <div>
              <h2 className="text-2xl font-bold text-neutral-900">Join Room {formatRoomCode(code)}</h2>
              <p className="mt-1 text-xs text-neutral-500">
                Enter your name to jump straight in — no email required.
              </p>
            </div>

            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-neutral-600">
                Your Name
              </span>
              <div className="relative">
                <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                <input
                  type="text"
                  required
                  autoFocus
                  maxLength={24}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="e.g. Alex"
                  className="w-full rounded-2xl border border-neutral-200 bg-neutral-50 py-3 pl-10 pr-4 text-sm text-neutral-900 outline-none focus:border-[#F15763] focus:bg-white"
                />
              </div>
            </label>

            {error && <p className="text-xs font-medium text-red-600">{error}</p>}

            <button
              type="submit"
              disabled={joining || !displayName.trim()}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#F15763] py-3.5 text-sm font-bold text-white shadow-md shadow-[#F15763]/30 transition hover:bg-[#D93E4A] disabled:opacity-60"
            >
              {joining ? 'Joining Room...' : 'Join Room'}
              <ArrowRight className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                setPendingJoinCode(code)
                navigate('/login', { replace: true })
              }}
              className="w-full text-center text-xs font-semibold text-neutral-400 hover:text-neutral-700"
            >
              Or sign in with email instead
            </button>
          </form>
        </div>
      </div>
    )
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-1 flex-col items-center justify-center gap-3 bg-[var(--color-canvas)] p-6 text-center"
    >
      <Loader2 className="h-8 w-8 animate-spin text-[var(--color-brand)]" aria-hidden="true" />
      <p className="text-sm font-semibold text-[var(--color-ink-secondary)]">
        Joining room {code}...
      </p>
    </div>
  )
}
