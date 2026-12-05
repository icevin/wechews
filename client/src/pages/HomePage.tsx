import { Hash, LogOut, Plus, QrCode, Users, X } from 'lucide-react'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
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
      className="relative flex min-h-[100dvh] flex-1 flex-col bg-cover bg-center safe-top safe-bottom"
      style={{
        backgroundImage: `url('./assets/backgrounds/${joinOpen ? 'Home_Blur' : 'Home'}.png')`,
      }}
    >
      <div className="absolute inset-0 bg-gradient-to-b from-black/45 via-black/30 to-black/70" />

      {/* Top Navigation Bar */}
      <header className="relative z-10 mx-auto flex w-full max-w-5xl items-center justify-between px-5 py-5 sm:px-8">
        <div className="flex items-center gap-2.5">
          <img src="./assets/Icon_White.png" alt="WeChews" className="h-9 w-9 object-contain" />
          <span className="text-xl font-black tracking-tight text-white">WeChews</span>
        </div>

        {auth && (
          <div className="flex items-center gap-2.5 rounded-full bg-white/95 py-1.5 pl-2 pr-3 shadow-md">
            <img
              src={getAvatarImageUrl(auth.user.avatarKey)}
              alt={auth.user.displayName}
              className="h-7 w-7 rounded-full bg-[#FFF7F5] object-contain p-0.5"
            />
            <div className="hidden text-left sm:block">
              <div className="text-xs font-bold leading-tight text-neutral-900">
                {auth.user.displayName}
              </div>
              <div className="text-[10px] leading-tight text-neutral-500">{auth.user.email}</div>
            </div>
            <span className="max-w-[100px] truncate text-xs font-bold text-neutral-800 sm:hidden">
              {auth.user.displayName}
            </span>
            <button
              type="button"
              onClick={handleLogout}
              className="ml-0.5 rounded-full p-1 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-800"
              title="Sign out"
              aria-label="Sign out"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="relative z-10 mx-auto my-auto flex w-full max-w-5xl flex-col items-center px-5 py-8 text-center sm:px-8">
        <h1 className="text-4xl font-black leading-tight text-white drop-shadow-md sm:text-5xl lg:text-6xl">
          Let&apos;s Get Chews-ing
        </h1>
        <p className="mt-3 max-w-lg text-sm font-medium text-white/90 sm:text-base">
          Start a room and share the link, QR code, or 6-digit PIN so everyone can swipe together.
        </p>

        {/* Responsive Action Grid: 1 col on mobile, 3 cards on desktop */}
        <div className="mt-10 grid w-full max-w-3xl gap-4 sm:grid-cols-3">
          <button
            type="button"
            disabled={busy}
            onClick={handleCreateRoom}
            className="group flex flex-col items-center justify-center gap-2.5 rounded-3xl bg-[#F15763] p-6 text-white shadow-xl shadow-[#F15763]/35 transition hover:-translate-y-0.5 hover:bg-[#D93E4A] active:scale-[0.98] disabled:opacity-60"
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/20">
              <Plus className="h-6 w-6" />
            </div>
            <div className="text-base font-bold">
              {busy ? 'Creating...' : 'Create Room'}
            </div>
            <p className="text-xs text-white/85">Host a new dining session</p>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setJoinTab('code')
              setCodeInput('')
              setJoinOpen(true)
            }}
            className="group flex flex-col items-center justify-center gap-2.5 rounded-3xl border border-white/30 bg-white/95 p-6 text-neutral-900 shadow-xl backdrop-blur-md transition hover:-translate-y-0.5 hover:bg-white active:scale-[0.98]"
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FFF0EE] text-[#F15763]">
              <Users className="h-6 w-6" />
            </div>
            <div className="text-base font-bold">Join with Code</div>
            <p className="text-xs text-neutral-500">Enter a 6-digit room PIN</p>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setJoinTab('qr')
              setJoinOpen(true)
            }}
            className="group flex flex-col items-center justify-center gap-2.5 rounded-3xl border border-white/30 bg-white/95 p-6 text-neutral-900 shadow-xl backdrop-blur-md transition hover:-translate-y-0.5 hover:bg-white active:scale-[0.98]"
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FFF0EE] text-[#F15763]">
              <QrCode className="h-6 w-6" />
            </div>
            <div className="text-base font-bold">Scan QR Code</div>
            <p className="text-xs text-neutral-500">Point your camera to join</p>
          </button>
        </div>
      </main>

      <footer className="relative z-10 py-4 text-center text-xs text-white/75">
        Signed in as <span className="font-semibold text-white">{auth?.user.email}</span>
      </footer>

      {/* Join Room Modal (Code + QR Scanner) */}
      {joinOpen && (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-black/55 backdrop-blur-xs sm:items-center sm:p-4"
          onClick={() => setJoinOpen(false)}
        >
          <div
            className="w-full rounded-t-3xl bg-white p-6 shadow-2xl sm:max-w-md sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-neutral-900">Join a Room</h2>
              <button
                type="button"
                onClick={() => setJoinOpen(false)}
                className="rounded-full p-1.5 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mb-4 grid grid-cols-2 gap-1.5 rounded-2xl bg-neutral-100 p-1">
              <button
                type="button"
                onClick={() => setJoinTab('code')}
                className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition ${
                  joinTab === 'code'
                    ? 'bg-white text-[#F15763] shadow-xs'
                    : 'text-neutral-500 hover:text-neutral-800'
                }`}
              >
                <Hash className="h-3.5 w-3.5" /> Type Code
              </button>
              <button
                type="button"
                onClick={() => setJoinTab('qr')}
                className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition ${
                  joinTab === 'qr'
                    ? 'bg-white text-[#F15763] shadow-xs'
                    : 'text-neutral-500 hover:text-neutral-800'
                }`}
              >
                <QrCode className="h-3.5 w-3.5" /> Scan QR
              </button>
            </div>

            {joinTab === 'code' ? (
              <form onSubmit={handleJoinSubmit} className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-neutral-600">
                    6-Digit Room Code
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    autoFocus
                    value={codeInput}
                    onChange={(e) => setCodeInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="482910"
                    className="w-full rounded-2xl border border-neutral-200 bg-neutral-50 py-3.5 text-center text-2xl font-black tracking-[0.35em] text-neutral-900 outline-none focus:border-[#F15763] focus:bg-white"
                  />
                </div>
                <button
                  type="submit"
                  disabled={codeInput.length !== 6}
                  className="w-full rounded-2xl bg-[#F15763] py-3.5 text-sm font-bold text-white shadow-md hover:bg-[#D93E4A] disabled:opacity-50"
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
