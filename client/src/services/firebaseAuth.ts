import { AVATAR_KEYS, type AuthSession, type AuthUser } from '@wechews/shared'
import {
  isSignInWithEmailLink,
  onAuthStateChanged,
  sendSignInLinkToEmail,
  signInAnonymously,
  signInWithEmailLink,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth'
import { getFirebaseServices } from './firebase'

const PENDING_EMAIL_KEY = 'wechews_fb_email'
const PENDING_NAME_KEY = 'wechews_fb_name'

function pickAvatarForSeed(seed: string): string {
  let hash = 0
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0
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

export function toAuthUser(user: User, fallbackName?: string): AuthUser {
  const isGuest = user.isAnonymous
  const email = user.email ?? `${user.uid.slice(0, 8)}@guest.wechews.app`
  return {
    id: user.uid,
    email,
    displayName:
      user.displayName || fallbackName || (isGuest ? 'Guest' : defaultDisplayName(email)),
    avatarKey: pickAvatarForSeed(isGuest ? user.uid : email),
    isGuest,
  }
}

export async function signInFirebaseGuest(displayName: string): Promise<AuthSession> {
  const services = getFirebaseServices()
  if (!services) throw new Error('Firebase is not configured.')

  const trimmed = displayName.trim().slice(0, 24) || 'Guest'
  const cred = await signInAnonymously(services.auth)
  await updateProfile(cred.user, { displayName: trimmed }).catch(() => {})
  const token = await cred.user.getIdToken()
  return {
    token,
    user: toAuthUser(cred.user, trimmed),
  }
}

export async function sendFirebaseEmailLink(
  rawEmail: string,
  displayName?: string,
): Promise<void> {
  const services = getFirebaseServices()
  if (!services) throw new Error('Firebase is not configured.')

  const email = rawEmail.trim().toLowerCase()
  const actionCodeSettings = {
    url: window.location.href,
    handleCodeInApp: true,
  }

  await sendSignInLinkToEmail(services.auth, email, actionCodeSettings)
  try {
    window.localStorage.setItem(PENDING_EMAIL_KEY, email)
    if (displayName?.trim()) {
      window.localStorage.setItem(PENDING_NAME_KEY, displayName.trim().slice(0, 24))
    } else {
      window.localStorage.removeItem(PENDING_NAME_KEY)
    }
  } catch {
    // Ignore storage errors in restricted iframes
  }
}

export async function completeFirebaseEmailLinkIfPresent(): Promise<AuthSession | null> {
  const services = getFirebaseServices()
  if (!services) return null

  const href = window.location.href
  if (!isSignInWithEmailLink(services.auth, href)) return null

  let email: string | null = null
  let savedName: string | undefined
  try {
    email = window.localStorage.getItem(PENDING_EMAIL_KEY)
    savedName = window.localStorage.getItem(PENDING_NAME_KEY) ?? undefined
  } catch {
    // ignore
  }

  if (!email) {
    email = window.prompt('Please confirm your email address to finish signing in:')
  }
  if (!email) return null

  const cred = await signInWithEmailLink(services.auth, email, href)
  if (savedName && !cred.user.displayName) {
    await updateProfile(cred.user, { displayName: savedName }).catch(() => {})
  }

  try {
    window.localStorage.removeItem(PENDING_EMAIL_KEY)
    window.localStorage.removeItem(PENDING_NAME_KEY)
  } catch {
    // ignore
  }

  try {
    const cleanUrl = `${window.location.origin}${window.location.pathname}${window.location.hash}`
    window.history.replaceState({}, document.title, cleanUrl)
  } catch {
    // ignore
  }

  const token = await cred.user.getIdToken()
  return {
    token,
    user: toAuthUser(cred.user, savedName),
  }
}

export function subscribeFirebaseAuth(
  onChange: (session: AuthSession | null) => void,
): () => void {
  const services = getFirebaseServices()
  if (!services) return () => {}

  return onAuthStateChanged(services.auth, async (user) => {
    if (!user) {
      onChange(null)
      return
    }
    const token = await user.getIdToken()
    onChange({ token, user: toAuthUser(user) })
  })
}

export async function signOutFirebase(): Promise<void> {
  const services = getFirebaseServices()
  if (!services) return
  await signOut(services.auth)
}
