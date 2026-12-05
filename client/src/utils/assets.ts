import type { CuisineCategory } from '@wechews/shared'

const CUISINE_GROUP_IMAGE: Record<CuisineCategory, string> = {
  American: 'Hamburger',
  European: 'Pizza',
  'Latin American': 'Mexican',
  Mediterranean: 'Greek',
  'South Asian': 'Indian',
  'Southeast Asian': 'Thai',
  'Pacific Islander': 'Hawaiian',
  'East Asian': 'Sushi',
  'Middle Eastern': 'Halal_Middle_Eastern',
  African: 'Ethiopian',
}

export function getCardImageUrl(imageKey: string): string {
  return `./assets/cards/${imageKey || 'General1'}.png`
}

export function getMatchCardImageUrl(imageKey: string): string {
  return `./assets/matchcard/${imageKey || 'General1'}.png`
}

export function getAvatarImageUrl(avatarKey: string): string {
  return `./assets/images/${avatarKey || 'Pizza'}.png`
}

export function getCuisineThumbUrl(category: CuisineCategory): string {
  return `./assets/images/${CUISINE_GROUP_IMAGE[category]}.png`
}

export function getStarImageUrl(rating: number): string {
  const clamped = Math.max(0, Math.min(5, Math.round(rating * 2) / 2))
  return `./assets/stars/${clamped}.png`
}

export function extractRoomCode(input: string): string | null {
  const trimmed = input.trim()
  if (/^\d{6}$/.test(trimmed)) return trimmed
  const urlMatch = trimmed.match(/\/(?:join|group)\/(\d{6})/)
  if (urlMatch) return urlMatch[1]
  const anySix = trimmed.match(/\b(\d{6})\b/)
  return anySix ? anySix[1] : null
}

export function extractRoomInvite(input: string): { code: string; inviteToken?: string } | null {
  const code = extractRoomCode(input)
  if (!code) return null
  const tokenMatch = input.match(/[?&]t=([A-Za-z0-9_-]+)/)
  return { code, inviteToken: tokenMatch ? tokenMatch[1] : undefined }
}

export function formatRoomCode(code: string): string {
  if (code.length === 6) {
    return `${code.slice(0, 3)} ${code.slice(3)}`
  }
  return code
}

export function getRoomShareUrl(code: string, inviteToken?: string): string {
  const suffix = inviteToken ? `?t=${encodeURIComponent(inviteToken)}` : ''
  try {
    const base = new URL('./', document.baseURI || window.location.href)
    const basePath = base.pathname.endsWith('/') ? base.pathname : `${base.pathname}/`
    return `${base.origin}${basePath}#/join/${code}${suffix}`
  } catch {
    return `http://localhost:5000/#/join/${code}${suffix}`
  }
}
