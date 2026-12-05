import { AnimatePresence, motion } from 'motion/react'
import { X } from 'lucide-react'
import type { ReactNode } from 'react'
import { isMockRestaurantsEnabled } from '../services/restaurantSearch'
import { useAppStore } from '../store/useAppStore'

interface AppShellProps {
  children: ReactNode
}

export function AppShell({ children }: AppShellProps) {
  const toasts = useAppStore((s) => s.toasts)
  const dismissToast = useAppStore((s) => s.dismissToast)
  const mockMode = isMockRestaurantsEnabled()

  return (
    <div className="relative flex min-h-[100dvh] w-full flex-col overflow-x-clip bg-[var(--color-canvas)] text-[var(--color-ink)]">
      {mockMode && (
        <div className="bg-amber-400 px-3 py-1 text-center text-xs font-bold text-[#1A1615]">
          TEST ENVIRONMENT · Using Mock Restaurant Data
        </div>
      )}
      {children}

      {/* Global Toast Overlay */}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="pointer-events-none fixed inset-x-3 top-3 z-50 mx-auto flex max-w-sm flex-col gap-2 safe-top sm:left-auto sm:right-4 sm:top-4 sm:mx-0 sm:w-full"
      >
        <AnimatePresence>
          {toasts.map((toast) => (
            <motion.div
              key={toast.id}
              role={toast.tone === 'error' ? 'alert' : 'status'}
              initial={{ opacity: 0, y: -10, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.98 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              className={`pointer-events-auto flex items-center justify-between gap-2.5 rounded-xl py-2 pl-3.5 pr-1.5 text-xs font-semibold shadow-lg sm:text-sm ${
                toast.tone === 'error'
                  ? 'bg-red-700 text-white'
                  : toast.tone === 'success'
                    ? 'bg-emerald-700 text-white'
                    : 'bg-[#1A1615] text-white'
              }`}
            >
              <span className="leading-snug">{toast.text}</span>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white/80 transition hover:bg-white/15 hover:text-white"
                aria-label="Dismiss notification"
              >
                <X className="h-4 w-4" />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  )
}
