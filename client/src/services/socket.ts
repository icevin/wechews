import type { ClientToServerEvents, ServerToClientEvents } from '@wechews/shared'
import { io, type Socket } from 'socket.io-client'
import { useAppStore } from '../store/useAppStore'

type TypedSocket = Socket<ServerToClientEvents, ClientToServerEvents>

let socketInstance: TypedSocket | null = null
let activeToken: string | null = null

function resolveSocketEndpoint(): { url?: string; path: string } {
  try {
    const base = new URL('./', document.baseURI || window.location.href)
    const basePath = base.pathname.endsWith('/') ? base.pathname : `${base.pathname}/`
    return {
      url: base.origin,
      path: `${basePath}socket.io`,
    }
  } catch {
    return {
      url: undefined,
      path: '/socket.io',
    }
  }
}

export function connectSocket(token: string): TypedSocket {
  if (socketInstance && activeToken === token) {
    if (!socketInstance.connected) {
      socketInstance.connect()
    }
    return socketInstance
  }

  disconnectSocket()
  activeToken = token

  const { url, path } = resolveSocketEndpoint()

  const socket: TypedSocket = io(url, {
    path,
    auth: { token },
    autoConnect: true,
    reconnection: true,
    reconnectionAttempts: 10,
    reconnectionDelay: 1000,
    transports: ['polling', 'websocket'],
  })

  socket.on('connect', () => {
    useAppStore.getState().setSocketConnected(true)
  })

  socket.on('disconnect', () => {
    useAppStore.getState().setSocketConnected(false)
  })

  socket.on('connect_error', (err) => {
    useAppStore.getState().setSocketConnected(false)
    if (err.message === 'UNAUTHORIZED') {
      useAppStore.getState().clearAll()
      useAppStore.getState().addToast('Session expired. Please sign in again.', 'error')
    }
  })

  socket.on('room:update', (session) => {
    useAppStore.getState().setSession(session)
  })

  socket.on('room:reconnected', (session) => {
    useAppStore.getState().setSession(session)
  })

  socket.on('room:kicked', () => {
    useAppStore.getState().setSession(null)
    useAppStore.getState().addToast('You were removed from the room by the host.', 'info')
  })

  socket.on('room:error', ({ message }) => {
    useAppStore.getState().addToast(message, 'error')
  })

  socketInstance = socket
  return socket
}

export function getSocket(): TypedSocket | null {
  return socketInstance
}

export function disconnectSocket(): void {
  if (socketInstance) {
    socketInstance.removeAllListeners()
    socketInstance.disconnect()
    socketInstance = null
    activeToken = null
  }
  useAppStore.getState().setSocketConnected(false)
}
