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
    <div className="relative flex min-h-[100dvh] w-full flex-col bg-[#FFF7F5] text-neutral-900">
      {mockMode && (
        <div className="bg-amber-400 px-3 py-1 text-center text-[11px] font-bold text-neutral-900">
          TEST ENVIRONMENT · Using Mock Restaurant Data
        </div>
      )}
      {children}

      {/* Global Toast Overlay */}
      <div className="pointer-events-none fixed inset-x-4 top-4 z-50 mx-auto flex max-w-md flex-col gap-2 safe-top">
        <AnimatePresence>
          {toasts.map((toast) => (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: -12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.96 }}
              className={`pointer-events-auto flex items-center justify-between gap-3 rounded-2xl px-4 py-3 text-sm font-medium shadow-lg backdrop-blur-md ${
                toast.tone === 'error'
                  ? 'bg-red-600/95 text-white'
                  : toast.tone === 'success'
                    ? 'bg-emerald-600/95 text-white'
                    : 'bg-neutral-900/90 text-white'
              }`}
            >
              <span>{toast.text}</span>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                className="shrink-0 rounded-full p-0.5 opacity-80 hover:opacity-100"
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
