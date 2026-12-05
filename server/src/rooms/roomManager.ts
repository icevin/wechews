import crypto from 'node:crypto'
import {
  AVATAR_KEYS,
  queryMockRestaurants,
  type AuthUser,
  type CuisineCategory,
  type Restaurant,
  type SessionFilters,
  type SessionState,
  type TopThreeResult,
} from '../../../shared/src/index.js'

const BOT_NAMES = ['Mochi Bot', 'Boba Bot', 'Taco Bot', 'Ramen Bot', 'Waffle Bot']

export function computeTop3(restaurants: Record<string, number>): TopThreeResult {
  const entries = Object.entries(restaurants).sort((a, b) => b[1] - a[1])
  const top = entries.slice(0, 3)
  return {
    choices: top.map(([id]) => id),
    likes: top.map(([, count]) => count),
  }
}

export class RoomManager {
  private rooms = new Map<string, SessionState>()
  private userRoom = new Map<string, string>()

  getRoom(code: string): SessionState | undefined {
    return this.rooms.get(code)
  }

  getUserRoomCode(userId: string): string | undefined {
    return this.userRoom.get(userId)
  }

  getSessionForUser(userId: string): SessionState | null {
    const code = this.userRoom.get(userId)
    if (!code) return null
    const room = this.rooms.get(code)
    if (!room || !room.members[userId]) {
      this.userRoom.delete(userId)
      return null
    }
    return room
  }

  private generateUniqueCode(): string {
    for (let attempt = 0; attempt < 50; attempt++) {
      const code = String(crypto.randomInt(100000, 1000000))
      if (!this.rooms.has(code)) return code
    }
    throw new Error('Unable to generate unique room code.')
  }

