export const CUISINE_CATEGORIES = [
  'American',
  'European',
  'Latin American',
  'Mediterranean',
  'South Asian',
  'Southeast Asian',
  'Pacific Islander',
  'East Asian',
  'Middle Eastern',
  'African',
] as const

export type CuisineCategory = (typeof CUISINE_CATEGORIES)[number]

export const AVATAR_KEYS = [
  'Pizza',
  'Sushi',
  'Hamburger',
  'Mexican',
  'Hotpot',
  'Korean',
  'Italian',
  'Thai',
  'Indian',
  'French',
  'Pancake',
  'Bento',
  'Onigiri',
  'ChickenWings',
  'Bakery',
  'Vietnamese',
] as const

export type AvatarKey = (typeof AVATAR_KEYS)[number]

export interface AuthUser {
  id: string
  email: string
  displayName: string
  avatarKey: string
  isGuest?: boolean
}

export interface AuthSession {
  token: string
  user: AuthUser
}

export interface RequestTokenResponse {
  email: string
  expiresInSeconds: number
  demoToken: string
}

export interface Restaurant {
  id: string
  name: string
  distance: string
  reviewCount?: number
  rating?: number
  price?: '$' | '$$' | '$$$' | '$$$$'
  priceLevel?: 1 | 2 | 3 | 4
  phone: string
  city: string
  address: string
  latitude: number
  longitude: number
  url: string
  website?: string
  openingHours?: string
  transactions: Array<'pickup' | 'delivery' | 'restaurant_reservation'>
  categories: string[]
  cuisineGroup: CuisineCategory
  imageKey: string
}

export interface SessionFilters {
  categories: CuisineCategory[]
  price: Array<1 | 2 | 3 | 4>
  radiusMiles: number
  deckSize: number
  locationLabel: string
  latitude?: number
  longitude?: number
}

export interface RoomMember {
  id: string
  email: string
  displayName: string
  avatarKey: string
  filtersSubmitted: boolean
  connected: boolean
  swipedCount: number
  isBot?: boolean
  isGuest?: boolean
  viaInvite?: string
  lastCardId?: string
}

export interface TopThreeResult {
  choices: string[]
  likes: number[]
}

export type SessionPhase = 'lobby' | 'round' | 'top3' | 'match'

export interface SessionState {
  code: string
  inviteToken?: string
  host: string
  open: boolean
  phase: SessionPhase
  majority: number
  filters: SessionFilters
  members: Record<string, RoomMember>
  restaurants: Record<string, number>
  resInfo: Restaurant[]
  finished: string[]
  top3?: TopThreeResult
  matchId?: string
}

export interface ClientToServerEvents {
  'room:create': () => void
  'room:join': (payload: { code: string; inviteToken?: string }) => void
  'room:reconnect': () => void
  'room:submit-filters': (payload: { categories: CuisineCategory[] }) => void
  'room:update-host-filters': (payload: {
    filters: Partial<SessionFilters>
    majority?: number
  }) => void
  'room:start': (payload?: { restaurants?: Restaurant[] }) => void
  'room:like': (payload: { resId: string }) => void
  'room:dislike': (payload: { resId: string }) => void
  'room:finished': () => void
  'room:to-top3': () => void
  'room:choose': (payload: { index: number }) => void
  'room:kick': (payload: { memberId: string }) => void
  'room:leave': () => void
  'room:add-bot': () => void
}

export interface ServerToClientEvents {
  'room:update': (session: SessionState) => void
  'room:reconnected': (session: SessionState | null) => void
  'room:kicked': (payload: { code: string }) => void
  'room:error': (payload: { code: string; message: string }) => void
}

export { MOCK_RESTAURANTS, queryMockRestaurants } from './mockRestaurants.js'
