import {
  AVATAR_KEYS,
  queryMockRestaurants,
  type AuthUser,
  type CuisineCategory,
  type SessionFilters,
  type SessionState,
  type TopThreeResult,
} from '@wechews/shared'
import {
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  runTransaction,
  setDoc,
  Timestamp,
  type Unsubscribe,
} from 'firebase/firestore'
import { useAppStore } from '../store/useAppStore'
import { getFirebaseServices } from './firebase'

const BOT_NAMES = ['Mochi Bot', 'Boba Bot', 'Taco Bot', 'Ramen Bot', 'Waffle Bot']
const ROOM_TTL_MS = 24 * 60 * 60 * 1000 // 24 hours for Firestore TTL policy

let activeUnsub: Unsubscribe | null = null
let activeCode: string | null = null

function computeTop3(restaurants: Record<string, number>): TopThreeResult {
  const entries = Object.entries(restaurants).sort((a, b) => b[1] - a[1])
  const top = entries.slice(0, 3)
  return {
    choices: top.map(([id]) => id),
    likes: top.map(([, count]) => count),
  }
}

function randomSixDigitCode(): string {
  return String(Math.floor(100000 + Math.random() * 900000))
}

function getCurrentUser(): AuthUser {
  const user = useAppStore.getState().auth?.user
  if (!user) throw new Error('Please sign in first.')
  return user
}

function getDb() {
  const services = getFirebaseServices()
  if (!services) throw new Error('Firebase is not configured.')
  return services.db
}

export function unsubscribeFirebaseRoom(): void {
  if (activeUnsub) {
    activeUnsub()
    activeUnsub = null
  }
  activeCode = null
}

export function subscribeFirebaseRoom(code: string): void {
  if (activeCode === code && activeUnsub) return
  unsubscribeFirebaseRoom()

  const db = getDb()
  activeCode = code
  activeUnsub = onSnapshot(
    doc(db, 'rooms', code),
    (snap) => {
      if (!snap.exists()) {
        useAppStore.getState().setSession(null)
        unsubscribeFirebaseRoom()
        return
      }
      const data = snap.data() as SessionState
      const userId = useAppStore.getState().auth?.user.id
      if (userId && !data.members?.[userId]) {
        useAppStore.getState().setSession(null)
        useAppStore.getState().addToast('You were removed from the room by the host.', 'info')
        unsubscribeFirebaseRoom()
        return
      }
      useAppStore.getState().setSession(data)
    },
    (err) => {
      console.error('Firestore room listener error:', err)
    },
  )
}

function scheduleFirebaseBotSwipes(code: string): void {
  const db = getDb()
  const session = useAppStore.getState().session
  if (!session || session.code !== code || session.phase !== 'round') return

  const bots = Object.values(session.members).filter((m) => m.isBot)
  for (const bot of bots) {
    let idx = 0
    const step = async () => {
      const ref = doc(db, 'rooms', code)
      const snap = await getDoc(ref)
      if (!snap.exists()) return
      const current = snap.data() as SessionState
      if (current.phase !== 'round' || !current.members[bot.id]) return

      if (idx >= current.resInfo.length) {
        await runTransaction(db, async (tx) => {
          const s = await tx.get(ref)
          if (!s.exists()) return
          const d = s.data() as SessionState
          if (d.phase !== 'round' || !d.members[bot.id]) return
          d.members[bot.id].swipedCount = d.resInfo.length
          if (!d.finished.includes(bot.id)) d.finished.push(bot.id)
          tx.set(ref, d)
        })
        return
      }

      const card = current.resInfo[idx]
      idx++
      const shouldLike = Math.random() < 0.55

      await runTransaction(db, async (tx) => {
        const s = await tx.get(ref)
        if (!s.exists()) return
        const d = s.data() as SessionState
        if (d.phase !== 'round' || !d.members[bot.id]) return
        if (shouldLike && card.id in d.restaurants) {
          d.restaurants[card.id] = (d.restaurants[card.id] ?? 0) + 1
        }
        d.members[bot.id].lastCardId = card.id
        d.members[bot.id].swipedCount = Math.min(
          d.resInfo.length,
          (d.members[bot.id].swipedCount ?? 0) + 1,
        )
        tx.set(ref, d)
      })

      setTimeout(() => void step(), 900 + Math.floor(Math.random() * 900))
    }

    setTimeout(() => void step(), 1200 + Math.floor(Math.random() * 800))
  }
}