  createRoom(user: AuthUser): SessionState {
    if (user.isGuest) {
      throw new Error('Please sign in with email to host a room.')
    }
    if (this.userRoom.has(user.id)) {
      this.leaveRoom(user.id)
    }

    const code = this.generateUniqueCode()
    const inviteToken = crypto.randomBytes(9).toString('base64url')
    const session: SessionState = {
      code,
      inviteToken,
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

    this.rooms.set(code, session)
    this.userRoom.set(user.id, code)
    return session
  }

  joinRoom(user: AuthUser, rawCode: string, inviteToken?: string): SessionState {
    const code = rawCode.trim()
    const session = this.rooms.get(code)
    if (!session) {
      throw new Error('Room not found. Double-check the 6-digit code.')
    }

    // Re-joining a room the user is already part of
    if (session.members[user.id]) {
      session.members[user.id].connected = true
      this.userRoom.set(user.id, code)
      return session
    }

    if (user.isGuest && session.inviteToken && inviteToken !== session.inviteToken) {
      throw new Error('Invalid or expired invite link. Ask the host to re-share the QR code.')
    }

    // Allow joining during lobby OR active swiping round (until host finalizes results)
    if (!session.open || (session.phase !== 'lobby' && session.phase !== 'round')) {
      throw new Error('This room has already finished and revealed results.')
    }

    if (this.userRoom.has(user.id)) {
      this.leaveRoom(user.id)
    }

    session.members[user.id] = {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      avatarKey: user.avatarKey,
      filtersSubmitted: session.phase === 'round',
      connected: true,
      swipedCount: 0,
      isGuest: user.isGuest,
      viaInvite: inviteToken,
    }
    this.userRoom.set(user.id, code)

    const count = Object.keys(session.members).length
    session.majority = Math.max(1, Math.ceil(count * 0.5))
    return session
  }

  addBotMember(hostUserId: string): SessionState {
    const session = this.requireUserRoom(hostUserId)
    if (session.host !== hostUserId) {
      throw new Error('Only the host can add a bot friend.')
    }
    if (session.phase !== 'lobby') {
      throw new Error('Bots can only be added in the lobby.')
    }

    const existingBots = Object.values(session.members).filter((m) => m.isBot).length
    const botId = `bot_${crypto.randomBytes(4).toString('hex')}`
    const botName = BOT_NAMES[existingBots % BOT_NAMES.length]
    const avatarKey = AVATAR_KEYS[(existingBots + 3) % AVATAR_KEYS.length]

    session.members[botId] = {
      id: botId,
      email: `${botId}@bot.wechews.app`,
      displayName: botName,
      avatarKey,
      filtersSubmitted: true,
      connected: true,
      swipedCount: 0,
      isBot: true,
    }

    const count = Object.keys(session.members).length
    session.majority = Math.max(1, Math.ceil(count * 0.5))
    return session
  }

  setMemberConnected(userId: string, connected: boolean): SessionState | null {
    const session = this.getSessionForUser(userId)
    if (!session || !session.members[userId]) return null
    session.members[userId].connected = connected
    return session
  }

  submitFilters(userId: string, categories: CuisineCategory[]): SessionState {
    const session = this.requireUserRoom(userId)
    const merged = new Set<CuisineCategory>([...session.filters.categories, ...categories])
    session.filters.categories = Array.from(merged)
    session.members[userId].filtersSubmitted = true
    return session
  }

  updateHostFilters(
    hostUserId: string,
    filters: Partial<SessionFilters>,
    majority?: number,
  ): SessionState {
    const session = this.requireUserRoom(hostUserId)
    if (session.host !== hostUserId) {
      throw new Error('Only the host can update room settings.')
    }

    session.filters = {
      ...session.filters,
      ...filters,
    }
    if (typeof majority === 'number') {
      const memberCount = Object.keys(session.members).length
      session.majority = Math.max(1, Math.min(memberCount, Math.round(majority)))
    }
    return session
  }

  startRound(hostUserId: string, customRestaurants?: Restaurant[]): SessionState {
    const session = this.requireUserRoom(hostUserId)
    if (session.host !== hostUserId) {
      throw new Error('Only the host can start the round.')
    }
    if (session.phase !== 'lobby') {
      throw new Error('Round has already started.')
    }

    const allowServerMocks =
      process.env.USE_MOCK_RESTAURANTS === 'true' || Boolean(process.env.VITEST)
    const restaurants =
      customRestaurants && customRestaurants.length > 0
        ? customRestaurants
        : allowServerMocks
          ? queryMockRestaurants(session.filters)
          : []
    if (restaurants.length === 0) {
      throw new Error('No restaurants matched your filters. Try broadening your selection.')
    }

    // Keep session.open = true so latecomers can still join via link/QR/code during the round
    session.open = true
    session.phase = 'round'
    session.resInfo = restaurants
    session.restaurants = {}
    for (const r of restaurants) {
      session.restaurants[r.id] = 0
    }
    for (const member of Object.values(session.members)) {
      member.swipedCount = 0
      member.lastCardId = undefined
    }
    session.finished = []
    session.top3 = undefined
    session.matchId = undefined

    const memberCount = Object.keys(session.members).length
    session.majority = Math.max(1, Math.min(memberCount, session.majority))

    return session
  }

  likeRestaurant(userId: string, resId: string): SessionState {
    const session = this.requireUserRoom(userId)
    if (session.phase !== 'round') return session
    if (!(resId in session.restaurants)) return session

    session.restaurants[resId] = (session.restaurants[resId] ?? 0) + 1
    const member = session.members[userId]
    if (member) {
      member.lastCardId = resId
      member.swipedCount = Math.min(session.resInfo.length, (member.swipedCount ?? 0) + 1)
    }

    return session
  }

  dislikeRestaurant(userId: string, resId: string): SessionState {
    const session = this.requireUserRoom(userId)
    if (session.phase !== 'round') return session
    const member = session.members[userId]
    if (member) {
      member.lastCardId = resId
      member.swipedCount = Math.min(session.resInfo.length, (member.swipedCount ?? 0) + 1)
    }
    return session
  }

  finishSwiping(userId: string): SessionState {
    const session = this.requireUserRoom(userId)
    if (session.phase !== 'round') return session

    const member = session.members[userId]
    if (member) {
      member.swipedCount = session.resInfo.length
    }
    if (!session.finished.includes(userId)) {
      session.finished.push(userId)
    }

    // Stay in 'round' phase so the host can review progress, share the room, and click "See Results"
    return session
  }

  advanceToTop3(hostUserId: string): SessionState {
    const session = this.requireUserRoom(hostUserId)
    if (session.host !== hostUserId) {
      throw new Error('Only the host can reveal results.')
    }
    if (session.phase !== 'round') return session

    session.open = false
    this.finalizeResults(session)
    return session
  }

  chooseWinner(hostUserId: string, index: number): SessionState {
    const session = this.requireUserRoom(hostUserId)
    if (session.host !== hostUserId) {
      throw new Error('Only the host can lock in the winner.')
    }
    if (session.phase !== 'top3' || !session.top3) {
      throw new Error('Room is not in Top 3 selection.')
    }

    const chosenId = session.top3.choices[index]
    if (!chosenId) {
      throw new Error('Invalid restaurant choice.')
    }

    session.matchId = chosenId
    session.phase = 'match'
    return session
  }

  kickMember(
    hostUserId: string,
    targetMemberId: string,
  ): { session: SessionState; kickedId: string } {
    const session = this.requireUserRoom(hostUserId)
    if (session.host !== hostUserId) {
      throw new Error('Only the host can remove members.')
    }
    if (targetMemberId === hostUserId) {
      throw new Error('Host cannot kick themselves.')
    }
    if (!session.members[targetMemberId]) {
      throw new Error('Member not found in room.')
    }

    delete session.members[targetMemberId]
    this.userRoom.delete(targetMemberId)
    session.finished = session.finished.filter((id) => id !== targetMemberId)

    const remainingCount = Object.keys(session.members).length
    session.majority = Math.max(1, Math.min(remainingCount, session.majority))

    return { session, kickedId: targetMemberId }
  }

  leaveRoom(userId: string): { code: string; session: SessionState | null } | null {
    const code = this.userRoom.get(userId)
    if (!code) return null

    this.userRoom.delete(userId)
    const session = this.rooms.get(code)
    if (!session) return { code, session: null }

    delete session.members[userId]
    session.finished = session.finished.filter((id) => id !== userId)

    const remainingIds = Object.keys(session.members)
    const humanIds = remainingIds.filter((id) => !session.members[id].isBot)

    if (humanIds.length === 0) {
      for (const id of remainingIds) {
        this.userRoom.delete(id)
      }
      this.rooms.delete(code)
      return { code, session: null }
    }

    if (session.host === userId) {
      session.host = humanIds[0]
    }

    session.majority = Math.max(1, Math.min(remainingIds.length, session.majority))
    return { code, session }
  }

  private finalizeResults(session: SessionState): void {
    const top3 = computeTop3(session.restaurants)
    const topLikes = top3.likes[0] ?? 0
    const secondLikes = top3.likes[1] ?? 0

    // Go straight to Match if there is a clear #1 winner with at least 1 like (or only 1 choice)
    if (top3.choices.length === 1 || (topLikes > 0 && topLikes > secondLikes)) {
      session.matchId = top3.choices[0]
      session.phase = 'match'
    } else if (top3.choices.length > 1) {
      // Tie for top spot (or 0 likes) -> Top 3 tiebreaker
      session.top3 = top3
      session.phase = 'top3'
    }
  }

  private requireUserRoom(userId: string): SessionState {
    const session = this.getSessionForUser(userId)
    if (!session) {
      throw new Error('You are not currently in a room.')
    }
    return session
  }
}
