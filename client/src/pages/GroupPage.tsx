import { CUISINE_CATEGORIES, type CuisineCategory } from '@wechews/shared'
import {
  Bot,
  Check,
  Copy,
  Crown,
  DoorOpen,
  Link2,
  Loader2,
  MapPin,
  Play,
  QrCode,
  Share2,
  SlidersHorizontal,
  UserX,
} from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { ChooseLocationModal } from '../components/ChooseLocationModal'
import { ShareRoomModal } from '../components/ShareRoomModal'
import { isFirebaseEnabled } from '../services/firebase'
import { isMockRestaurantsEnabled } from '../services/restaurantSearch'
import {
  addBotFriend,
  kickMember,
  leaveRoom,
  startRound,
  submitFilters,
  updateHostFilters,
} from '../services/roomClient'
import { useAppStore } from '../store/useAppStore'
import {
  formatRoomCode,
  getAvatarImageUrl,
  getCuisineThumbUrl,
  getRoomShareUrl,
} from '../utils/assets'

const PRICE_OPTIONS: Array<{ level: 1 | 2 | 3 | 4; label: string }> = [
  { level: 1, label: '$' },
  { level: 2, label: '$$' },
  { level: 3, label: '$$$' },
  { level: 4, label: '$$$$' },
]

export function GroupPage() {
  const navigate = useNavigate()
  const auth = useAppStore((s) => s.auth)
  const session = useAppStore((s) => s.session)
  const addToast = useAppStore((s) => s.addToast)

  const [shareOpen, setShareOpen] = useState(false)
  const [locationModalOpen, setLocationModalOpen] = useState(false)
  const [starting, setStarting] = useState(false)
  const [selectedCuisines, setSelectedCuisines] = useState<CuisineCategory[]>([])

  useEffect(() => {
    if (!session) {
      navigate('/', { replace: true })
      return
    }
    if (session.phase === 'round') navigate(`/round/${session.code}`, { replace: true })
    else if (session.phase === 'top3') navigate(`/top3/${session.code}`, { replace: true })
    else if (session.phase === 'match') navigate(`/match/${session.code}`, { replace: true })
  }, [session, navigate])

  if (!session || !auth) return null

  const isHost = session.host === auth.user.id
  const members = Object.values(session.members)
  const me = session.members[auth.user.id]
  const shareUrl = getRoomShareUrl(session.code, session.inviteToken)

  const copyText = async (val: string, label: string) => {
    try {
      await navigator.clipboard.writeText(val)
      addToast(`${label} copied!`, 'success')
    } catch {
      addToast('Could not access clipboard.', 'error')
    }
  }

  const toggleCuisine = (cat: CuisineCategory) => {
    setSelectedCuisines((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat],
    )
  }

  const handleSubmitPreferences = async () => {
    const updated = await submitFilters(selectedCuisines)
    if (updated) addToast('Cuisine preferences submitted!', 'success')
  }

  const togglePrice = (level: 1 | 2 | 3 | 4) => {
    const current = session.filters.price
    const next = current.includes(level)
      ? current.filter((p) => p !== level)
      : [...current, level]
    void updateHostFilters({ price: next })
  }

  const handleStart = async () => {
    if (starting) return
    setStarting(true)
    try {
      if (selectedCuisines.length > 0 && !me?.filtersSubmitted) {
        await submitFilters(selectedCuisines)
      }
      await startRound()
    } finally {
      setStarting(false)
    }
  }

  const handleLeave = async () => {
    await leaveRoom()
    navigate('/', { replace: true })
  }

  const selectedCount = new Set([...selectedCuisines, ...session.filters.categories]).size
  const hostName = session.members[session.host]?.displayName ?? 'Host'

  const startActionBlock = isHost ? (
    <button
      type="button"
      disabled={starting}
      onClick={handleStart}
      className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[var(--color-brand)] px-5 py-3.5 text-base font-bold text-white shadow-md shadow-[#F15763]/25 transition hover:bg-[var(--color-brand-dark)] active:scale-[0.99] disabled:opacity-70"
    >
      {starting ? (
        <>
          <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
          <span className="truncate">Finding spots near {session.filters.locationLabel}...</span>
        </>
      ) : (
        <>
          <Play className="h-5 w-5 fill-current" aria-hidden="true" />
          <span>Start Swiping ({session.filters.deckSize} spots)</span>
        </>
      )}
    </button>
  ) : (
    <div className="rounded-2xl border border-[var(--color-border-warm)] bg-white px-4 py-3.5 text-center text-sm font-bold text-[var(--color-ink-secondary)]">
      Waiting for {hostName} to start the round...
    </div>
  )

  return (
    <div className="flex min-h-[100dvh] flex-1 flex-col bg-[var(--color-canvas)]">
      {/* Top Banner — extends cleanly into safe-area-inset-top */}
      <header className="bg-gradient-to-r from-[#F15763] to-[#FF7B6B] text-white safe-top">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-4 pb-4 pt-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-8 sm:py-4">
          {/* Utility Row on Mobile (Leave + Share); splits to edges on sm+ */}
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
              <span className="hidden sm:inline">Share / QR Code</span>
              <span className="sm:hidden">Share / QR</span>
            </button>
          </div>

          {/* Room Identity */}
          <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-2 sm:order-2 sm:mr-auto sm:flex-nowrap sm:items-center sm:gap-4">
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-white/85">
                {isHost ? 'Your Dining Room' : `${hostName}'s Room`}
              </p>
              <button
                type="button"
                onClick={() => copyText(session.code, 'Room code')}
                className="mt-0.5 inline-flex items-center gap-2 rounded-lg text-left transition hover:opacity-90 active:opacity-80"
                title="Tap to copy room code"
              >
                <span className="whitespace-nowrap text-[26px] font-black leading-none tracking-[0.08em] sm:text-2xl">
                  {formatRoomCode(session.code)}
                </span>
                <Copy className="h-3.5 w-3.5 shrink-0 text-white/80" aria-hidden="true" />
              </button>
            </div>

            <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full bg-black/15 px-3 py-1 text-xs font-bold text-white">
              {members.length} in room · Match at {session.majority}
            </span>
          </div>
        </div>
      </header>

      {/* Responsive 2-Column Workspace on Desktop, Single Column on Mobile */}
      <main className="mx-auto grid w-full max-w-6xl flex-1 gap-5 px-4 py-5 pb-8 sm:gap-6 sm:px-8 sm:py-6 lg:grid-cols-12">
        {/* Left Column: Inline QR/Share (desktop) + Members */}
        <div className="space-y-5 sm:space-y-6 lg:col-span-5">
          {/* Desktop Inline Invite Card */}
          <section className="hidden rounded-2xl border border-[var(--color-border-warm)] bg-white p-5 lg:block">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[var(--color-ink)]">Invite Friends</h2>
                <p className="text-xs text-[var(--color-ink-secondary)]">
                  Scan QR, share link, or type code
                </p>
              </div>
              <Share2 className="h-4 w-4 shrink-0 text-[var(--color-brand)]" aria-hidden="true" />
            </div>

            <div className="mt-4 flex items-center gap-5">
              <div className="shrink-0 rounded-xl bg-[var(--color-canvas)] p-3">
                <QRCodeSVG value={shareUrl} size={120} bgColor="#FFF7F5" fgColor="#1A1615" />
              </div>
              <div className="min-w-0 flex-1 space-y-3">
                <div>
                  <div className="text-xs font-semibold text-[var(--color-ink-muted)]">
                    Room Code
                  </div>
                  <div className="whitespace-nowrap text-2xl font-black tracking-[0.08em] text-[var(--color-ink)]">
                    {formatRoomCode(session.code)}
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => copyText(session.code, 'Room code')}
                    className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-[var(--color-surface-subtle)] px-3 text-xs font-bold text-[var(--color-ink)] transition hover:bg-[#F3E5E1]"
                  >
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" /> Code
                  </button>
                  <button
                    type="button"
                    onClick={() => copyText(shareUrl, 'Invite link')}
                    className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-[var(--color-brand-soft)] px-3 text-xs font-bold text-[var(--color-brand-ink)] transition hover:bg-[var(--color-brand-soft-hover)]"
                  >
                    <Link2 className="h-3.5 w-3.5" aria-hidden="true" /> Link
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* Members — flat list rows, never truncates names prematurely */}
          <section className="rounded-2xl border border-[var(--color-border-warm)] bg-white p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 className="text-base font-bold text-[var(--color-ink)]">
                Members ({members.length})
              </h2>
              {isHost && (isMockRestaurantsEnabled() || !isFirebaseEnabled()) && (
                <button
                  type="button"
                  onClick={() => void addBotFriend()}
                  className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[var(--color-brand-soft)] px-3.5 text-xs font-bold text-[var(--color-brand-ink)] transition hover:bg-[var(--color-brand-soft-hover)] active:scale-95"
                >
                  <Bot className="h-3.5 w-3.5" aria-hidden="true" /> Add Bot Friend
                </button>
              )}
            </div>

            <ul className="divide-y divide-[#F5EAE7]">
              {members.map((m) => {
                const isReady = m.filtersSubmitted || m.id === session.host
                return (
                  <li
                    key={m.id}
                    className="flex items-center gap-3 py-2.5 first:pt-1 last:pb-0.5"
                  >
                    <img
                      src={getAvatarImageUrl(m.avatarKey)}
                      alt={m.displayName}
                      className="h-10 w-10 shrink-0 rounded-full bg-[var(--color-canvas)] object-contain p-1"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        {m.id === session.host && (
                          <Crown
                            className="h-3.5 w-3.5 shrink-0 text-amber-500"
                            aria-label="Room host"
                          />
                        )}
                        <span className="truncate text-sm font-bold text-[var(--color-ink)]">
                          {m.displayName}
                        </span>
                        {m.id === auth.user.id && (
                          <span className="shrink-0 text-xs font-medium text-[var(--color-ink-muted)]">
                            (You)
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold ${
                          isReady
                            ? 'bg-emerald-50 text-emerald-800'
                            : 'bg-amber-50 text-amber-800'
                        }`}
                      >
                        {isReady ? (
                          <>
                            <Check className="h-3 w-3" aria-hidden="true" /> Ready
                          </>
                        ) : (
                          'Picking...'
                        )}
                      </span>

                      {isHost && m.id !== auth.user.id && (
                        <button
                          type="button"
                          onClick={() => void kickMember(m.id)}
                          className="flex h-10 w-10 items-center justify-center rounded-full text-[var(--color-ink-muted)] transition hover:bg-red-50 hover:text-red-600"
                          title={`Remove ${m.displayName}`}
                          aria-label={`Remove ${m.displayName}`}
                        >
                          <UserX className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
          </section>
        </div>

        {/* Right Column: Cuisines + Host Settings + Desktop Start CTA */}
        <div className="space-y-5 sm:space-y-6 lg:col-span-7">
          {/* Cuisine Preferences */}
          <section className="rounded-2xl border border-[var(--color-border-warm)] bg-white p-4 sm:p-5">
            <div className="mb-3.5 flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-[var(--color-ink)]">
                  What are you craving?
                </h2>
                <p className="mt-0.5 text-xs text-[var(--color-ink-secondary)]">
                  Optional — leave blank to include all cuisines
                </p>
              </div>
              {selectedCount > 0 && (
                <span className="inline-flex shrink-0 items-center rounded-full bg-[var(--color-brand-soft)] px-3 py-1 text-xs font-bold text-[var(--color-brand-ink)]">
                  {selectedCount} selected
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3">
              {CUISINE_CATEGORIES.map((cat) => {
                const selected =
                  selectedCuisines.includes(cat) || session.filters.categories.includes(cat)
                return (
                  <button
                    key={cat}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => toggleCuisine(cat)}
                    className={`relative flex min-h-[54px] items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition active:scale-[0.98] sm:gap-2.5 sm:px-3 ${
                      selected
                        ? 'border-[var(--color-brand)] bg-[var(--color-brand-soft)] text-[var(--color-brand-ink)]'
                        : 'border-[var(--color-border-warm)] bg-[#FFFBF9] text-[var(--color-ink)] hover:border-[#DFCBC6] hover:bg-[var(--color-canvas)]'
                    }`}
                  >
                    <img
                      src={getCuisineThumbUrl(cat)}
                      alt=""
                      aria-hidden="true"
                      className="h-8 w-8 shrink-0 rounded-lg object-contain"
                    />
                    <span className="min-w-0 flex-1 text-xs font-bold leading-tight sm:text-[13px]">
                      {cat}
                    </span>
                    {selected && (
                      <span
                        aria-hidden="true"
                        className="absolute right-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-[var(--color-brand)] text-white"
                      >
                        <Check className="h-2.5 w-2.5 stroke-[3]" />
                      </span>
                    )}
                  </button>
                )
              })}
            </div>

            {!isHost && (
              <button
                type="button"
                onClick={handleSubmitPreferences}
                className="mt-4 flex min-h-[48px] w-full items-center justify-center rounded-xl bg-[#1A1615] px-4 text-sm font-bold text-white transition hover:bg-neutral-800 active:scale-[0.99]"
              >
                {me?.filtersSubmitted ? 'Update My Preferences' : 'Submit My Preferences'}
              </button>
            )}
          </section>

          {/* Host Settings */}
          {isHost && (
            <section className="space-y-4 rounded-2xl border border-[var(--color-border-warm)] bg-white p-4 sm:p-5">
              <div className="flex items-center gap-2">
                <SlidersHorizontal
                  className="h-4 w-4 text-[var(--color-brand)]"
                  aria-hidden="true"
                />
                <h2 className="text-base font-bold text-[var(--color-ink)]">Room Settings</h2>
              </div>

              <div className={`grid gap-4 ${isMockRestaurantsEnabled() ? 'sm:grid-cols-2' : ''}`}>
                {isMockRestaurantsEnabled() && (
                  <div>
                    <div className="mb-2 text-xs font-semibold text-[var(--color-ink-secondary)]">
                      Price Range
                    </div>
                    <div className="grid grid-cols-4 gap-2">
                      {PRICE_OPTIONS.map(({ level, label }) => {
                        const active = session.filters.price.includes(level)
                        return (
                          <button
                            key={level}
                            type="button"
                            aria-pressed={active}
                            onClick={() => togglePrice(level)}
                            className={`min-h-[44px] rounded-xl border text-sm font-bold transition active:scale-95 ${
                              active
                                ? 'border-[var(--color-brand)] bg-[var(--color-brand)] text-white'
                                : 'border-[var(--color-border-warm)] bg-[var(--color-canvas)] text-[var(--color-ink)] hover:bg-[var(--color-surface-subtle)]'
                            }`}
                          >
                            {label}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between gap-3 rounded-xl bg-[var(--color-canvas)] px-3.5 py-3">
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-[var(--color-ink-muted)]">
                      Location &amp; Radius
                    </div>
                    <div className="truncate text-sm font-bold text-[var(--color-ink)]">
                      {session.filters.locationLabel} · {session.filters.radiusMiles || 5} mi
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setLocationModalOpen(true)}
                    className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-[var(--color-border-warm)] bg-white px-3 text-xs font-bold text-[var(--color-brand-ink)] transition hover:bg-[var(--color-brand-soft)]"
                  >
                    <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                    Pick on Map
                  </button>
                </div>
              </div>

              {/* Stacked full-width sliders on mobile for comfortable thumb dragging */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block rounded-xl bg-[var(--color-canvas)] px-3.5 py-3">
                  <div className="flex items-center justify-between text-xs font-semibold text-[var(--color-ink-secondary)]">
                    <span>Deck Size</span>
                    <span className="text-sm font-bold text-[var(--color-brand-ink)]">
                      {session.filters.deckSize} spots
                    </span>
                  </div>
                  <input
                    type="range"
                    min={5}
                    max={20}
                    value={session.filters.deckSize}
                    onChange={(e) =>
                      void updateHostFilters({ deckSize: Number(e.target.value) })
                    }
                    className="wechews-slider mt-1"
                  />
                </label>

                <label className="block rounded-xl bg-[var(--color-canvas)] px-3.5 py-3">
                  <div className="flex items-center justify-between text-xs font-semibold text-[var(--color-ink-secondary)]">
                    <span>Match At</span>
                    <span className="text-sm font-bold text-[var(--color-brand-ink)]">
                      {session.majority} of {members.length}
                    </span>
                  </div>
                  {members.length > 1 ? (
                    <input
                      type="range"
                      min={1}
                      max={members.length}
                      value={session.majority}
                      onChange={(e) => void updateHostFilters({}, Number(e.target.value))}
                      className="wechews-slider mt-1"
                    />
                  ) : (
                    <p className="mt-2.5 text-xs text-[var(--color-ink-muted)]">
                      Adjusts once friends join the room
                    </p>
                  )}
                </label>
              </div>
            </section>
          )}

          {/* Desktop Inline Start CTA */}
          <div className="hidden lg:block">{startActionBlock}</div>
        </div>
      </main>

      {/* Mobile Sticky Bottom Action Bar */}
      <div className="sticky bottom-0 z-20 border-t border-[var(--color-border-warm)] bg-[#FFF7F5]/95 px-4 pb-[max(0.875rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur-xs lg:hidden">
        {startActionBlock}
      </div>

      <ShareRoomModal
        code={session.code}
        inviteToken={session.inviteToken}
        open={shareOpen}
        onClose={() => setShareOpen(false)}
      />

      <ChooseLocationModal
        open={locationModalOpen}
        initialLat={session.filters.latitude ?? 37.7749}
        initialLng={session.filters.longitude ?? -122.4194}
        initialRadiusMiles={session.filters.radiusMiles || 5}
        initialLabel={session.filters.locationLabel || 'San Francisco, CA'}
        onClose={() => setLocationModalOpen(false)}
        onSave={(loc) => {
          void updateHostFilters(loc)
          addToast(`Location set to ${loc.locationLabel} (${loc.radiusMiles} mi)`, 'success')
        }}
      />
    </div>
  )
}
