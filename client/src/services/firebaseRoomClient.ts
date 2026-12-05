import {
  AVATAR_KEYS,
  type AuthUser,
  type CuisineCategory,
  type SessionFilters,
  type SessionState,
  type TopThreeResult,
} from '@wechews/shared'
import {
  arrayRemove,
  arrayUnion,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocFromServer,
  increment,
  onSnapshot,
  runTransaction,
  setDoc,
  Timestamp,
  updateDoc,
  type Unsubscribe,
} from 'firebase/firestore'
import { useAppStore } from '../store/useAppStore'
import { getFirebaseServices } from './firebase'
import { fetchRestaurantsForFilters } from './restaurantSearch'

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

function generateInviteToken(): string {
  const bytes = new Uint8Array(9)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (b) => b.toString(36).padStart(2, '0')).join('').slice(0, 14)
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

function applyRoomSnapshot(data: SessionState | null): void {
  if (!data) {
    useAppStore.getState().setSession(null)
    unsubscribeFirebaseRoom()
    return
  }
  const userId = useAppStore.getState().auth?.user.id
  if (userId && !data.members?.[userId]) {
    useAppStore.getState().setSession(null)
    useAppStore.getState().addToast('You were removed from the room by the host.', 'info')
    unsubscribeFirebaseRoom()
    return
  }
  useAppStore.getState().setSession(data)
}

export function subscribeFirebaseRoom(code: string): void {
  if (activeCode === code && activeUnsub) return
  unsubscribeFirebaseRoom()

  const db = getDb()
  activeCode = code
  activeUnsub = onSnapshot(
    doc(db, 'rooms', code),
    { includeMetadataChanges: false },
    (snap) => {
      applyRoomSnapshot(snap.exists() ? (snap.data() as SessionState) : null)
    },
    (err) => {
      console.error('Firestore room listener error:', err)
      // Attempt re-subscription cleanly if stream dropped
      activeUnsub = null
      const retryCode = activeCode
      setTimeout(() => {
        if (retryCode && useAppStore.getState().session?.code === retryCode) {
          subscribeFirebaseRoom(retryCode)
        }
      }, 1500)
    },
  )
}

export async function refreshFirebaseRoomFromServer(code?: string): Promise<SessionState | null> {
  const targetCode = code ?? useAppStore.getState().session?.code
  if (!targetCode) return null
  try {
    const db = getDb()
    const snap = await getDocFromServer(doc(db, 'rooms', targetCode))
    const data = snap.exists() ? (snap.data() as SessionState) : null
    applyRoomSnapshot(data)
    return data
  } catch {
    return useAppStore.getState().session
  }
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
      const current = useAppStore.getState().session
      if (!current || current.code !== code || current.phase !== 'round' || !current.members[bot.id]) {
        return
      }

      if (idx >= current.resInfo.length) {
        await updateDoc(ref, {
          [`members.${bot.id}.swipedCount`]: current.resInfo.length,
          finished: arrayUnion(bot.id),
        }).catch(() => {})
        return
      }

      const card = current.resInfo[idx]
      idx++
      const shouldLike = Math.random() < 0.55

      const patch: Record<string, unknown> = {
        [`members.${bot.id}.lastCardId`]: card.id,
        [`members.${bot.id}.swipedCount`]: idx,
      }
      if (shouldLike) {
        patch[`restaurants.${card.id}`] = increment(1)
      }
      await updateDoc(ref, patch).catch(() => {})

      setTimeout(() => void step(), 900 + Math.floor(Math.random() * 900))
    }

    setTimeout(() => void step(), 1200 + Math.floor(Math.random() * 800))
  }
}

