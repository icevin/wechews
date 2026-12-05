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
    <div className="flex min-h-[100dvh] flex-1 flex-col bg-[#FFF7F5] px-5 pb-8 pt-8 safe-top safe-bottom sm:px-8">
      <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col justify-between">
        <div className="text-center">
          <span className="inline-block rounded-full bg-[#F9E2C2] px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-neutral-800">
            Tiebreaker
          </span>
          <h1 className="mt-2.5 text-3xl font-black text-neutral-900 sm:text-4xl">
            Top 3 Options
          </h1>
          <p className="mt-1.5 text-sm font-medium text-neutral-500">
            {isHost
              ? 'No majority match! Pick a winner for the group or hit Randomize.'
              : `No majority match! Waiting for ${session.members[session.host]?.displayName} to pick from the Top 3.`}
          </p>
        </div>

        {/* 1 col on mobile, 3-column horizontal podium on desktop */}
        <div className="my-8 grid gap-4 md:grid-cols-3">
          {topRestaurants.map(({ restaurant, likes }, idx) => {
            const isSelected = idx === selectedIdx
            return (
              <button
                key={restaurant.id}
                type="button"
                disabled={!isHost}
                onClick={() => setSelectedIdx(idx)}
                className={`flex items-center gap-4 rounded-3xl border-2 p-4 text-left transition md:flex-col md:items-center md:p-6 md:text-center ${
                  isSelected
                    ? 'border-[#F15763] bg-white shadow-xl shadow-[#F15763]/15 md:-translate-y-1'
                    : 'border-transparent bg-white/85 shadow-xs hover:bg-white'
                }`}
              >
                <img
                  src={getAvatarImageUrl(restaurant.imageKey)}
                  alt={restaurant.name}
                  className="h-16 w-16 shrink-0 rounded-2xl bg-[#FFF7F5] object-contain p-2 md:h-24 md:w-24"
                />

                <div className="min-w-0 flex-1 md:w-full">
                  <div className="flex items-center justify-between gap-2 md:justify-center">
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#F15763] px-2.5 py-0.5 text-xs font-bold text-white">
                      <Heart className="h-3 w-3 fill-current" /> {likes}{' '}
                      {likes === 1 ? 'like' : 'likes'}
                    </span>
                    <a
                      href={restaurant.url}
                      target="_blank"
                      rel="noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex items-center gap-0.5 text-xs font-semibold text-neutral-400 hover:text-[#F15763]"
                    >
                      Yelp <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>

                  <h2 className="mt-2 truncate text-base font-bold text-neutral-900 md:text-lg">
                    {restaurant.name}
                  </h2>
                  <div className="mt-1 flex items-center gap-2 md:justify-center">
                    {typeof restaurant.rating === 'number' && restaurant.rating > 0 && (
                      <img
                        src={getStarImageUrl(restaurant.rating)}
                        alt={`${restaurant.rating} stars`}
                        className="h-3.5 object-contain"
                      />
                    )}
                    <span className="truncate text-xs text-neutral-500">
                      {[restaurant.price, restaurant.categories.slice(0, 2).join(', '), `${restaurant.distance} mi`]
                        .filter(Boolean)
                        .join(' • ')}
                    </span>
                  </div>
                </div>
              </button>
            )
          })}
        </div>

        <div className="mx-auto w-full max-w-md">
          {isHost ? (
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                disabled={spinning}
                onClick={handleRandomize}
                className="flex items-center justify-center gap-2 rounded-2xl border-2 border-[#F15763] bg-white py-3.5 text-sm font-bold text-[#F15763] hover:bg-[#FFF0EE] disabled:opacity-50"
              >
                <Dices className="h-4 w-4" /> Randomize
              </button>
              <button
                type="button"
                disabled={spinning}
                onClick={handleConfirm}
                className="flex items-center justify-center gap-2 rounded-2xl bg-[#F15763] py-3.5 text-sm font-bold text-white shadow-md shadow-[#F15763]/30 hover:bg-[#D93E4A] disabled:opacity-50"
              >
                <Check className="h-4 w-4" /> Choose This
              </button>
            </div>
          ) : (
            <div className="rounded-2xl bg-white py-3.5 text-center text-xs font-bold text-neutral-500 shadow-2xs">
              Waiting for host to lock in the pick...
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
