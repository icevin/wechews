import { ExternalLink, Heart, MapPin, Phone } from 'lucide-react'
import { motion } from 'motion/react'
import { useEffect } from 'react'
import { useNavigate } from 'react-router'
import { RestaurantMap } from '../components/RestaurantMap'
import { leaveRoom } from '../services/roomClient'
import { useAppStore } from '../store/useAppStore'
import { getMatchCardImageUrl, getStarImageUrl } from '../utils/assets'

export function MatchPage() {
  const navigate = useNavigate()
  const session = useAppStore((s) => s.session)

  useEffect(() => {
    if (!session) {
      navigate('/', { replace: true })
    }
  }, [session, navigate])

  if (!session) return null

  const winner = session.resInfo.find((r) => r.id === session.matchId) ?? session.resInfo[0]
  if (!winner) return null

  const handleExit = async () => {
    await leaveRoom()
    navigate('/', { replace: true })
  }

  return (
    <div className="flex min-h-[100dvh] flex-1 flex-col justify-center bg-[var(--color-canvas)] px-4 pb-[max(2rem,env(safe-area-inset-bottom))] pt-[max(1.75rem,env(safe-area-inset-top))] sm:px-8 sm:py-10">
      <div className="mx-auto w-full max-w-5xl">
        {/* Header */}
        <motion.div
          initial={{ scale: 0.94, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
          className="mb-5 flex items-center justify-center gap-2.5 text-center sm:mb-6"
        >
          <h1 className="text-3xl font-black tracking-[-0.02em] text-[var(--color-ink)] sm:text-4xl">
            WeChews you!
          </h1>
          <Heart className="h-7 w-7 fill-[var(--color-brand)] text-[var(--color-brand)] sm:h-8 sm:w-8" aria-hidden="true" />
        </motion.div>

        {/* Responsive 2-column desktop celebration layout */}
        <motion.div
          initial={{ y: 12, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.24, delay: 0.06, ease: [0.22, 1, 0.36, 1] }}
          className="grid gap-5 overflow-hidden rounded-2xl border border-[var(--color-border-warm)] bg-white p-4 shadow-sm sm:gap-6 sm:p-6 lg:grid-cols-2"
        >
          {/* Left: Winner Card & Actions */}
          <div className="flex flex-col justify-between gap-5">
            <div
              className="relative flex min-h-[224px] flex-col justify-end overflow-hidden rounded-xl bg-cover bg-center p-5 text-white sm:min-h-[256px]"
              style={{ backgroundImage: `url('${getMatchCardImageUrl(winner.imageKey)}')` }}
            >
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent" />
              <div className="relative z-10">
                <h2 className="line-clamp-2 text-2xl font-black leading-tight drop-shadow-xs sm:text-3xl">
                  {winner.name}
                </h2>
                {typeof winner.rating === 'number' && winner.rating > 0 && (
                  <div className="mt-2 flex items-center gap-2">
                    <img
                      src={getStarImageUrl(winner.rating)}
                      alt={`${winner.rating} stars`}
                      className="h-4 object-contain"
                    />
                    {typeof winner.reviewCount === 'number' && winner.reviewCount > 0 && (
                      <span className="text-xs font-semibold text-white/90">
                        {winner.reviewCount.toLocaleString()} reviews
                      </span>
                    )}
                  </div>
                )}
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-sm font-semibold text-white/95">
                  {winner.price && (
                    <>
                      <span>{winner.price}</span>
                      <span aria-hidden="true">·</span>
                    </>
                  )}
                  <span>{winner.categories.slice(0, 2).join(', ')}</span>
                </div>
                <div className="mt-2 flex items-start gap-1.5 text-xs leading-snug text-white/90">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#FF7B6B]" aria-hidden="true" />
                  <span>
                    {winner.distance} miles away — {winner.address}
                  </span>
                </div>
              </div>
            </div>

            <div className="space-y-2.5">
              <a
                href={winner.url}
                target="_blank"
                rel="noreferrer"
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--color-brand)] px-4 text-sm font-bold text-white shadow-sm shadow-[#F15763]/25 transition hover:bg-[var(--color-brand-dark)] active:scale-[0.99]"
              >
                Search on Yelp <ExternalLink className="h-4 w-4" aria-hidden="true" />
              </a>

              {winner.website && (
                <a
                  href={winner.website}
                  target="_blank"
                  rel="noreferrer"
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-[var(--color-border-warm)] bg-[var(--color-canvas)] px-4 text-sm font-bold text-[var(--color-ink)] transition hover:bg-[var(--color-surface-subtle)] active:scale-[0.99]"
                >
                  Visit Website <ExternalLink className="h-4 w-4" aria-hidden="true" />
                </a>
              )}

              {winner.phone && (
                <a
                  href={`tel:${winner.phone}`}
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border-2 border-[var(--color-brand)] px-4 text-sm font-bold text-[var(--color-brand-ink)] transition hover:bg-[var(--color-brand-soft)] active:scale-[0.99]"
                >
                  <Phone className="h-4 w-4" aria-hidden="true" /> Call {winner.phone}
                </a>
              )}

              <button
                type="button"
                onClick={handleExit}
                className="flex min-h-[44px] w-full items-center justify-center rounded-xl text-sm font-bold text-[var(--color-ink-secondary)] transition hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-ink)]"
              >
                Exit Round
              </button>
            </div>
          </div>

          {/* Right: Interactive Map */}
          <div className="min-h-[240px] lg:min-h-[380px]">
            <RestaurantMap
              latitude={winner.latitude}
              longitude={winner.longitude}
              name={winner.name}
              address={winner.address}
              className="h-64 rounded-xl border border-[var(--color-border-warm)] sm:h-72 lg:h-full"
            />
          </div>
        </motion.div>
      </div>
    </div>
  )
}
