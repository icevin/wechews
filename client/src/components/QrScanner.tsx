import { Html5Qrcode } from 'html5-qrcode'
import { CameraOff } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { extractRoomCode } from '../utils/assets'

interface QrScannerProps {
  onDetected: (code: string) => void
}

export function QrScanner({ onDetected }: QrScannerProps) {
  const rawId = useId()
  const regionId = `qr-reader-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`
  const [error, setError] = useState<string | null>(null)
  const detectedRef = useRef(false)

  useEffect(() => {
    let mounted = true
    const scanner = new Html5Qrcode(regionId)
    let started = false

    scanner
      .start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        (decodedText) => {
          if (detectedRef.current) return
          const code = extractRoomCode(decodedText)
          if (code) {
            detectedRef.current = true
            onDetected(decodedText)
          }
        },
        () => {
          // Ignore per-frame decode misses
        },
      )
      .then(() => {
        started = true
      })
      .catch((err: unknown) => {
        if (!mounted) return
        const msg =
          err instanceof Error && err.message
            ? err.message
            : 'Camera access unavailable. Use the 6-digit code tab instead.'
        setError(msg)
      })

    return () => {
      mounted = false
      if (started) {
        scanner
          .stop()
          .then(() => scanner.clear())
          .catch(() => {})
      }
    }
  }, [regionId, onDetected])

  if (error) {
    return (
      <div
        role="alert"
        className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[var(--color-border-warm)] bg-[var(--color-canvas)] p-6 text-center"
      >
        <CameraOff className="mb-2 h-8 w-8 text-[var(--color-ink-muted)]" aria-hidden="true" />
        <p className="text-sm font-bold text-[var(--color-ink)]">Camera not available</p>
        <p className="mt-1 text-xs leading-relaxed text-[var(--color-ink-secondary)]">{error}</p>
      </div>
    )
  }

  return (
    <div className="overflow-hidden rounded-xl border border-[var(--color-border-warm)] bg-[#1A1615]">
      <div id={regionId} className="min-h-[240px] w-full" />
      <p className="bg-[#1A1615] px-3 py-2.5 text-center text-xs font-medium text-white/85">
        Point your camera at a friend&apos;s WeChews QR code
      </p>
    </div>
  )
}
