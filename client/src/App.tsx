import { useEffect, type ReactNode } from 'react'
import { HashRouter, MemoryRouter, Navigate, Route, Routes } from 'react-router'
import { AppShell } from './components/AppShell'
import { GroupPage } from './pages/GroupPage'
import { HomePage } from './pages/HomePage'
import { JoinRedirectPage } from './pages/JoinRedirectPage'
import { LoadingPage } from './pages/LoadingPage'
import { LoginPage } from './pages/LoginPage'
import { MatchPage } from './pages/MatchPage'
import { RoundPage } from './pages/RoundPage'
import { TopThreePage } from './pages/TopThreePage'
import { fetchCurrentUser } from './services/api'
import { isFirebaseEnabled } from './services/firebase'
import { completeFirebaseEmailLinkIfPresent, subscribeFirebaseAuth } from './services/firebaseAuth'
import { ensureRoomSubscription, fetchCurrentRoom } from './services/roomClient'
import { connectSocket, disconnectSocket } from './services/socket'
import { useAppStore } from './store/useAppStore'

function SafeRouter({ children }: { children: ReactNode }) {
  let canUseHashRouter = false
  try {
    const origin = window.location.origin
    if (origin && origin !== 'null' && /^https?:\/\//i.test(origin)) {
      new URL('/', origin)
      canUseHashRouter = true
    }
  } catch {
    canUseHashRouter = false
  }
  return canUseHashRouter ? <HashRouter>{children}</HashRouter> : <MemoryRouter>{children}</MemoryRouter>
}

function ProtectedRoute({ children }: { children: ReactNode }) {
  const auth = useAppStore((s) => s.auth)
  if (!auth) return <Navigate to="/login" replace />
  return <>{children}</>
}

export function App() {
  const auth = useAppStore((s) => s.auth)
  const pendingJoinCode = useAppStore((s) => s.pendingJoinCode)
  const session = useAppStore((s) => s.session)
  const socketConnected = useAppStore((s) => s.socketConnected)
  const setAuth = useAppStore((s) => s.setAuth)
  const clearAll = useAppStore((s) => s.clearAll)
  const addToast = useAppStore((s) => s.addToast)
  const useFirebase = isFirebaseEnabled()

  // Firebase Auth Email Link completion + live auth subscription
  useEffect(() => {
    if (!useFirebase) return
    void completeFirebaseEmailLinkIfPresent()
      .then((res) => {
        if (res) {
          setAuth(res)
          addToast(`Welcome, ${res.user.displayName}!`, 'success')
        }
      })
      .catch((err) => {
        addToast(err instanceof Error ? err.message : 'Sign-in link expired.', 'error')
      })

    const unsub = subscribeFirebaseAuth((fbSession) => {
      if (fbSession) {
        setAuth(fbSession)
      } else {
        clearAll()
      }
    })
    return unsub
  }, [useFirebase, setAuth, clearAll, addToast])

  // Keep Firebase room subscription attached & refresh immediately when tab/phone wakes up
  useEffect(() => {
    if (!auth?.token || !session?.code) return
    ensureRoomSubscription(session.code)

    const onWake = () => {
      if (document.visibilityState === 'visible') {
        ensureRoomSubscription(session.code)
        void fetchCurrentRoom(session.code)
      }
    }
    document.addEventListener('visibilitychange', onWake)
    window.addEventListener('focus', onWake)
    return () => {
      document.removeEventListener('visibilitychange', onWake)
      window.removeEventListener('focus', onWake)
    }
  }, [auth?.token, session?.code])

  // Local Express mode: re-validate persisted session token & connect Socket.IO
  useEffect(() => {
    if (useFirebase) return
    if (!auth?.token) {
      disconnectSocket()
      return
    }

    let cancelled = false
    fetchCurrentUser(auth.token).then((user) => {
      if (cancelled) return
      if (!user) {
        clearAll()
        disconnectSocket()
      } else {
        setAuth({ token: auth.token, user })
        connectSocket(auth.token)
        void fetchCurrentRoom()
      }
    })

    return () => {
      cancelled = true
    }
  }, [useFirebase, auth?.token, setAuth, clearAll])

  // Local Express mode: lightweight HTTP polling fallback when Socket.IO is blocked
  useEffect(() => {
    if (useFirebase || !auth?.token || !session || socketConnected) return
    const timer = setInterval(() => {
      void fetchCurrentRoom()
    }, 1500)
    return () => clearInterval(timer)
  }, [useFirebase, auth?.token, session?.code, socketConnected])

  return (
    <SafeRouter>
      <AppShell>
        <Routes>
          <Route
            path="/login"
            element={
              auth ? (
                <Navigate to={pendingJoinCode ? `/join/${pendingJoinCode}` : '/'} replace />
              ) : (
                <LoginPage />
              )
            }
          />
          <Route path="/join/:code" element={<JoinRedirectPage />} />
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <HomePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/group/:code"
            element={
              <ProtectedRoute>
                <GroupPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/round/:code"
            element={
              <ProtectedRoute>
                <RoundPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/loading/:code"
            element={
              <ProtectedRoute>
                <LoadingPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/top3/:code"
            element={
              <ProtectedRoute>
                <TopThreePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/match/:code"
            element={
              <ProtectedRoute>
                <MatchPage />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AppShell>
    </SafeRouter>
  )
}

export default App
