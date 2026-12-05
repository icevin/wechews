import type { Restaurant } from '@wechews/shared'
import { DoorOpen, ExternalLink, Heart, MapPin, QrCode, Utensils, X } from 'lucide-react'
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useTransform,
  type PanInfo,
} from 'motion/react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { ShareRoomModal } from '../components/ShareRoomModal'
import { dislikeRestaurant, finishSwiping, leaveRoom, likeRestaurant } from '../services/roomClient'
import { useAppStore } from '../store/useAppStore'
import { getCardImageUrl, getStarImageUrl } from '../utils/assets'

function formatTransactions(txs: Restaurant['transactions']): string {
  return txs
    .map((t) =>
      t === 'restaurant_reservation' ? 'Reservation' : t.charAt(0).toUpperCase() + t.slice(1),
    )
    .join(' · ')
}

interface SwipeCardProps {
  restaurant: Restaurant
  isTop: boolean
  stackOffset: number
  exitDir: 'left' | 'right' | null
  onSwipe: (dir: 'left' | 'right') => void
}

function SwipeCard({ restaurant, isTop, stackOffset, exitDir, onSwipe }: SwipeCardProps) {
  const x = useMotionValue(0)
  const rotate = useTransform(x, [-220, 220], [-16, 16])
  const likeOpacity = useTransform(x, [30, 120], [0, 1])
  const nopeOpacity = useTransform(x, [-120, -30], [1, 0])

  const handleDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (info.offset.x > 100 || info.velocity.x > 500) {
      onSwipe('right')
    } else if (info.offset.x < -100 || info.velocity.x < -500) {
      onSwipe('left')
    }
  }

  return (
    <motion.div
      style={{
        x: isTop ? x : 0,
        rotate: isTop ? rotate : 0,
        zIndex: 10 - stackOffset,
      }}
      initial={{ scale: 0.94, y: 18, opacity: 0.7 }}
      animate={{
        scale: 1 - stackOffset * 0.04,
        y: stackOffset * 10,
        opacity: 1 - stackOffset * 0.12,
      }}
      exit={{
        x: exitDir === 'right' ? 420 : -420,
        rotate: exitDir === 'right' ? 20 : -20,
        opacity: 0,
        transition: { duration: 0.25 },
      }}
      drag={isTop ? 'x' : false}
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={0.85}
      onDragEnd={isTop ? handleDragEnd : undefined}
      whileTap={isTop ? { cursor: 'grabbing' } : undefined}
      className="absolute inset-0 cursor-grab select-none overflow-hidden rounded-[28px] bg-neutral-900 shadow-xl"
    >
      {/* Background illustration */}
      <img
        src={getCardImageUrl(restaurant.imageKey)}
        alt={restaurant.name}
        draggable={false}
        className="h-full w-full object-cover"
      />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-black/15" />

      {/* LIKE / NOPE Stamps */}
      {isTop && (
        <>
          <motion.div
            style={{ opacity: likeOpacity }}
            className="pointer-events-none absolute left-6 top-8 -rotate-12 rounded-xl border-4 border-emerald-400 bg-emerald-500/20 px-4 py-1 text-2xl font-black tracking-widest text-emerald-300 backdrop-blur-xs"
          >
            YUM!
          </motion.div>
          <motion.div
            style={{ opacity: nopeOpacity }}
            className="pointer-events-none absolute right-6 top-8 rotate-12 rounded-xl border-4 border-rose-400 bg-rose-500/20 px-4 py-1 text-2xl font-black tracking-widest text-rose-300 backdrop-blur-xs"
          >
            PASS
          </motion.div>
        </>
      )}

      {/* Yelp external link */}
      <a
        href={restaurant.url}
        target="_blank"
        rel="noreferrer"
        onClick={(e) => e.stopPropagation()}
        className="absolute right-4 top-4 flex items-center gap-1 rounded-full bg-black/45 px-3 py-1.5 text-xs font-bold text-white backdrop-blur-xs hover:bg-black/65"
      >
        Yelp <ExternalLink className="h-3 w-3" />
      </a>

      {/* Restaurant Details */}
      <div className="absolute inset-x-0 bottom-0 p-5 text-white">
        <h2 className="text-2xl font-black leading-tight drop-shadow-xs">{restaurant.name}</h2>

        {typeof restaurant.rating === 'number' && restaurant.rating > 0 && (
          <div className="mt-2 flex items-center gap-2">
            <img
              src={getStarImageUrl(restaurant.rating)}
              alt={`${restaurant.rating} stars`}
              className="h-4 object-contain"
            />
            {typeof restaurant.reviewCount === 'number' && restaurant.reviewCount > 0 && (
              <span className="text-xs font-semibold text-white/90">
                {restaurant.reviewCount.toLocaleString()} reviews
              </span>
            )}
          </div>
        )}

        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-sm font-semibold text-white/95">
          {restaurant.price && (
            <>
              <span className="rounded-md bg-white/20 px-2 py-0.5 text-xs font-bold">
                {restaurant.price}
              </span>
              <span>•</span>
            </>
          )}
          <span>{restaurant.categories.slice(0, 2).join(', ')}</span>
        </div>

        <div className="mt-2.5 flex items-center gap-1.5 text-xs font-medium text-white/85">
          <MapPin className="h-3.5 w-3.5 shrink-0 text-[#F15763]" />
          <span className="truncate">
            {restaurant.distance} mi away — {restaurant.address || restaurant.city}
          </span>
        </div>

        {restaurant.transactions.length > 0 && (
          <div className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-white/85">
            <Utensils className="h-3.5 w-3.5 shrink-0 text-[#F9E2C2]" />
            <span>{formatTransactions(restaurant.transactions)}</span>
          </div>
        )}

        {restaurant.openingHours && (
          <p className="mt-1 truncate text-[11px] text-white/75">
            Hours: {restaurant.openingHours}
          </p>
        )}
      </div>
    </motion.div>
  )
}

