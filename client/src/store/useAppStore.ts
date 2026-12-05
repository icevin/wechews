import type { AuthSession, SessionState } from '@wechews/shared'
import { create } from 'zustand'
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware'

const memoryStorage = new Map<string, string>()

const safeStorage: StateStorage = {
  getItem: (name) => {
    try {
      return window.localStorage.getItem(name)
    } catch {
      return memoryStorage.get(name) ?? null
    }
  },
  setItem: (name, value) => {
    try {
      window.localStorage.setItem(name, value)
    } catch {
      memoryStorage.set(name, value)
    }
  },
  removeItem: (name) => {
    try {
      window.localStorage.removeItem(name)
    } catch {
      memoryStorage.delete(name)
    }
  },
}

export interface ToastMessage {
  id: string
  text: string
  tone: 'info' | 'success' | 'error'
}

interface AppState {
  auth: AuthSession | null
  pendingJoinCode: string | null
  session: SessionState | null
  socketConnected: boolean
  toasts: ToastMessage[]

  setAuth: (auth: AuthSession | null) => void
  setPendingJoinCode: (code: string | null) => void
  setSession: (session: SessionState | null) => void
  setSocketConnected: (connected: boolean) => void
  addToast: (text: string, tone?: ToastMessage['tone']) => void
  dismissToast: (id: string) => void
  clearAll: () => void
}

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      auth: null,
      pendingJoinCode: null,
      session: null,
      socketConnected: false,
      toasts: [],

      setAuth: (auth) => set({ auth }),
      setPendingJoinCode: (pendingJoinCode) => set({ pendingJoinCode }),
      setSession: (session) => set({ session }),
      setSocketConnected: (socketConnected) => set({ socketConnected }),

      addToast: (text, tone = 'info') => {
        const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
        const filtered = get().toasts.filter((t) => t.text !== text)
        set({ toasts: [...filtered.slice(-1), { id, text, tone }] })
        setTimeout(() => {
          set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }))
        }, 3500)
      },

      dismissToast: (id) =>
        set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

      clearAll: () =>
        set({
          auth: null,
          session: null,
          pendingJoinCode: null,
          socketConnected: false,
        }),
    }),
    {
      name: 'wechews-auth-v2',
      storage: createJSONStorage(() => safeStorage),
      partialize: (state) => ({
        auth: state.auth,
        pendingJoinCode: state.pendingJoinCode,
      }),
    },
  ),
)