export async function fbCreateRoom(): Promise<SessionState> {
  const db = getDb()
  const user = getCurrentUser()

  let code = randomSixDigitCode()
  for (let i = 0; i < 10; i++) {
    const existing = await getDoc(doc(db, 'rooms', code))
    if (!existing.exists()) break
    code = randomSixDigitCode()
  }

  const session: SessionState = {
    code,
    host: user.id,
    open: true,
    phase: 'lobby',
    majority: 1,
    filters: {
      categories: [],
      price: [],
      radiusMiles: 10,
      deckSize: 10,
      locationLabel: 'San Francisco, CA',
    },
    members: {
      [user.id]: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        avatarKey: user.avatarKey,
        filtersSubmitted: false,
        connected: true,
        swipedCount: 0,
      },
    },
    restaurants: {},
    resInfo: [],
    finished: [],
  }

  await setDoc(doc(db, 'rooms', code), {
    ...session,
    expiresAt: Timestamp.fromMillis(Date.now() + ROOM_TTL_MS),
  })

  useAppStore.getState().setSession(session)
  subscribeFirebaseRoom(code)
  return session
}

export async function fbJoinRoom(rawCode: string): Promise<SessionState> {
  const db = getDb()
  const user = getCurrentUser()
  const code = rawCode.trim()
  const ref = doc(db, 'rooms', code)

  const updated = await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref)
    if (!snap.exists()) {
      throw new Error('Room not found. Double-check the 6-digit code.')
    }
    const session = snap.data() as SessionState
    if (session.members[user.id]) {
      session.members[user.id].connected = true
      tx.set(ref, session)
      return session
    }
    if (!session.open || (session.phase !== 'lobby' && session.phase !== 'round')) {
      throw new Error('This room has already finished and revealed results.')
    }
    session.members[user.id] = {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      avatarKey: user.avatarKey,
      filtersSubmitted: session.phase === 'round',
      connected: true,
      swipedCount: 0,
    }
    const count = Object.keys(session.members).length
    session.majority = Math.max(1, Math.ceil(count * 0.5))
    tx.set(ref, session)
    return session
  })

  useAppStore.getState().setSession(updated)
  subscribeFirebaseRoom(code)
  return updated
}

async function mutateCurrentRoom(
  updater: (session: SessionState, user: AuthUser) => SessionState | null,
): Promise<SessionState | null> {
  const db = getDb()
  const user = getCurrentUser()
  const code = useAppStore.getState().session?.code
  if (!code) throw new Error('You are not currently in a room.')

  const ref = doc(db, 'rooms', code)
  const result = await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref)
    if (!snap.exists()) throw new Error('Room no longer exists.')
    const current = snap.data() as SessionState
    const next = updater(current, user)
    if (next === null) {
      tx.delete(ref)
      return null
    }
    tx.set(ref, next)
    return next
  })

  useAppStore.getState().setSession(result)
  if (!result) unsubscribeFirebaseRoom()
  return result
}

export const fbSubmitFilters = (categories: CuisineCategory[]) =>
  mutateCurrentRoom((s, u) => {
    const merged = new Set<CuisineCategory>([...s.filters.categories, ...categories])
    s.filters.categories = Array.from(merged)
    if (s.members[u.id]) s.members[u.id].filtersSubmitted = true
    return s
  })

export const fbUpdateHostFilters = (filters: Partial<SessionFilters>, majority?: number) =>
  mutateCurrentRoom((s, u) => {
    if (s.host !== u.id) throw new Error('Only the host can update room settings.')
    s.filters = { ...s.filters, ...filters }
    if (typeof majority === 'number') {
      const count = Object.keys(s.members).length
      s.majority = Math.max(1, Math.min(count, Math.round(majority)))
    }
    return s
  })

export const fbAddBotFriend = () =>
  mutateCurrentRoom((s, u) => {
    if (s.host !== u.id) throw new Error('Only the host can add a bot friend.')
    const bots = Object.values(s.members).filter((m) => m.isBot).length
    const botId = `bot_${Math.random().toString(36).slice(2, 10)}`
    s.members[botId] = {
      id: botId,
      email: `${botId}@bot.wechews.app`,
      displayName: BOT_NAMES[bots % BOT_NAMES.length],
      avatarKey: AVATAR_KEYS[(bots + 3) % AVATAR_KEYS.length],
      filtersSubmitted: true,
      connected: true,
      swipedCount: 0,
      isBot: true,
    }
    const count = Object.keys(s.members).length
    s.majority = Math.max(1, Math.ceil(count * 0.5))
    return s
  })

