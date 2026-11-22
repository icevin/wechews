import { Component, StrictMode, type ErrorInfo, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './index.css'

class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('WeChews render error:', error, info)
  }

  render() {
    if (this.state.error) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-[#FFF7F5] p-6 text-center">
          <h1 className="text-xl font-bold text-[#F15763]">Something went wrong</h1>
          <p className="mt-2 max-w-md rounded-xl bg-white p-3 text-xs text-neutral-600 shadow">
            {this.state.error.message}
          </p>
        </div>
      )
    }
    return this.props.children
  }
}

// Safely register PWA service worker (guarded for restricted iframes)
try {
  if ('serviceWorker' in navigator && window.self === window.top) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {})
    })
  }
} catch {
  // Ignore in sandboxed iframe environments
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
)
