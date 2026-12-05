import type { AuthSession, AuthUser, RequestTokenResponse } from '@wechews/shared'

async function handleJson<T>(res: Response): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as { error?: string } & T
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`)
  }
  return data
}

export async function requestAuthToken(
  email: string,
  displayName?: string,
): Promise<RequestTokenResponse> {
  const res = await fetch('./api/auth/request-token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, displayName }),
  })
  return handleJson<RequestTokenResponse>(res)
}

export async function verifyAuthToken(email: string, token: string): Promise<AuthSession> {
  const res = await fetch('./api/auth/verify-token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, token }),
  })
  return handleJson<AuthSession>(res)
}

export async function signInAsGuest(
  code: string,
  inviteToken: string,
  displayName: string,
): Promise<AuthSession> {
  const res = await fetch('./api/auth/guest', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code, inviteToken, displayName }),
  })
  return handleJson<AuthSession>(res)
}

export async function fetchCurrentUser(token: string): Promise<AuthUser | null> {
  const res = await fetch('./api/auth/me', {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!res.ok) return null
  const data = (await res.json()) as { user: AuthUser }
  return data.user
}

export async function logoutSession(token: string): Promise<void> {
  await fetch('./api/auth/logout', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  }).catch(() => {})
}
