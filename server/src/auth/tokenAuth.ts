import crypto from 'node:crypto'
import { AVATAR_KEYS, type AuthSession, type AuthUser, type RequestTokenResponse } from '../../../shared/src/index.js'

interface PendingToken {
  email: string
  displayName?: string
  token: string
  expiresAt: number
}

const TOKEN_TTL_MS = 10 * 60 * 1000 // 10 minutes

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function pickAvatarForEmail(email: string): string {
  let hash = 0
  for (let i = 0; i < email.length; i++) {
    hash = (hash * 31 + email.charCodeAt(i)) >>> 0
  }
  return AVATAR_KEYS[hash % AVATAR_KEYS.length]
}

function defaultDisplayName(email: string): string {
  const local = email.split('@')[0] ?? 'Guest'
  const cleaned = local.replace(/[._-]+/g, ' ').trim()
  if (!cleaned) return 'Guest'
  return cleaned
    .split(/\s+/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')
    .slice(0, 24)
}

export class TokenAuthService {
  private pendingTokens = new Map<string, PendingToken>()
  private sessions = new Map<string, AuthUser>()
  private usersByEmail = new Map<string, AuthUser>()

  requestToken(rawEmail: string, rawDisplayName?: string): RequestTokenResponse {
    const email = rawEmail.trim().toLowerCase()
    if (!EMAIL_REGEX.test(email)) {
      throw new Error('Please enter a valid email address.')
    }

    const token = String(crypto.randomInt(100000, 1000000))
    const displayName = rawDisplayName?.trim().slice(0, 24) || undefined

    this.pendingTokens.set(email, {
      email,
      displayName,
      token,
      expiresAt: Date.now() + TOKEN_TTL_MS,
    })

    return {
      email,
      expiresInSeconds: Math.floor(TOKEN_TTL_MS / 1000),
      demoToken: token,
    }
  }

  verifyToken(rawEmail: string, rawToken: string): AuthSession {
    const email = rawEmail.trim().toLowerCase()
    const token = rawToken.trim()

    const pending = this.pendingTokens.get(email)
    if (!pending) {
      throw new Error('No auth token found for this email. Please request a new token.')
    }
    if (Date.now() > pending.expiresAt) {
      this.pendingTokens.delete(email)
      throw new Error('Auth token expired. Please request a new one.')
    }
    if (pending.token !== token) {
      throw new Error('Invalid auth token. Please double-check and try again.')
    }

    this.pendingTokens.delete(email)

    let user = this.usersByEmail.get(email)
    if (!user) {
      user = {
        id: `usr_${crypto.randomBytes(6).toString('hex')}`,
        email,
        displayName: pending.displayName || defaultDisplayName(email),
        avatarKey: pickAvatarForEmail(email),
      }
      this.usersByEmail.set(email, user)
    } else if (pending.displayName) {
      user = { ...user, displayName: pending.displayName }
      this.usersByEmail.set(email, user)
    }

    const sessionToken = crypto.randomBytes(24).toString('hex')
    this.sessions.set(sessionToken, user)

    return { token: sessionToken, user }
  }

  resolveSession(sessionToken: string | undefined | null): AuthUser | null {
    if (!sessionToken) return null
    return this.sessions.get(sessionToken) ?? null
  }

  createGuestSession(rawDisplayName: string): AuthSession {
    const displayName = rawDisplayName.trim().slice(0, 24) || 'Guest'
    const guestId = `gst_${crypto.randomBytes(6).toString('hex')}`
    const user: AuthUser = {
      id: guestId,
      email: `${guestId}@guest.wechews.app`,
      displayName,
      avatarKey: pickAvatarForEmail(guestId),
      isGuest: true,
    }
    const sessionToken = crypto.randomBytes(24).toString('hex')
    this.sessions.set(sessionToken, user)
    return { token: sessionToken, user }
  }

  revokeSession(sessionToken: string): void {
    this.sessions.delete(sessionToken)
  }
}
