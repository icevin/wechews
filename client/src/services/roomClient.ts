import type { CuisineCategory, SessionFilters, SessionState } from '@wechews/shared'
import { useAppStore } from '../store/useAppStore'
import { isFirebaseEnabled } from './firebase'
import {
  fbAddBotFriend,
  fbAdvanceToTop3,
  fbChooseWinner,
  fbCreateRoom,
  fbDislikeRestaurant,
  fbFinishSwiping,
  fbJoinRoom,
  fbKickMember,
  fbLeaveRoom,
  fbLikeRestaurant,
  fbStartRound,
  fbSubmitFilters,
  fbUpdateHostFilters,
  refreshFirebaseRoomFromServer,
  subscribeFirebaseRoom,
  unsubscribeFirebaseRoom,
} from './firebaseRoomClient'
import { fetchRestaurantsForFilters } from './restaurantSearch'

async function roomPost<T = { session: SessionState }>(
  path: string,
  body?: Record<string, unknown>,
): Promise<T> {
  const token = useAppStore.getState().auth?.token
  if (!token) {
    throw new Error('Please sign in first.')
  }

  const res = await fetch(`./api/rooms${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: body ? JSON.stringify(body) : '{}',
  })

  const data = (await res.json().catch(() => ({}))) as { error?: string } & T
  if (!res.ok) {
    if (res.status === 401) {
      useAppStore.getState().clearAll()
    }
    throw new Error(data.error || `Request failed (${res.status})`)
  }
  return data
}

async function runWithToast<T>(fn: () => Promise<T>): Promise<T | null> {
  try {
    return await fn()
  } catch (err) {
    useAppStore
      .getState()
      .addToast(err instanceof Error ? err.message : 'Something went wrong.', 'error')
    return null
  }
}

async function runHttpRoomAction(
  path: string,
  body?: Record<string, unknown>,
): Promise<SessionState | null> {
  return runWithToast(async () => {
    const { session } = await roomPost<{ session: SessionState }>(path, body)
    useAppStore.getState().setSession(session)
    return session
  })
}

export async function fetchCurrentRoom(code?: string): Promise<SessionState | null> {
  if (isFirebaseEnabled()) {
    return refreshFirebaseRoomFromServer(code)
  }
  const token = useAppStore.getState().auth?.token
  if (!token) return null
  try {
    const res = await fetch('./api/rooms/current', {
      headers: { Authorization: `Bearer ${token}` },
    })
    if (!res.ok) return null
    const data = (await res.json()) as { session: SessionState | null }
    useAppStore.getState().setSession(data.session)
    return data.session
  } catch {
    return null
  }
}

export function ensureRoomSubscription(code: string): void {
  if (isFirebaseEnabled()) {
    subscribeFirebaseRoom(code)
  }
}

export const createRoom = () =>
  isFirebaseEnabled() ? runWithToast(fbCreateRoom) : runHttpRoomAction('')

export const joinRoom = (code: string, inviteToken?: string) =>
  isFirebaseEnabled()
    ? runWithToast(() => fbJoinRoom(code, inviteToken))
    : runHttpRoomAction('/join', { code, inviteToken })

export const submitFilters = (categories: CuisineCategory[]) =>
  isFirebaseEnabled()
    ? runWithToast(() => fbSubmitFilters(categories))
    : runHttpRoomAction('/filters', { categories })

export const updateHostFilters = (filters: Partial<SessionFilters>, majority?: number) =>
  isFirebaseEnabled()
    ? runWithToast(() => fbUpdateHostFilters(filters, majority))
    : runHttpRoomAction('/host-filters', { filters, majority })

export const addBotFriend = () =>
  isFirebaseEnabled() ? runWithToast(fbAddBotFriend) : runHttpRoomAction('/add-bot')

export const startRound = async (): Promise<SessionState | null> => {
  if (isFirebaseEnabled()) {
    return runWithToast(fbStartRound)
  }
  return runWithToast(async () => {
    const current = useAppStore.getState().session
    if (!current) throw new Error('You are not currently in a room.')
    const restaurants = await fetchRestaurantsForFilters(current.filters)
    const { session } = await roomPost<{ session: SessionState }>('/start', { restaurants })
    useAppStore.getState().setSession(session)
    return session
  })
}

export const likeRestaurant = (resId: string) =>
  isFirebaseEnabled()
    ? runWithToast(() => fbLikeRestaurant(resId))
    : runHttpRoomAction('/like', { resId })

export const dislikeRestaurant = (resId: string) =>
  isFirebaseEnabled()
    ? runWithToast(() => fbDislikeRestaurant(resId))
    : runHttpRoomAction('/dislike', { resId })

export const finishSwiping = () =>
  isFirebaseEnabled() ? runWithToast(fbFinishSwiping) : runHttpRoomAction('/finished')

export const advanceToTop3 = () =>
  isFirebaseEnabled() ? runWithToast(fbAdvanceToTop3) : runHttpRoomAction('/to-top3')

export const chooseWinner = (index: number) =>
  isFirebaseEnabled()
    ? runWithToast(() => fbChooseWinner(index))
    : runHttpRoomAction('/choose', { index })

export const kickMember = (memberId: string) =>
  isFirebaseEnabled()
    ? runWithToast(() => fbKickMember(memberId))
    : runHttpRoomAction('/kick', { memberId })

export async function leaveRoom(): Promise<void> {
  if (isFirebaseEnabled()) {
    await fbLeaveRoom()
    return
  }
  try {
    await roomPost('/leave')
  } catch {
    // Ignore errors on leave
  } finally {
    useAppStore.getState().setSession(null)
  }
}

export function cleanupRoomSubscriptions(): void {
  unsubscribeFirebaseRoom()
}
