import { describe, expect, it } from 'vitest'
import type { AuthUser } from '../../../shared/src/index.js'
import { RoomManager, computeTop3 } from '../rooms/roomManager.js'

const host: AuthUser = {
  id: 'u1',
  email: 'host@example.com',
  displayName: 'Host',
  avatarKey: 'Pizza',
}

const guest: AuthUser = {
  id: 'u2',
  email: 'guest@example.com',
  displayName: 'Guest',
  avatarKey: 'Sushi',
}

describe('RoomManager', () => {
  it('allows host to start swiping solo and lets guests join mid-round', () => {
    const mgr = new RoomManager()
    const room = mgr.createRoom(host)
    expect(room.code).toMatch(/^\d{6}$/)

    mgr.updateHostFilters(host.id, { deckSize: 5 })
    const started = mgr.startRound(host.id)
    expect(started.phase).toBe('round')
    expect(started.open).toBe(true)

    const firstId = started.resInfo[0].id
    mgr.likeRestaurant(host.id, firstId)
    const hostFinished = mgr.finishSwiping(host.id)
    expect(hostFinished.phase).toBe('round')
    expect(hostFinished.finished).toContain(host.id)

    // Guest joins AFTER host already started and finished swiping
    const joined = mgr.joinRoom(guest, room.code)
    expect(Object.keys(joined.members)).toHaveLength(2)
    expect(joined.members[guest.id].swipedCount).toBe(0)

    mgr.likeRestaurant(guest.id, firstId)
    expect(mgr.getRoom(room.code)?.members[guest.id].swipedCount).toBe(1)
    mgr.finishSwiping(guest.id)

    // Host clicks "See Results" -> clear #1 winner goes to match
    const finalSession = mgr.advanceToTop3(host.id)
    expect(finalSession.phase).toBe('match')
    expect(finalSession.matchId).toBe(firstId)
    expect(finalSession.open).toBe(false)
  })

  it('transitions to Top 3 on tie when host clicks See Results, and lets host choose', () => {
    const mgr = new RoomManager()
    const room = mgr.createRoom(host)
    mgr.joinRoom(guest, room.code)
    mgr.updateHostFilters(host.id, { deckSize: 6 })

    const started = mgr.startRound(host.id)
    const [r0, r1] = started.resInfo

    mgr.likeRestaurant(host.id, r0.id)
    mgr.likeRestaurant(guest.id, r1.id)
    mgr.finishSwiping(host.id)
    mgr.finishSwiping(guest.id)

    const results = mgr.advanceToTop3(host.id)
    expect(results.phase).toBe('top3')
    expect(results.top3?.choices.length).toBe(3)

    const matched = mgr.chooseWinner(host.id, 0)
    expect(matched.phase).toBe('match')
    expect(matched.matchId).toBe(results.top3?.choices[0])
  })

  it('reassigns host when host leaves and deletes room when empty', () => {
    const mgr = new RoomManager()
    const room = mgr.createRoom(host)
    mgr.joinRoom(guest, room.code)

    const afterHostLeave = mgr.leaveRoom(host.id)
    expect(afterHostLeave?.session?.host).toBe(guest.id)

    const afterGuestLeave = mgr.leaveRoom(guest.id)
    expect(afterGuestLeave?.session).toBeNull()
    expect(mgr.getRoom(room.code)).toBeUndefined()
  })

  it('computes sorted Top 3 correctly', () => {
    const res = computeTop3({ a: 1, b: 4, c: 2, d: 3 })
    expect(res.choices).toEqual(['b', 'd', 'c'])
    expect(res.likes).toEqual([4, 3, 2])
  })

  it('requires valid inviteToken for guest join and blocks guests from creating rooms', () => {
    const mgr = new RoomManager()
    const room = mgr.createRoom(host)
    expect(room.inviteToken).toBeTruthy()

    const qrGuest: AuthUser = {
      id: 'g1',
      email: 'g1@guest.wechews.app',
      displayName: 'QR Guest',
      avatarKey: 'Bento',
      isGuest: true,
    }

    expect(() => mgr.createRoom(qrGuest)).toThrow()
    expect(() => mgr.joinRoom(qrGuest, room.code, 'wrong_token')).toThrow()

    const joined = mgr.joinRoom(qrGuest, room.code, room.inviteToken)
    expect(joined.members[qrGuest.id].displayName).toBe('QR Guest')
    expect(joined.members[qrGuest.id].viaInvite).toBe(room.inviteToken)
  })

  it('localizes mock restaurants around a non-SF location when filters change', () => {
    const mgr = new RoomManager()
    mgr.createRoom(host)
    mgr.updateHostFilters(host.id, {
      latitude: 30.2672,
      longitude: -97.7431,
      radiusMiles: 8,
      locationLabel: 'Austin, Texas',
      deckSize: 5,
    })

    const started = mgr.startRound(host.id)
    expect(started.resInfo).toHaveLength(5)
    for (const r of started.resInfo) {
      expect(r.city).toBe('Austin')
      expect(Math.abs(r.latitude - 30.2672)).toBeLessThan(0.5)
      expect(Math.abs(r.longitude - -97.7431)).toBeLessThan(0.5)
    }
  })
})
