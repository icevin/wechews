import {
  AlertTriangle,
  Check,
  Copy,
  Crown,
  DoorOpen,
  Link2,
  QrCode,
  Share2,
  Sparkles,
  Users,
} from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { ShareRoomModal } from '../components/ShareRoomModal'
import { advanceToTop3, fetchCurrentRoom, leaveRoom } from '../services/roomClient'
import { useAppStore } from '../store/useAppStore'
import { formatRoomCode, getAvatarImageUrl, getRoomShareUrl } from '../utils/assets'

export function LoadingPage() {
  const navigate = useNavigate()
  const auth = useAppStore((s) => s.auth)
  const session = useAppStore((s) => s.session)
  const addToast = useAppStore((s) => s.addToast)

  const [shareOpen, setShareOpen] = useState(false)
  const [confirmEndOpen, setConfirmEndOpen] = useState(false)
  const [revealing, setRevealing] = useState(false)

  useEffect(() => {
    if (!session) {
      navigate('/', { replace: true })
      return
    }
    if (session.phase === 'match') navigate(`/match/${session.code}`, { replace: true })
    else if (session.phase === 'top3') navigate(`/top3/${session.code}`, { replace: true })
  }, [session, navigate])

  // Safety-net server sync while waiting for everyone to finish / host to reveal results
  useEffect(() => {
    if (!session?.code) return
    const timer = setInterval(() => {
      void fetchCurrentRoom(session.code)
    }, 2500)
    return () => clearInterval(timer)
  }, [session?.code])

  if (!session || !auth) return null

  const isHost = session.host === auth.user.id
  const members = Object.values(session.members)
  const totalMembers = members.length
  const totalCards = Math.max(1, session.resInfo.length)
  const finishedCount = session.finished.length
  const remainingCount = Math.max(0, totalMembers - finishedCount)
  const everyoneFinished = remainingCount === 0
  const overallPct = Math.min(100, Math.round((finishedCount / Math.max(1, totalMembers)) * 100))
  const shareUrl = getRoomShareUrl(session.code, session.inviteToken)

  const copyText = async (val: string, label: string) => {
    try {
      await navigator.clipboard.writeText(val)
      addToast(`${label} copied!`, 'success')
    } catch {
      addToast('Could not access clipboard.', 'error')
    }
  }

  const handleNativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Join our WeChews room!',
          text: `Come swipe on dinner spots! Room code: ${session.code}`,
          url: shareUrl,
        })
        return
      } catch {
        // Fall back to copy
      }
    }
    await copyText(shareUrl, 'Invite link')
  }

  const handleRevealResults = async () => {
    setConfirmEndOpen(false)
    setRevealing(true)
    try {
      await advanceToTop3()
    } finally {
      setRevealing(false)
    }
  }

  const handleSeeResultsClick = () => {
    if (!isHost || revealing) return
    if (everyoneFinished) {
      void handleRevealResults()
    } else {
      setConfirmEndOpen(true)
    }
  }

  const handleLeave = async () => {
    await leaveRoom()
    navigate('/', { replace: true })
  }

  return (
    <div className="flex min-h-[100dvh] flex-1 flex-col bg-[#FFF7F5] safe-top safe-bottom">
      {/* Header */}
      <header className="bg-gradient-to-r from-[#F15763] to-[#FF7B6B] text-white shadow-sm">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between px-5 py-4 sm:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleLeave}
              className="flex items-center gap-1.5 rounded-full bg-white/20 px-3.5 py-1.5 text-xs font-bold backdrop-blur-xs hover:bg-white/30"
            >
              <DoorOpen className="h-3.5 w-3.5" /> Leave
            </button>
            <div>
              <p className="text-[11px] font-medium text-white/80">Room {formatRoomCode(session.code)}</p>
              <h1 className="text-lg font-black leading-tight sm:text-xl">
                You&apos;re done swiping!
              </h1>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShareOpen(true)}
            className="flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-bold text-[#F15763] shadow-xs hover:bg-white/90"
          >
            <QrCode className="h-4 w-4" />
            <span>Share / QR</span>
          </button>
        </div>
      </header>

      {/* Main Content: 2 columns on desktop, stacked on mobile */}
      <main className="mx-auto grid w-full max-w-5xl flex-1 gap-6 px-5 py-6 sm:px-8 lg:grid-cols-12">
        {/* Left Column: Group Progress */}
        <div className="space-y-5 lg:col-span-7">
          {/* Overall Summary Card */}
          <section className="rounded-3xl bg-white p-5 shadow-xs ring-1 ring-black/5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#FFF0EE] text-[#F15763]">
                  <Users className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-neutral-900">
                    {totalMembers} {totalMembers === 1 ? 'person' : 'people'} in room
                  </h2>
                  <p className="text-xs text-neutral-500">
                    {everyoneFinished
                      ? 'Everyone has finished swiping!'
                      : `${remainingCount} ${remainingCount === 1 ? 'person is' : 'people are'} still swiping...`}
                  </p>
                </div>
              </div>
              <span
                className={`rounded-full px-3 py-1 text-xs font-bold ${
                  everyoneFinished
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-amber-50 text-amber-700'
                }`}
              >
                {finishedCount} / {totalMembers} done
              </span>
            </div>

            <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-neutral-100">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  everyoneFinished ? 'bg-emerald-500' : 'bg-[#F15763]'
                }`}
                style={{ width: `${overallPct}%` }}
              />
            </div>
          </section>

          {/* Individual Member Progress */}
          <section className="rounded-3xl bg-white p-5 shadow-xs ring-1 ring-black/5">
            <h3 className="mb-3.5 text-xs font-bold uppercase tracking-wider text-neutral-400">
              Swiping Progress
            </h3>
            <div className="space-y-3">
              {members.map((m) => {
                const isDone = session.finished.includes(m.id)
                const swiped = isDone ? totalCards : Math.min(totalCards, m.swipedCount ?? 0)
                const memberPct = Math.round((swiped / totalCards) * 100)
                return (
                  <div
                    key={m.id}
                    className="flex items-center gap-3.5 rounded-2xl border border-neutral-100 bg-[#FFF7F5]/60 p-3"
                  >
                    <img
                      src={getAvatarImageUrl(m.avatarKey)}
                      alt={m.displayName}
                      className="h-10 w-10 shrink-0 rounded-full bg-white object-contain p-1 shadow-2xs"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 truncate">
                          {m.id === session.host && (
                            <Crown className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                          )}
                          <span className="truncate text-sm font-bold text-neutral-900">
                            {m.displayName}
                            {m.id === auth.user.id ? ' (You)' : ''}
                          </span>
                        </div>
                        <span
                          className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            isDone
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-neutral-100 text-neutral-600'
                          }`}
                        >
                          {isDone ? (
                            <>
                              <Check className="h-3 w-3" /> Finished
                            </>
                          ) : (
                            `${swiped} / ${totalCards}`
                          )}
                        </span>
                      </div>
                      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-neutral-200/80">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            isDone ? 'bg-emerald-500' : 'bg-[#F15763]'
                          }`}
                          style={{ width: `${memberPct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          </section>
        </div>

        {/* Right Column: Always-accessible QR Code & Share Link */}
        <div className="space-y-5 lg:col-span-5">
          <section className="rounded-3xl bg-white p-5 shadow-xs ring-1 ring-black/5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-neutral-900">Invite More People</h2>
                <p className="text-xs text-neutral-500">
                  Friends can still join and swipe before results are revealed
                </p>
              </div>
              <Share2 className="h-4 w-4 shrink-0 text-[#F15763]" />
            </div>

            <div className="mt-4 flex flex-col items-center rounded-2xl border border-neutral-100 bg-[#FFF7F5] p-5">
              <div className="rounded-2xl bg-white p-3 shadow-xs">
                <QRCodeSVG value={shareUrl} size={160} bgColor="#FFFFFF" fgColor="#1A1A1A" />
              </div>
              <div className="mt-3 text-center">
                <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                  Room Code
                </div>
                <div className="text-2xl font-black tracking-widest text-neutral-900">
                  {formatRoomCode(session.code)}
                </div>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => copyText(session.code, 'Room code')}
                className="flex items-center justify-center gap-1.5 rounded-2xl bg-neutral-100 py-2.5 text-xs font-bold text-neutral-800 hover:bg-neutral-200"
              >
                <Copy className="h-3.5 w-3.5" /> Copy Code
              </button>
              <button
                type="button"
                onClick={handleNativeShare}
                className="flex items-center justify-center gap-1.5 rounded-2xl bg-[#FFF0EE] py-2.5 text-xs font-bold text-[#F15763] hover:bg-[#FFE2DE]"
              >
                <Link2 className="h-3.5 w-3.5" /> Share Link
              </button>
            </div>
          </section>
        </div>
      </main>

      {/* Sticky Bottom Action Bar */}
      <footer className="border-t border-neutral-200/70 bg-white px-5 py-4 sm:px-8">
        <div className="mx-auto max-w-5xl">
          {isHost ? (
            <button
              type="button"
              disabled={revealing}
              onClick={handleSeeResultsClick}
              className={`flex w-full items-center justify-center gap-2 rounded-2xl py-4 text-base font-bold transition active:scale-[0.99] ${
                everyoneFinished
                  ? 'bg-[#F15763] text-white shadow-lg shadow-[#F15763]/30 hover:bg-[#D93E4A]'
                  : 'bg-neutral-200 text-neutral-500 hover:bg-neutral-300'
              }`}
            >
              <Sparkles className="h-5 w-5" />
              {revealing
                ? 'Loading Results...'
                : everyoneFinished
                  ? 'See Results'
                  : `See Results (${remainingCount} still swiping)`}
            </button>
          ) : (
            <div className="rounded-2xl bg-neutral-100 py-3.5 text-center text-sm font-bold text-neutral-500">
              Waiting for {session.members[session.host]?.displayName} to reveal the results...
            </div>
          )}
        </div>
      </footer>

      {/* Force-End Confirmation Modal (when host clicks greyed-out See Results) */}
      {confirmEndOpen && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-6 backdrop-blur-xs"
          onClick={() => setConfirmEndOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-white p-6 text-center shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <h3 className="text-lg font-bold text-neutral-900">Are you sure?</h3>
            <p className="mt-1.5 text-sm text-neutral-500">
              {remainingCount === 1
                ? '1 person is still swiping.'
                : `${remainingCount} people are still swiping.`}{' '}
              Ending the session now will show results using votes submitted so far.
            </p>
            <div className="mt-6 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmEndOpen(false)}
                className="rounded-2xl border border-neutral-200 py-3 text-xs font-bold text-neutral-700 hover:bg-neutral-50"
              >
                Keep Waiting
              </button>
              <button
                type="button"
                onClick={() => void handleRevealResults()}
                className="rounded-2xl bg-[#F15763] py-3 text-xs font-bold text-white shadow-sm hover:bg-[#D93E4A]"
              >
                End &amp; See Results
              </button>
            </div>
          </div>
        </div>
      )}

      <ShareRoomModal
        code={session.code}
        inviteToken={session.inviteToken}
        open={shareOpen}
        onClose={() => setShareOpen(false)}
      />
    </div>
  )
}
