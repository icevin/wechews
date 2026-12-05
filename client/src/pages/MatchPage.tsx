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
    <div className="flex min-h-[100dvh] flex-1 flex-col justify-center bg-[#FFF7F5] px-5 py-8 safe-top safe-bottom sm:px-8">
      <div className="mx-auto w-full max-w-5xl">
        {/* Header */}
        <motion.div
          initial={{ scale: 0.9, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="mb-6 flex items-center justify-center gap-2.5 text-center"
        >
          <h1 className="text-3xl font-black text-neutral-900 sm:text-4xl">WeChews you!</h1>
          <Heart className="h-8 w-8 fill-[#F15763] text-[#F15763]" />
        </motion.div>

        {/* Responsive 2-column desktop celebration layout */}
        <motion.div
          initial={{ y: 16, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.1 }}
          className="grid gap-6 overflow-hidden rounded-3xl bg-white p-5 shadow-xl shadow-[#F15763]/10 ring-1 ring-black/5 sm:p-6 lg:grid-cols-2"
        >
          {/* Left: Winner Card & Actions */}
          <div className="flex flex-col justify-between gap-5">
            <div
              className="relative flex h-56 flex-col justify-end overflow-hidden rounded-2xl bg-cover bg-center p-5 text-white shadow-md sm:h-64"
              style={{ backgroundImage: `url('${getMatchCardImageUrl(winner.imageKey)}')` }}
            >
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
              <div className="relative z-10">
                <h2 className="truncate text-2xl font-black drop-shadow-xs sm:text-3xl">
                  {winner.name}
                </h2>
                {typeof winner.rating === 'number' && winner.rating > 0 && (
                  <div className="mt-1.5 flex items-center gap-2">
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
                <div className="mt-1.5 flex items-center gap-1.5 text-sm font-semibold text-white/95">
                  {winner.price && (
                    <>
                      <span>{winner.price}</span>
                      <span>•</span>
                    </>
                  )}
                  <span>{winner.categories.slice(0, 2).join(', ')}</span>
                </div>
                <div className="mt-1.5 flex items-center gap-1 text-xs text-white/90">
                  <MapPin className="h-3.5 w-3.5 text-[#F15763]" />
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
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#F15763] py-3.5 text-sm font-bold text-white shadow-md shadow-[#F15763]/30 hover:bg-[#D93E4A]"
              >
                Search on Yelp <ExternalLink className="h-4 w-4" />
              </a>

              {winner.website && (
                <a
                  href={winner.website}
                  target="_blank"
                  rel="noreferrer"
                  className="flex w-full items-center justify-center gap-2 rounded-2xl border border-neutral-200 bg-neutral-50 py-3 text-sm font-bold text-neutral-800 hover:bg-neutral-100"
                >
                  Visit Website <ExternalLink className="h-4 w-4" />
                </a>
              )}

              {winner.phone && (
                <a
                  href={`tel:${winner.phone}`}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-[#F15763] py-3 text-sm font-bold text-[#F15763] hover:bg-[#FFF0EE]"
                >
                  <Phone className="h-4 w-4" /> Call {winner.phone}
                </a>
              )}

              <button
                type="button"
                onClick={handleExit}
                className="w-full py-2.5 text-center text-sm font-bold text-neutral-400 hover:text-neutral-700"
              >
                Exit Round
              </button>
            </div>
          </div>

          {/* Right: Interactive Map */}
          <div className="min-h-[240px] lg:min-h-[400px]">
            <RestaurantMap
              latitude={winner.latitude}
              longitude={winner.longitude}
              name={winner.name}
              address={winner.address}
              className="h-60 rounded-2xl border border-neutral-200 lg:h-full"
            />
          </div>
        </motion.div>
      </div>
    </div>
  )
}
