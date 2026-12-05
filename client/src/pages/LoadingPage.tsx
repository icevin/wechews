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
import { useEffect, useId, useState } from 'react'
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
  const confirmTitleId = useId()

  const [shareOpen, setShareOpen] = useState(false)
  const [confirmEndOpen, setConfirmEndOpen] = useState(false)
  const [revealing, setRevealing] = useState(false)

  useEffect(() => {
    if (!confirmEndOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setConfirmEndOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [confirmEndOpen])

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
    <div className="flex min-h-[100dvh] flex-1 flex-col bg-[var(--color-canvas)]">
      {/* Header — matches GroupPage responsive coral header */}
      <header className="bg-gradient-to-r from-[#F15763] to-[#FF7B6B] text-white safe-top">
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-3 px-4 pb-4 pt-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-8 sm:py-4">
          <div className="flex items-center justify-between gap-3 sm:contents">
            <button
              type="button"
              onClick={handleLeave}
              className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-white/20 px-3.5 text-xs font-bold text-white transition hover:bg-white/30 active:scale-95 sm:order-1"
            >
              <DoorOpen className="h-4 w-4" aria-hidden="true" />
              <span>Leave</span>
            </button>

            <button
              type="button"
              onClick={() => setShareOpen(true)}
              className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-white px-4 text-xs font-bold text-[var(--color-brand-ink)] shadow-xs transition hover:bg-[var(--color-canvas)] active:scale-95 sm:order-3"
            >
              <QrCode className="h-4 w-4" aria-hidden="true" />
              <span>Share / QR</span>
            </button>
          </div>

          <div className="min-w-0 sm:order-2 sm:mr-auto">
            <p className="text-xs font-medium text-white/85">
              Room {formatRoomCode(session.code)}
            </p>
            <h1 className="text-xl font-black leading-tight tracking-[-0.015em] sm:text-2xl">
              You&apos;re done swiping!
            </h1>
          </div>
        </div>
      </header>

      {/* Main Content: 2 columns on desktop, stacked on mobile */}
      <main className="mx-auto grid w-full max-w-5xl flex-1 gap-5 px-4 py-5 sm:gap-6 sm:px-8 sm:py-6 lg:grid-cols-12">
        {/* Left Column: Group Progress */}
        <div className="space-y-5 lg:col-span-7">
          {/* Overall Summary Card */}
          <section className="rounded-2xl border border-[var(--color-border-warm)] bg-white p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--color-brand-soft)] text-[var(--color-brand)]">
                  <Users className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-[var(--color-ink)]">
                    {totalMembers} {totalMembers === 1 ? 'person' : 'people'} in room
                  </h2>
                  <p className="text-xs text-[var(--color-ink-secondary)]">
                    {everyoneFinished
                      ? 'Everyone has finished swiping!'
                      : `${remainingCount} ${remainingCount === 1 ? 'person is' : 'people are'} still swiping...`}
                  </p>
                </div>
              </div>
              <span
                className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-3 py-1 text-xs font-bold ${
                  everyoneFinished
                    ? 'bg-emerald-50 text-emerald-800'
                    : 'bg-amber-50 text-amber-800'
                }`}
              >
                {finishedCount} / {totalMembers} done
              </span>
            </div>

            <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-[var(--color-surface-subtle)]">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  everyoneFinished ? 'bg-emerald-600' : 'bg-[var(--color-brand)]'
                }`}
                style={{ width: `${overallPct}%` }}
              />
            </div>
          </section>

          {/* Individual Member Progress — clean divided rows, no nested boxes */}
          <section className="rounded-2xl border border-[var(--color-border-warm)] bg-white p-4 sm:p-5">
            <h3 className="mb-3 text-sm font-bold text-[var(--color-ink)]">Swiping Progress</h3>
            <ul className="divide-y divide-[#F5EAE7]">
              {members.map((m) => {
                const isDone = session.finished.includes(m.id)
                const swiped = isDone ? totalCards : Math.min(totalCards, m.swipedCount ?? 0)
                const memberPct = Math.round((swiped / totalCards) * 100)
                return (
                  <li
                    key={m.id}
                    className="flex items-center gap-3.5 py-3 first:pt-1 last:pb-0.5"
                  >
                    <img
                      src={getAvatarImageUrl(m.avatarKey)}
                      alt={m.displayName}
                      className="h-10 w-10 shrink-0 rounded-full bg-[var(--color-canvas)] object-contain p-1"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-1.5">
                          {m.id === session.host && (
                            <Crown
                              className="h-3.5 w-3.5 shrink-0 text-amber-500"
                              aria-label="Room host"
                            />
                          )}
                          <span className="truncate text-sm font-bold text-[var(--color-ink)]">
                            {m.displayName}
                            {m.id === auth.user.id ? ' (You)' : ''}
                          </span>
                        </div>
                        <span
                          className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-bold ${
                            isDone
                              ? 'bg-emerald-50 text-emerald-800'
                              : 'bg-[var(--color-surface-subtle)] text-[var(--color-ink-secondary)]'
                          }`}
                        >
                          {isDone ? (
                            <>
                              <Check className="h-3 w-3" aria-hidden="true" /> Finished
                            </>
                          ) : (
                            `${swiped} / ${totalCards}`
                          )}
                        </span>
                      </div>
                      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--color-surface-subtle)]">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            isDone ? 'bg-emerald-600' : 'bg-[var(--color-brand)]'
                          }`}
                          style={{ width: `${memberPct}%` }}
                        />
                      </div>
                    </div>
                  </li>
                )
              })}
            </ul>
          </section>
        </div>

        {/* Right Column: Always-accessible QR Code & Share Link */}
        <div className="space-y-5 lg:col-span-5">
          <section className="rounded-2xl border border-[var(--color-border-warm)] bg-white p-4 sm:p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[var(--color-ink)]">Invite More People</h2>
                <p className="mt-0.5 text-xs text-[var(--color-ink-secondary)]">
                  Friends can still join and swipe before results are revealed
                </p>
              </div>
              <Share2 className="h-4 w-4 shrink-0 text-[var(--color-brand)]" aria-hidden="true" />
            </div>

            <div className="mt-4 flex flex-col items-center rounded-xl bg-[var(--color-canvas)] px-5 py-6">
              <QRCodeSVG value={shareUrl} size={164} bgColor="#FFF7F5" fgColor="#1A1615" />
              <div className="mt-4 text-center">
                <div className="text-xs font-semibold text-[var(--color-ink-muted)]">Room Code</div>
                <div className="whitespace-nowrap text-2xl font-black tracking-[0.08em] text-[var(--color-ink)]">
                  {formatRoomCode(session.code)}
                </div>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => copyText(session.code, 'Room code')}
                className="flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-[var(--color-surface-subtle)] px-3 text-xs font-bold text-[var(--color-ink)] transition hover:bg-[#F3E5E1] active:scale-[0.98]"
              >
                <Copy className="h-3.5 w-3.5" aria-hidden="true" /> Copy Code
              </button>
              <button
                type="button"
                onClick={handleNativeShare}
                className="flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-[var(--color-brand-soft)] px-3 text-xs font-bold text-[var(--color-brand-ink)] transition hover:bg-[var(--color-brand-soft-hover)] active:scale-[0.98]"
              >
                <Link2 className="h-3.5 w-3.5" aria-hidden="true" /> Share Link
              </button>
            </div>
          </section>
        </div>
      </main>

      {/* Sticky Bottom Action Bar */}
      <footer className="sticky bottom-0 z-20 border-t border-[var(--color-border-warm)] bg-white/95 px-4 pb-[max(0.875rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur-xs sm:px-8 sm:py-4">
        <div className="mx-auto max-w-5xl">
          {isHost ? (
            <button
              type="button"
              disabled={revealing}
              onClick={handleSeeResultsClick}
              className={`flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl px-5 text-base font-bold transition active:scale-[0.99] disabled:opacity-60 ${
                everyoneFinished
                  ? 'bg-[var(--color-brand)] text-white shadow-md shadow-[#F15763]/25 hover:bg-[var(--color-brand-dark)]'
                  : 'border border-[var(--color-border-warm)] bg-[var(--color-surface-subtle)] text-[var(--color-ink)] hover:bg-[#F3E5E1]'
              }`}
            >
              <Sparkles className="h-5 w-5" aria-hidden="true" />
              <span>
                {revealing
                  ? 'Loading Results...'
                  : everyoneFinished
                    ? 'See Results'
                    : `See Results (${remainingCount} still swiping)`}
              </span>
            </button>
          ) : (
            <div className="rounded-xl bg-[var(--color-surface-subtle)] px-4 py-3.5 text-center text-sm font-bold text-[var(--color-ink-secondary)]">
              Waiting for {session.members[session.host]?.displayName} to reveal the results...
            </div>
          )}
        </div>
      </footer>

      {/* Force-End Confirmation Modal */}
      {confirmEndOpen && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-5 backdrop-blur-xs"
          onClick={() => setConfirmEndOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby={confirmTitleId}
            className="w-full max-w-sm rounded-2xl bg-white p-6 text-center shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
              <AlertTriangle className="h-6 w-6" aria-hidden="true" />
            </div>
            <h3 id={confirmTitleId} className="text-lg font-bold text-[var(--color-ink)]">
              End round early?
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[var(--color-ink-secondary)]">
              {remainingCount === 1
                ? '1 person is still swiping.'
                : `${remainingCount} people are still swiping.`}{' '}
              Ending now will show results using votes submitted so far.
            </p>
            <div className="mt-6 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmEndOpen(false)}
                className="min-h-[44px] rounded-xl border border-[var(--color-border-warm)] text-xs font-bold text-[var(--color-ink)] transition hover:bg-[var(--color-surface-subtle)]"
              >
                Keep Waiting
              </button>
              <button
                type="button"
                onClick={() => void handleRevealResults()}
                className="min-h-[44px] rounded-xl bg-[var(--color-brand)] text-xs font-bold text-white transition hover:bg-[var(--color-brand-dark)]"
              >
                See Results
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
