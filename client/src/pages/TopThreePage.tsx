import { Check, Dices, ExternalLink, Heart } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { chooseWinner, fetchCurrentRoom } from '../services/roomClient'
import { useAppStore } from '../store/useAppStore'
import { getAvatarImageUrl, getStarImageUrl } from '../utils/assets'

export function TopThreePage() {
  const navigate = useNavigate()
  const auth = useAppStore((s) => s.auth)
  const session = useAppStore((s) => s.session)

  const [selectedIdx, setSelectedIdx] = useState(0)
  const [spinning, setSpinning] = useState(false)

  useEffect(() => {
    if (!session) {
      navigate('/', { replace: true })
      return
    }
    if (session.phase === 'match') {
      navigate(`/match/${session.code}`, { replace: true })
    }
  }, [session, navigate])

  useEffect(() => {
    if (!session?.code || !auth || session.host === auth.user.id) return
    const timer = setInterval(() => {
      void fetchCurrentRoom(session.code)
    }, 2500)
    return () => clearInterval(timer)
  }, [session?.code, session?.host, auth])

  const topRestaurants = useMemo(() => {
    if (!session?.top3) return []
    return session.top3.choices
      .map((id, idx) => {
        const res = session.resInfo.find((r) => r.id === id)
        if (!res) return null
        return { restaurant: res, likes: session.top3!.likes[idx] ?? 0 }
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
  }, [session])

  if (!session || !auth) return null
  const isHost = session.host === auth.user.id

  const handleRandomize = () => {
    if (!isHost || topRestaurants.length === 0 || spinning) return
    setSpinning(true)
    let ticks = 0
    const interval = setInterval(() => {
      ticks++
      setSelectedIdx(Math.floor(Math.random() * topRestaurants.length))
      if (ticks >= 10) {
        clearInterval(interval)
        setSpinning(false)
      }
    }, 90)
  }

  const handleConfirm = () => {
    if (!isHost) return
    void chooseWinner(selectedIdx)
  }

  return (
    <div className="flex min-h-[100dvh] flex-1 flex-col bg-[var(--color-canvas)] px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1.75rem,env(safe-area-inset-top))] sm:px-8 sm:py-10">
      <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col justify-between gap-6">
        <header className="text-center">
          <h1 className="text-3xl font-black tracking-[-0.02em] text-[var(--color-ink)] sm:text-4xl">
            Top 3 Options
          </h1>
          <p className="mx-auto mt-2 max-w-md text-sm font-medium leading-relaxed text-[var(--color-ink-secondary)]">
            {isHost
              ? 'Tiebreaker — no majority match. Pick a winner for the group or hit Randomize.'
              : `Tiebreaker — waiting for ${session.members[session.host]?.displayName} to pick from the Top 3.`}
          </p>
        </header>

        {/* 1 col on mobile, 3-column horizontal podium on desktop */}
        <div
          role={isHost ? 'radiogroup' : undefined}
          aria-label="Top 3 restaurant choices"
          className="grid gap-3.5 md:grid-cols-3 md:gap-4"
        >
          {topRestaurants.map(({ restaurant, likes }, idx) => {
            const isSelected = idx === selectedIdx
            return (
              <div
                key={restaurant.id}
                className={`relative flex flex-col rounded-2xl border-2 bg-white transition ${
                  isSelected
                    ? 'border-[var(--color-brand)] shadow-md shadow-[#F15763]/12 md:-translate-y-1'
                    : 'border-[var(--color-border-warm)] hover:border-[#DFCBC6]'
                }`}
              >
                <button
                  type="button"
                  role={isHost ? 'radio' : undefined}
                  aria-checked={isHost ? isSelected : undefined}
                  disabled={!isHost}
                  onClick={() => setSelectedIdx(idx)}
                  className="flex flex-1 items-center gap-4 p-4 text-left disabled:cursor-default md:flex-col md:items-center md:p-6 md:pb-4 md:text-center"
                >
                  <img
                    src={getAvatarImageUrl(restaurant.imageKey)}
                    alt={restaurant.name}
                    className="h-16 w-16 shrink-0 rounded-xl bg-[var(--color-canvas)] object-contain p-2 md:h-24 md:w-24"
                  />

                  <div className="min-w-0 flex-1 md:w-full">
                    <div className="flex items-center justify-between gap-2 md:justify-center">
                      <span className="inline-flex items-center gap-1 rounded-full bg-[var(--color-brand)] px-2.5 py-0.5 text-xs font-bold text-white">
                        <Heart className="h-3 w-3 fill-current" aria-hidden="true" /> {likes}{' '}
                        {likes === 1 ? 'like' : 'likes'}
                      </span>
                      {isSelected && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--color-brand-soft)] px-2 py-0.5 text-xs font-bold text-[var(--color-brand-ink)]">
                          <Check className="h-3 w-3" aria-hidden="true" /> Picked
                        </span>
                      )}
                    </div>

                    <h2 className="mt-2 line-clamp-2 text-base font-bold leading-snug text-[var(--color-ink)] md:text-lg">
                      {restaurant.name}
                    </h2>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 md:justify-center">
                      {typeof restaurant.rating === 'number' && restaurant.rating > 0 && (
                        <img
                          src={getStarImageUrl(restaurant.rating)}
                          alt={`${restaurant.rating} stars`}
                          className="h-3.5 object-contain"
                        />
                      )}
                      <span className="text-xs font-medium text-[var(--color-ink-secondary)]">
                        {[
                          restaurant.price,
                          restaurant.categories.slice(0, 2).join(', '),
                          `${restaurant.distance} mi`,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </div>
                  </div>
                </button>

                <div className="border-t border-[#F5EAE7] px-4 py-2 text-right md:text-center">
                  <a
                    href={restaurant.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-[32px] items-center gap-1 text-xs font-bold text-[var(--color-ink-secondary)] transition hover:text-[var(--color-brand-ink)]"
                  >
                    View on Yelp <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                </div>
              </div>
            )
          })}
        </div>

        <div className="mx-auto w-full max-w-md pt-2">
          {isHost ? (
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                disabled={spinning}
                onClick={handleRandomize}
                className="flex min-h-[50px] items-center justify-center gap-2 rounded-2xl border-2 border-[var(--color-brand)] bg-white px-4 text-sm font-bold text-[var(--color-brand-ink)] transition hover:bg-[var(--color-brand-soft)] active:scale-[0.98] disabled:opacity-50"
              >
                <Dices className="h-4 w-4" aria-hidden="true" /> Randomize
              </button>
              <button
                type="button"
                disabled={spinning}
                onClick={handleConfirm}
                className="flex min-h-[50px] items-center justify-center gap-2 rounded-2xl bg-[var(--color-brand)] px-4 text-sm font-bold text-white shadow-md shadow-[#F15763]/25 transition hover:bg-[var(--color-brand-dark)] active:scale-[0.98] disabled:opacity-50"
              >
                <Check className="h-4 w-4" aria-hidden="true" /> Choose This
              </button>
            </div>
          ) : (
            <div className="rounded-2xl border border-[var(--color-border-warm)] bg-white px-4 py-3.5 text-center text-sm font-bold text-[var(--color-ink-secondary)]">
              Waiting for host to lock in the pick...
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