export async function fbStartRound(): Promise<SessionState | null> {
  const updated = await mutateCurrentRoom((s, u) => {
    if (s.host !== u.id) throw new Error('Only the host can start the round.')
    const restaurants = queryMockRestaurants(s.filters)
    if (restaurants.length === 0) {
      throw new Error('No restaurants matched your filters. Try broadening your selection.')
    }
    s.open = true
    s.phase = 'round'
    s.resInfo = restaurants
    s.restaurants = {}
    for (const r of restaurants) s.restaurants[r.id] = 0
    for (const m of Object.values(s.members)) {
      m.swipedCount = 0
      delete m.lastCardId
    }
    s.finished = []
    delete s.top3
    delete s.matchId
    return s
  })
  if (updated) scheduleFirebaseBotSwipes(updated.code)
  return updated
}

export const fbLikeRestaurant = (resId: string) =>
  mutateCurrentRoom((s, u) => {
    if (s.phase !== 'round') return s
    if (resId in s.restaurants) {
      s.restaurants[resId] = (s.restaurants[resId] ?? 0) + 1
    }
    if (s.members[u.id]) {
      s.members[u.id].lastCardId = resId
      s.members[u.id].swipedCount = Math.min(
        s.resInfo.length,
        (s.members[u.id].swipedCount ?? 0) + 1,
      )
    }
    return s
  })

export const fbDislikeRestaurant = (resId: string) =>
  mutateCurrentRoom((s, u) => {
    if (s.phase !== 'round') return s
    if (s.members[u.id]) {
      s.members[u.id].lastCardId = resId
      s.members[u.id].swipedCount = Math.min(
        s.resInfo.length,
        (s.members[u.id].swipedCount ?? 0) + 1,
      )
    }
    return s
  })

export const fbFinishSwiping = () =>
  mutateCurrentRoom((s, u) => {
    if (s.phase !== 'round') return s
    if (s.members[u.id]) s.members[u.id].swipedCount = s.resInfo.length
    if (!s.finished.includes(u.id)) s.finished.push(u.id)
    return s
  })

export const fbAdvanceToTop3 = () =>
  mutateCurrentRoom((s, u) => {
    if (s.host !== u.id) throw new Error('Only the host can reveal results.')
    if (s.phase !== 'round') return s
    s.open = false
    const top3 = computeTop3(s.restaurants)
    const topLikes = top3.likes[0] ?? 0
    const secondLikes = top3.likes[1] ?? 0
    if (top3.choices.length === 1 || (topLikes > 0 && topLikes > secondLikes)) {
      s.matchId = top3.choices[0]
      s.phase = 'match'
    } else if (top3.choices.length > 1) {
      s.top3 = top3
      s.phase = 'top3'
    }
    return s
  })

export const fbChooseWinner = (index: number) =>
  mutateCurrentRoom((s, u) => {
    if (s.host !== u.id) throw new Error('Only the host can lock in the winner.')
    if (s.phase !== 'top3' || !s.top3) throw new Error('Room is not in Top 3 selection.')
    const chosenId = s.top3.choices[index]
    if (!chosenId) throw new Error('Invalid restaurant choice.')
    s.matchId = chosenId
    s.phase = 'match'
    return s
  })

export const fbKickMember = (memberId: string) =>
  mutateCurrentRoom((s, u) => {
    if (s.host !== u.id) throw new Error('Only the host can remove members.')
    delete s.members[memberId]
    s.finished = s.finished.filter((id) => id !== memberId)
    return s
  })

export async function fbLeaveRoom(): Promise<void> {
  const code = useAppStore.getState().session?.code
  unsubscribeFirebaseRoom()
  if (!code) {
    useAppStore.getState().setSession(null)
    return
  }
  try {
    const db = getDb()
    const user = getCurrentUser()
    const ref = doc(db, 'rooms', code)
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref)
      if (!snap.exists()) return
      const s = snap.data() as SessionState
      delete s.members[user.id]
      s.finished = s.finished.filter((id) => id !== user.id)
      const humans = Object.values(s.members).filter((m) => !m.isBot)
      if (humans.length === 0) {
        tx.delete(ref)
      } else {
        if (s.host === user.id) s.host = humans[0].id
        tx.set(ref, s)
      }
    })
  } catch {
    // If deleting empty doc fails, ignore
    try {
      const db = getDb()
      const ref = doc(db, 'rooms', code)
      const snap = await getDoc(ref)
      if (snap.exists() && Object.keys((snap.data() as SessionState).members ?? {}).length === 0) {
        await deleteDoc(ref)
      }
    } catch {
      // ignore
    }
  } finally {
    useAppStore.getState().setSession(null)
  }
}
