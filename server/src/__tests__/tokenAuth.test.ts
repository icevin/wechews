import { describe, expect, it } from 'vitest'
import { TokenAuthService } from '../auth/tokenAuth.js'

describe('TokenAuthService', () => {
  it('issues a 6-digit demo token and verifies it into a session', () => {
    const auth = new TokenAuthService()
    const req = auth.requestToken('Alex.Chef@Example.com', 'Alex')
    expect(req.email).toBe('alex.chef@example.com')
    expect(req.demoToken).toMatch(/^\d{6}$/)

    const session = auth.verifyToken('alex.chef@example.com', req.demoToken)
    expect(session.user.email).toBe('alex.chef@example.com')
    expect(session.user.displayName).toBe('Alex')
    expect(session.token.length).toBeGreaterThan(16)

    const resolved = auth.resolveSession(session.token)
    expect(resolved?.id).toBe(session.user.id)
  })

  it('rejects invalid email and wrong token', () => {
    const auth = new TokenAuthService()
    expect(() => auth.requestToken('not-an-email')).toThrow()

    auth.requestToken('maya@example.com')
    expect(() => auth.verifyToken('maya@example.com', '000000')).toThrow()
  })

  it('revokes session on logout', () => {
    const auth = new TokenAuthService()
    const req = auth.requestToken('kevin@example.com')
    const session = auth.verifyToken('kevin@example.com', req.demoToken)
    auth.revokeSession(session.token)
    expect(auth.resolveSession(session.token)).toBeNull()
  })
})
