import { Check, Copy, Link2, QrCode, Share2, X } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { useState } from 'react'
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
        className="w-full rounded-t-3xl bg-white p-6 shadow-2xl sm:max-w-sm sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <QrCode className="h-5 w-5 text-[#F15763]" />
            <h2 className="text-lg font-bold text-neutral-900">Invite to Room</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* QR Code */}
        <div className="flex flex-col items-center rounded-2xl border border-neutral-100 bg-[#FFF7F5] p-5">
          <div className="rounded-2xl bg-white p-3.5 shadow-sm">
            <QRCodeSVG
              value={shareUrl}
              size={184}
              bgColor="#FFFFFF"
              fgColor="#1A1A1A"
              level="M"
              includeMargin={false}
            />
          </div>
          <p className="mt-3 text-center text-xs text-neutral-500">
            Scan with any phone camera or the WeChews QR scanner
          </p>
        </div>

        {/* 6-Digit Room Code */}
        <div className="mt-4 flex items-center justify-between rounded-2xl border border-neutral-200 px-4 py-3">
          <div>
            <div className="text-[11px] font-medium uppercase tracking-wider text-neutral-400">
              Room Code
            </div>
            <div className="text-2xl font-black tracking-widest text-neutral-900">
              {formatRoomCode(code)}
            </div>
          </div>
          <button
            type="button"
            onClick={() => copyText(code, 'code')}
            className="flex items-center gap-1.5 rounded-xl bg-neutral-100 px-3 py-2 text-xs font-semibold text-neutral-700 hover:bg-neutral-200"
          >
            {copiedType === 'code' ? (
              <>
                <Check className="h-4 w-4 text-emerald-600" /> Copied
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
            className="flex items-center justify-center gap-2 rounded-2xl border border-neutral-200 py-3 text-sm font-semibold text-neutral-800 hover:bg-neutral-50"
          >
            {copiedType === 'link' ? (
              <>
                <Check className="h-4 w-4 text-emerald-600" /> Link Copied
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
            className="flex items-center justify-center gap-2 rounded-2xl bg-[#F15763] py-3 text-sm font-semibold text-white shadow-sm hover:bg-[#D93E4A]"
          >
            <Share2 className="h-4 w-4" /> Share
          </button>
        </div>
      </div>
    </div>
  )
}
