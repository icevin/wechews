import { Check, Copy, Link2, QrCode, Share2, X } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { useEffect, useId, useState } from 'react'
import { useAppStore } from '../store/useAppStore'
import { formatRoomCode, getRoomShareUrl } from '../utils/assets'

interface ShareRoomModalProps {
  code: string
  inviteToken?: string
  open: boolean
  onClose: () => void
}

export function ShareRoomModal({ code, inviteToken, open, onClose }: ShareRoomModalProps) {
  const addToast = useAppStore((s) => s.addToast)
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null)
  const titleId = useId()

  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onClose])

  if (!open) return null

  const shareUrl = getRoomShareUrl(code, inviteToken)

  const copyText = async (value: string, type: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(value)
      setCopiedType(type)
      addToast(type === 'code' ? 'Room code copied!' : 'Invite link copied!', 'success')
      setTimeout(() => setCopiedType(null), 2000)
    } catch {
      addToast('Could not access clipboard.', 'error')
    }
  }

  const nativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Join my WeChews room!',
          text: `Let's decide where to eat! Join room ${code} on WeChews:`,
          url: shareUrl,
        })
        return
      } catch {
        // User cancelled or share failed; fall back to copy
      }
    }
    await copyText(shareUrl, 'link')
  }

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-black/50 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="w-full rounded-t-3xl bg-white px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-5 shadow-2xl sm:max-w-sm sm:rounded-2xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <QrCode className="h-5 w-5 text-[var(--color-brand)]" aria-hidden="true" />
            <h2 id={titleId} className="text-lg font-bold text-[var(--color-ink)]">
              Invite to Room
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-full text-[var(--color-ink-secondary)] transition hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-ink)]"
            aria-label="Close invite dialog"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* QR Code */}
        <div className="flex flex-col items-center rounded-2xl bg-[var(--color-canvas)] px-5 py-6">
          <QRCodeSVG
            value={shareUrl}
            size={180}
            bgColor="#FFF7F5"
            fgColor="#1A1615"
            level="M"
            includeMargin={false}
          />
          <p className="mt-4 max-w-[24ch] text-center text-xs leading-relaxed text-[var(--color-ink-secondary)]">
            Scan with any phone camera or the WeChews QR scanner
          </p>
        </div>

        {/* 6-Digit Room Code */}
        <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-[var(--color-border-warm)] px-4 py-3">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[var(--color-ink-muted)]">Room Code</div>
            <div className="whitespace-nowrap text-2xl font-black tracking-[0.08em] text-[var(--color-ink)]">
              {formatRoomCode(code)}
            </div>
          </div>
          <button
            type="button"
            onClick={() => copyText(code, 'code')}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-[var(--color-surface-subtle)] px-3.5 text-xs font-bold text-[var(--color-ink)] transition hover:bg-[#F3E5E1] active:scale-[0.98]"
          >
            {copiedType === 'code' ? (
              <>
                <Check className="h-4 w-4 text-emerald-700" /> Copied
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" /> Copy
              </>
            )}
          </button>
        </div>

        {/* Share Link Actions */}
        <div className="mt-3 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => copyText(shareUrl, 'link')}
            className="flex min-h-[46px] items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-[var(--color-border-warm)] px-3 text-sm font-bold text-[var(--color-ink)] transition hover:bg-[var(--color-surface-subtle)] active:scale-[0.98]"
          >
            {copiedType === 'link' ? (
              <>
                <Check className="h-4 w-4 text-emerald-700" /> Copied
              </>
            ) : (
              <>
                <Link2 className="h-4 w-4" /> Copy Link
              </>
            )}
          </button>
          <button
            type="button"
            onClick={nativeShare}
            className="flex min-h-[46px] items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[var(--color-brand)] px-3 text-sm font-bold text-white transition hover:bg-[var(--color-brand-dark)] active:scale-[0.98]"
          >
            <Share2 className="h-4 w-4" /> Share
          </button>
        </div>
      </div>
    </div>
  )
}
