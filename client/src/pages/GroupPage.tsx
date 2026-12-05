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

  return (
    <div className="flex min-h-[100dvh] flex-1 flex-col bg-[#FFF7F5] safe-top safe-bottom">
      {/* Top Banner */}
      <header className="bg-gradient-to-r from-[#F15763] to-[#FF7B6B] text-white shadow-sm">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-5 py-4 sm:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleLeave}
              className="flex items-center gap-1.5 rounded-full bg-white/20 px-3.5 py-1.5 text-xs font-bold backdrop-blur-xs hover:bg-white/30"
            >
              <DoorOpen className="h-3.5 w-3.5" /> Leave
            </button>
            <div>
              <p className="text-[11px] font-medium text-white/80">
                {isHost
                  ? 'Your Dining Room'
                  : `${session.members[session.host]?.displayName}'s Room`}
              </p>
              <div className="flex items-center gap-2">
                <span className="text-xl font-black tracking-widest sm:text-2xl">
                  {formatRoomCode(session.code)}
                </span>
                <span className="rounded-full bg-black/15 px-2.5 py-0.5 text-[11px] font-bold">
                  {members.length} in room · Match at {session.majority}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShareOpen(true)}
            className="flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-bold text-[#F15763] shadow-xs hover:bg-white/90"
          >
            <QrCode className="h-4 w-4" />
            <span className="hidden sm:inline">Share / QR Code</span>
            <span className="sm:hidden">Share / QR</span>
          </button>
        </div>
      </header>

      {/* Responsive 2-Column Workspace on Desktop, Single Column on Mobile */}
      <main className="mx-auto grid w-full max-w-6xl flex-1 gap-6 px-5 py-6 sm:px-8 lg:grid-cols-12">
        {/* Left Column: Inline QR/Share (desktop) + Members */}
        <div className="space-y-6 lg:col-span-5">
          {/* Desktop Inline Invite Card */}
          <section className="hidden rounded-3xl bg-white p-5 shadow-xs ring-1 ring-black/5 lg:block">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-neutral-900">Invite Friends</h2>
                <p className="text-xs text-neutral-500">Scan QR, share link, or type code</p>
              </div>
              <Share2 className="h-4 w-4 text-[#F15763]" />
            </div>

            <div className="mt-4 flex items-center gap-5">
              <div className="shrink-0 rounded-2xl border border-neutral-100 bg-[#FFF7F5] p-3">
                <QRCodeSVG value={shareUrl} size={124} bgColor="#FFF7F5" fgColor="#1A1A1A" />
              </div>
              <div className="min-w-0 flex-1 space-y-2.5">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                    Room Code
                  </div>
                  <div className="text-2xl font-black tracking-widest text-neutral-900">
                    {formatRoomCode(session.code)}
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => copyText(session.code, 'Room code')}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-neutral-100 py-2 text-xs font-bold text-neutral-700 hover:bg-neutral-200"
                  >
                    <Copy className="h-3.5 w-3.5" /> Code
                  </button>
                  <button
                    type="button"
                    onClick={() => copyText(shareUrl, 'Invite link')}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#FFF0EE] py-2 text-xs font-bold text-[#F15763] hover:bg-[#FFE2DE]"
                  >
                    <Link2 className="h-3.5 w-3.5" /> Link
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* Members */}
          <section className="rounded-3xl bg-white p-5 shadow-xs ring-1 ring-black/5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-bold text-neutral-900">
                Members ({members.length})
              </h2>
              {isHost && (isMockRestaurantsEnabled() || !isFirebaseEnabled()) && (
                <button
                  type="button"
                  onClick={() => void addBotFriend()}
                  className="flex items-center gap-1.5 rounded-full bg-[#FFF0EE] px-3 py-1.5 text-xs font-bold text-[#F15763] transition hover:bg-[#FFE2DE]"
                >
                  <Bot className="h-3.5 w-3.5" /> Add Bot Friend
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-2">
              {members.map((m) => (
                <div
                  key={m.id}
                  className="relative flex items-center gap-3 rounded-2xl border border-neutral-100 bg-[#FFF7F5]/60 p-3"
                >
                  <img
                    src={getAvatarImageUrl(m.avatarKey)}
                    alt={m.displayName}
                    className="h-10 w-10 shrink-0 rounded-full bg-white object-contain p-1 shadow-2xs"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1">
                      {m.id === session.host && (
                        <Crown className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                      )}
                      <span className="truncate text-xs font-bold text-neutral-900">
                        {m.displayName}
                      </span>
                    </div>
                    <span
                      className={`mt-0.5 inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        m.filtersSubmitted || m.id === session.host
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-amber-50 text-amber-700'
                      }`}
                    >
                      {m.filtersSubmitted || m.id === session.host ? (
                        <>
                          <Check className="h-2.5 w-2.5" /> Ready
                        </>
                      ) : (
                        'Picking...'
                      )}
                    </span>
                  </div>

                  {isHost && m.id !== auth.user.id && (
                    <button
                      type="button"
                      onClick={() => void kickMember(m.id)}
                      className="rounded-full p-1 text-neutral-300 hover:bg-red-50 hover:text-red-500"
                      title={`Remove ${m.displayName}`}
                    >
                      <UserX className="h-4 w-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Right Column: Cuisines + Host Settings + Start CTA */}
        <div className="space-y-6 lg:col-span-7">
          {/* Cuisine Preferences */}
          <section className="rounded-3xl bg-white p-5 shadow-xs ring-1 ring-black/5">
            <div className="mb-3.5 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-neutral-900">What are you craving?</h2>
                <p className="text-xs text-neutral-500">
                  Optional — leave blank to include all cuisines
                </p>
              </div>
              {session.filters.categories.length > 0 && (
                <span className="rounded-full bg-[#FFF0EE] px-3 py-1 text-xs font-bold text-[#F15763]">
                  {session.filters.categories.length} group picks
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-3 xl:grid-cols-4">
              {CUISINE_CATEGORIES.map((cat) => {
                const selected =
                  selectedCuisines.includes(cat) || session.filters.categories.includes(cat)
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => toggleCuisine(cat)}
                    className={`flex items-center gap-2.5 rounded-2xl border p-2.5 text-left transition ${
                      selected
                        ? 'border-[#F15763] bg-[#FFF0EE] text-[#F15763]'
                        : 'border-neutral-100 bg-neutral-50/70 text-neutral-700 hover:bg-neutral-100'
                    }`}
                  >
                    <img
                      src={getCuisineThumbUrl(cat)}
                      alt={cat}
                      className="h-9 w-9 shrink-0 rounded-xl bg-white object-contain p-1 shadow-2xs"
                    />
                    <span className="truncate text-xs font-bold">{cat}</span>
                  </button>
                )
              })}
            </div>

            {!isHost && (
              <button
                type="button"
                onClick={handleSubmitPreferences}
                className="mt-4 w-full rounded-2xl bg-neutral-900 py-3 text-xs font-bold text-white hover:bg-neutral-800"
              >
                {me?.filtersSubmitted ? 'Update My Preferences' : 'Submit My Preferences'}
              </button>
            )}
          </section>

          {/* Host Settings */}
          {isHost && (
            <section className="space-y-4 rounded-3xl bg-white p-5 shadow-xs ring-1 ring-black/5">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="h-4 w-4 text-[#F15763]" />
                <h2 className="text-base font-bold text-neutral-900">Room Settings</h2>
              </div>

              <div className={`grid gap-4 ${isMockRestaurantsEnabled() ? 'sm:grid-cols-2' : ''}`}>
                {isMockRestaurantsEnabled() && (
                  <div>
                    <div className="mb-1.5 text-xs font-semibold text-neutral-600">Price Range</div>
                    <div className="grid grid-cols-4 gap-2">
                      {PRICE_OPTIONS.map(({ level, label }) => {
                        const active = session.filters.price.includes(level)
                        return (
                          <button
                            key={level}
                            type="button"
                            onClick={() => togglePrice(level)}
                            className={`rounded-xl border py-2 text-xs font-bold transition ${
                              active
                                ? 'border-[#F15763] bg-[#F15763] text-white'
                                : 'border-neutral-200 bg-neutral-50 text-neutral-700 hover:bg-neutral-100'
                            }`}
                          >
                            {label}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 rounded-2xl bg-neutral-50 px-4 py-3">
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold text-neutral-400">
                      Location &amp; Radius
                    </div>
                    <div className="truncate text-xs font-bold text-neutral-800">
                      {session.filters.locationLabel} · {session.filters.radiusMiles || 5} mi
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setLocationModalOpen(true)}
                    className="flex shrink-0 items-center gap-1 rounded-xl bg-white px-3 py-1.5 text-xs font-bold text-[#F15763] shadow-2xs ring-1 ring-[#F15763]/20 hover:bg-[#FFF0EE]"
                  >
                    <MapPin className="h-3.5 w-3.5" />
                    Pick on Map
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <label className="block rounded-2xl bg-neutral-50 p-3.5">
                  <div className="flex justify-between text-xs font-semibold text-neutral-600">
                    <span>Deck Size</span>
                    <span className="font-bold text-[#F15763]">{session.filters.deckSize}</span>
                  </div>
                  <input
                    type="range"
                    min={5}
                    max={20}
                    value={session.filters.deckSize}
                    onChange={(e) =>
                      void updateHostFilters({ deckSize: Number(e.target.value) })
                    }
                    className="mt-2 w-full accent-[#F15763]"
                  />
                </label>

                <label className="block rounded-2xl bg-neutral-50 p-3.5">
                  <div className="flex justify-between text-xs font-semibold text-neutral-600">
                    <span>Match At</span>
                    <span className="font-bold text-[#F15763]">
                      {session.majority}/{members.length}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={Math.max(1, members.length)}
                    value={session.majority}
                    onChange={(e) => void updateHostFilters({}, Number(e.target.value))}
                    className="mt-2 w-full accent-[#F15763]"
                  />
                </label>
              </div>
            </section>
          )}

          {/* Start CTA */}
          <div>
            {isHost ? (
              <button
                type="button"
                disabled={starting}
                onClick={handleStart}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#F15763] py-4 text-base font-bold text-white shadow-lg shadow-[#F15763]/30 transition hover:bg-[#D93E4A] active:scale-[0.99] disabled:opacity-70"
              >
                {starting ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin" />
                    Finding spots near {session.filters.locationLabel}...
                  </>
                ) : (
                  <>
                    <Play className="h-5 w-5 fill-current" />
                    Start Swiping ({session.filters.deckSize} spots)
                  </>
                )}
              </button>
            ) : (
              <div className="rounded-2xl bg-white py-4 text-center text-sm font-bold text-neutral-500 shadow-xs ring-1 ring-black/5">
                Waiting for {session.members[session.host]?.displayName} to start the round...
              </div>
            )}
          </div>
        </div>
      </main>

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