export async function fbCreateRoom(): Promise<SessionState> {
  const db = getDb()
  const user = getCurrentUser()
  if (user.isGuest) {
    throw new Error('Please sign in with email to create a room.')
  }

  let code = randomSixDigitCode()
  for (let i = 0; i < 10; i++) {
    const existing = await getDoc(doc(db, 'rooms', code))
    if (!existing.exists()) break
    code = randomSixDigitCode()
  }

  const session: SessionState = {
    code,
    inviteToken: generateInviteToken(),
    host: user.id,
    open: true,
    phase: 'lobby',
    majority: 1,
    filters: {
      categories: [],
      price: [],
      radiusMiles: 5,
      deckSize: 10,
      locationLabel: 'San Francisco, CA',
      latitude: 37.7749,
      longitude: -122.4194,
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

export async function fbJoinRoom(rawCode: string, inviteToken?: string): Promise<SessionState> {
  const db = getDb()
  const user = getCurrentUser()
  const code = rawCode.trim()
  const ref = doc(db, 'rooms', code)

  const snap = await getDocFromServer(ref)
  if (!snap.exists()) {
    throw new Error('Room not found. Double-check the 6-digit code.')
  }
  const session = snap.data() as SessionState

  if (session.members[user.id]) {
    await updateDoc(ref, { [`members.${user.id}.connected`]: true }).catch(() => {})
    useAppStore.getState().setSession(session)
    subscribeFirebaseRoom(code)
    return session
  }

  if (user.isGuest && session.inviteToken && inviteToken !== session.inviteToken) {
    throw new Error('Invalid or expired invite link. Ask the host to share the QR code again.')
  }

  if (!session.open || (session.phase !== 'lobby' && session.phase !== 'round')) {
    throw new Error('This room has already finished and revealed results.')
  }

  const newMember = {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    avatarKey: user.avatarKey,
    filtersSubmitted: session.phase === 'round',
    connected: true,
    swipedCount: 0,
    ...(user.isGuest ? { isGuest: true } : {}),
    ...(inviteToken ? { viaInvite: inviteToken } : {}),
  }

  const nextCount = Object.keys(session.members).length + 1
  const nextMajority = Math.max(1, Math.ceil(nextCount * 0.5))

  await updateDoc(ref, {
    [`members.${user.id}`]: newMember,
    majority: nextMajority,
  })

  const updated: SessionState = {
    ...session,
    majority: nextMajority,
    members: { ...session.members, [user.id]: newMember },
  }

  useAppStore.getState().setSession(updated)
  subscribeFirebaseRoom(code)
  return updated
}

export async function fbSubmitFilters(categories: CuisineCategory[]): Promise<SessionState | null> {
  const db = getDb()
  const user = getCurrentUser()
  const current = useAppStore.getState().session
  if (!current) throw new Error('You are not currently in a room.')

  const ref = doc(db, 'rooms', current.code)
  const merged = Array.from(new Set<CuisineCategory>([...current.filters.categories, ...categories]))
  await updateDoc(ref, {
    'filters.categories': merged,
    [`members.${user.id}.filtersSubmitted`]: true,
  })
  return refreshFirebaseRoomFromServer(current.code)
}

export async function fbUpdateHostFilters(
  filters: Partial<SessionFilters>,
  majority?: number,
): Promise<SessionState | null> {
  const db = getDb()
  const user = getCurrentUser()
  const current = useAppStore.getState().session
  if (!current) throw new Error('You are not currently in a room.')
  if (current.host !== user.id) throw new Error('Only the host can update room settings.')

  const nextFilters = { ...current.filters, ...filters }
  const patch: Record<string, unknown> = { filters: nextFilters }
  if (typeof majority === 'number') {
    const count = Object.keys(current.members).length
    patch.majority = Math.max(1, Math.min(count, Math.round(majority)))
  }

  // Optimistic local update for snappy sliders
  useAppStore.getState().setSession({
    ...current,
    filters: nextFilters,
    majority: (patch.majority as number | undefined) ?? current.majority,
  })

  await updateDoc(doc(db, 'rooms', current.code), patch)
  return useAppStore.getState().session
}

export async function fbAddBotFriend(): Promise<SessionState | null> {
  const db = getDb()
  const user = getCurrentUser()
  const current = useAppStore.getState().session
  if (!current) throw new Error('You are not currently in a room.')
  if (current.host !== user.id) throw new Error('Only the host can add a bot friend.')

  const bots = Object.values(current.members).filter((m) => m.isBot).length
  const botId = `bot_${Math.random().toString(36).slice(2, 10)}`
  const botMember = {
    id: botId,
    email: `${botId}@bot.wechews.app`,
    displayName: BOT_NAMES[bots % BOT_NAMES.length],
    avatarKey: AVATAR_KEYS[(bots + 3) % AVATAR_KEYS.length],
    filtersSubmitted: true,
    connected: true,
    swipedCount: 0,
    isBot: true,
  }
  const nextCount = Object.keys(current.members).length + 1
  const nextMajority = Math.max(1, Math.ceil(nextCount * 0.5))

  await updateDoc(doc(db, 'rooms', current.code), {
    [`members.${botId}`]: botMember,
    majority: nextMajority,
  })
  return refreshFirebaseRoomFromServer(current.code)
}

export async function fbStartRound(): Promise<SessionState | null> {
  const db = getDb()
  const user = getCurrentUser()
  const current = useAppStore.getState().session
  if (!current) throw new Error('You are not currently in a room.')
  if (current.host !== user.id) throw new Error('Only the host can start the round.')

  const restaurants = await fetchRestaurantsForFilters(current.filters)
  if (restaurants.length === 0) {
    throw new Error('No restaurants matched your filters. Try broadening your selection.')
  }

  const votesMap: Record<string, number> = {}
  for (const r of restaurants) votesMap[r.id] = 0

  const resetMembers: SessionState['members'] = {}
  for (const [id, m] of Object.entries(current.members)) {
    const { lastCardId: _unused, ...rest } = m
    resetMembers[id] = { ...rest, swipedCount: 0 }
  }

  await updateDoc(doc(db, 'rooms', current.code), {
    open: true,
    phase: 'round',
    resInfo: restaurants,
    restaurants: votesMap,
    members: resetMembers,
    finished: [],
    top3: deleteField(),
    matchId: deleteField(),
  })

  const updated = await refreshFirebaseRoomFromServer(current.code)
  if (updated) scheduleFirebaseBotSwipes(updated.code)
  return updated
}

export async function fbLikeRestaurant(resId: string): Promise<SessionState | null> {
  const db = getDb()
  const user = getCurrentUser()
  const current = useAppStore.getState().session
  if (!current || current.phase !== 'round') return current

  const nextSwiped = Math.min(
    current.resInfo.length,
    (current.members[user.id]?.swipedCount ?? 0) + 1,
  )

  // Atomic contention-free update (no transaction retries!)
  await updateDoc(doc(db, 'rooms', current.code), {
    [`restaurants.${resId}`]: increment(1),
    [`members.${user.id}.lastCardId`]: resId,
    [`members.${user.id}.swipedCount`]: nextSwiped,
  })

  return useAppStore.getState().session
}

export async function fbDislikeRestaurant(resId: string): Promise<SessionState | null> {
  const db = getDb()
  const user = getCurrentUser()
  const current = useAppStore.getState().session
  if (!current || current.phase !== 'round') return current

  const nextSwiped = Math.min(
    current.resInfo.length,
    (current.members[user.id]?.swipedCount ?? 0) + 1,
  )

  await updateDoc(doc(db, 'rooms', current.code), {
    [`members.${user.id}.lastCardId`]: resId,
    [`members.${user.id}.swipedCount`]: nextSwiped,
  })

  return useAppStore.getState().session
}

export async function fbFinishSwiping(): Promise<SessionState | null> {
  const db = getDb()
  const user = getCurrentUser()
  const current = useAppStore.getState().session
  if (!current || current.phase !== 'round') return current

  await updateDoc(doc(db, 'rooms', current.code), {
    [`members.${user.id}.swipedCount`]: current.resInfo.length,
    finished: arrayUnion(user.id),
  })

  return refreshFirebaseRoomFromServer(current.code)
}

export async function fbAdvanceToTop3(): Promise<SessionState | null> {
  const db = getDb()
  const user = getCurrentUser()
  const current = useAppStore.getState().session
  if (!current) throw new Error('You are not currently in a room.')
  if (current.host !== user.id) throw new Error('Only the host can reveal results.')

  const ref = doc(db, 'rooms', current.code)
  // Fresh read of latest votes before revealing results, then a single atomic updateDoc
  const snap = await getDocFromServer(ref)
  if (!snap.exists()) throw new Error('Room no longer exists.')
  const latest = snap.data() as SessionState
  if (latest.phase !== 'round') {
    applyRoomSnapshot(latest)
    return latest
  }

  const top3 = computeTop3(latest.restaurants)
  const topLikes = top3.likes[0] ?? 0
  const secondLikes = top3.likes[1] ?? 0

  if (top3.choices.length === 1 || (topLikes > 0 && topLikes > secondLikes)) {
    await updateDoc(ref, {
      open: false,
      matchId: top3.choices[0],
      phase: 'match',
    })
  } else if (top3.choices.length > 1) {
    await updateDoc(ref, {
      open: false,
      top3,
      phase: 'top3',
    })
  }

  return refreshFirebaseRoomFromServer(current.code)
}

export async function fbChooseWinner(index: number): Promise<SessionState | null> {
  const db = getDb()
  const user = getCurrentUser()
  const current = useAppStore.getState().session
  if (!current) throw new Error('You are not currently in a room.')
  if (current.host !== user.id) throw new Error('Only the host can lock in the winner.')
  if (current.phase !== 'top3' || !current.top3) throw new Error('Room is not in Top 3 selection.')

  const chosenId = current.top3.choices[index]
  if (!chosenId) throw new Error('Invalid restaurant choice.')

  await updateDoc(doc(db, 'rooms', current.code), {
    matchId: chosenId,
    phase: 'match',
  })

  return refreshFirebaseRoomFromServer(current.code)
}

export async function fbKickMember(memberId: string): Promise<SessionState | null> {
  const db = getDb()
  const user = getCurrentUser()
  const current = useAppStore.getState().session
  if (!current) throw new Error('You are not currently in a room.')
  if (current.host !== user.id) throw new Error('Only the host can remove members.')

  await updateDoc(doc(db, 'rooms', current.code), {
    [`members.${memberId}`]: deleteField(),
    finished: arrayRemove(memberId),
  })

  return refreshFirebaseRoomFromServer(current.code)
}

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