export function RoundPage() {
  const navigate = useNavigate()
  const auth = useAppStore((s) => s.auth)
  const session = useAppStore((s) => s.session)

  const initialIndex = useMemo(() => {
    if (!session || !auth) return 0
    const lastId = session.members[auth.user.id]?.lastCardId
    if (!lastId) return 0
    const found = session.resInfo.findIndex((r) => r.id === lastId)
    return found >= 0 ? found + 1 : 0
  }, [session, auth])

  const [index, setIndex] = useState(initialIndex)
  const [exitDir, setExitDir] = useState<'left' | 'right' | null>(null)
  const [confirmLeave, setConfirmLeave] = useState(false)
  const [shareOpen, setShareOpen] = useState(false)

  useEffect(() => {
    if (!session) {
      navigate('/', { replace: true })
      return
    }
    if (session.phase === 'match') {
      navigate(`/match/${session.code}`, { replace: true })
    } else if (session.phase === 'top3') {
      navigate(`/top3/${session.code}`, { replace: true })
    } else if (auth && session.finished.includes(auth.user.id)) {
      navigate(`/loading/${session.code}`, { replace: true })
    }
  }, [session, auth, navigate])

  const handleSwipe = useCallback(
    (dir: 'left' | 'right') => {
      if (!session || index >= session.resInfo.length) return
      const card = session.resInfo[index]
      setExitDir(dir)

      const nextIndex = index + 1
      setIndex(nextIndex)

      const action = dir === 'right' ? likeRestaurant(card.id) : dislikeRestaurant(card.id)
      void action.then((updated) => {
        if (updated && updated.phase !== 'round') return
        if (nextIndex >= session.resInfo.length) {
          void finishSwiping()
          navigate(`/loading/${session.code}`, { replace: true })
        }
      })
    },
    [session, index, navigate],
  )

  // Desktop keyboard shortcuts (ArrowLeft / ArrowRight)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (confirmLeave) return
      if (e.key === 'ArrowLeft') handleSwipe('left')
      else if (e.key === 'ArrowRight') handleSwipe('right')
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [handleSwipe, confirmLeave])

  if (!session) return null

  const total = session.resInfo.length
  const visibleCards = session.resInfo.slice(index, index + 3)

  const handleLeave = async () => {
    await leaveRoom()
    navigate('/', { replace: true })
  }

  return (
    <div className="relative flex min-h-[100dvh] flex-1 flex-col bg-[#FFF7F5] px-5 pb-8 pt-5 safe-top safe-bottom">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-black text-neutral-900">Get chews-ing!</h1>
            <p className="text-xs font-semibold text-neutral-500">
              Restaurant {Math.min(index + 1, total)} / {total}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShareOpen(true)}
              className="flex items-center gap-1 rounded-full bg-white px-3.5 py-1.5 text-xs font-bold text-[#F15763] shadow-2xs ring-1 ring-[#F15763]/20 hover:bg-[#FFF0EE]"
            >
              <QrCode className="h-3.5 w-3.5" /> Share
            </button>
            <button
              type="button"
              onClick={() => setConfirmLeave(true)}
              className="flex items-center gap-1 rounded-full bg-white px-3.5 py-1.5 text-xs font-bold text-neutral-600 shadow-2xs ring-1 ring-black/5 hover:bg-neutral-100"
            >
              <DoorOpen className="h-3.5 w-3.5" /> Leave
            </button>
          </div>
        </div>

        {/* Progress bar */}
        <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-neutral-200">
          <div
            className="h-full rounded-full bg-[#F15763] transition-all duration-300"
            style={{ width: `${Math.min(100, (index / Math.max(1, total)) * 100)}%` }}
          />
        </div>

        {/* Card Stack */}
        <div className="relative my-6 min-h-[440px] flex-1 sm:min-h-[500px] sm:max-h-[560px]">
          <AnimatePresence>
            {visibleCards
              .slice()
              .reverse()
              .map((card) => {
                const offset = visibleCards.findIndex((c) => c.id === card.id)
                return (
                  <SwipeCard
                    key={card.id}
                    restaurant={card}
                    isTop={offset === 0}
                    stackOffset={offset}
                    exitDir={exitDir}
                    onSwipe={handleSwipe}
                  />
                )
              })}
          </AnimatePresence>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center justify-center gap-8">
          <button
            type="button"
            onClick={() => handleSwipe('left')}
            disabled={index >= total}
            aria-label="Pass"
            className="flex h-16 w-16 items-center justify-center rounded-full bg-white text-rose-500 shadow-lg ring-1 ring-black/5 transition hover:scale-105 hover:bg-rose-50 active:scale-95 disabled:opacity-40"
          >
            <X className="h-8 w-8 stroke-[2.8]" />
          </button>
          <button
            type="button"
            onClick={() => handleSwipe('right')}
            disabled={index >= total}
            aria-label="Like"
            className="flex h-16 w-16 items-center justify-center rounded-full bg-[#F15763] text-white shadow-lg shadow-[#F15763]/35 transition hover:scale-105 hover:bg-[#D93E4A] active:scale-95 disabled:opacity-40"
          >
            <Heart className="h-8 w-8 fill-current" />
          </button>
        </div>

        <p className="mt-3 text-center text-xs font-medium text-neutral-400">
          Drag card or use ← / → arrow keys
        </p>
      </div>

      {/* Confirm Leave Modal */}
      {confirmLeave && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-6 backdrop-blur-xs"
          onClick={() => setConfirmLeave(false)}
        >
          <div
            className="w-full max-w-xs rounded-3xl bg-white p-6 text-center shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-bold text-neutral-900">Leave Round?</h3>
            <p className="mt-1 text-xs text-neutral-500">
              Your friends will keep swiping without you.
            </p>
            <div className="mt-5 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmLeave(false)}
                className="rounded-2xl border border-neutral-200 py-2.5 text-xs font-bold text-neutral-700 hover:bg-neutral-50"
              >
                Stay
              </button>
              <button
                type="button"
                onClick={handleLeave}
                className="rounded-2xl bg-[#F15763] py-2.5 text-xs font-bold text-white hover:bg-[#D93E4A]"
              >
                Leave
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
