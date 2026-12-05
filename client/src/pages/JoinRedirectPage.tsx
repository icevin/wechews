import { Loader2 } from 'lucide-react'
import { useEffect } from 'react'
import { useNavigate, useParams } from 'react-router'
import { joinRoom } from '../services/roomClient'
import { useAppStore } from '../store/useAppStore'
import { extractRoomCode } from '../utils/assets'

export function JoinRedirectPage() {
  const { code: rawCode } = useParams<{ code: string }>()
  const navigate = useNavigate()
  const auth = useAppStore((s) => s.auth)
  const setPendingJoinCode = useAppStore((s) => s.setPendingJoinCode)
  const addToast = useAppStore((s) => s.addToast)

  const code = rawCode ? extractRoomCode(rawCode) : null

  useEffect(() => {
    if (!code) {
      addToast('Invalid room link.', 'error')
      navigate('/', { replace: true })
      return
    }

    if (!auth) {
      setPendingJoinCode(code)
      navigate('/login', { replace: true })
      return
    }

    setPendingJoinCode(null)
    void joinRoom(code).then((session) => {
      if (session) {
        if (session.phase === 'round') {
          navigate(`/round/${session.code}`, { replace: true })
        } else if (session.phase === 'top3') {
          navigate(`/top3/${session.code}`, { replace: true })
        } else if (session.phase === 'match') {
          navigate(`/match/${session.code}`, { replace: true })
        } else {
          navigate(`/group/${session.code}`, { replace: true })
        }
      } else {
        navigate('/', { replace: true })
      }
    })
  }, [code, auth, navigate, setPendingJoinCode, addToast])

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
