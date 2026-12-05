import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import cors from 'cors'
import express, { type NextFunction, type Request, type Response } from 'express'
import { Server } from 'socket.io'
import type {
  AuthUser,
  ClientToServerEvents,
  CuisineCategory,
  ServerToClientEvents,
  SessionFilters,
  SessionState,
} from '../../shared/src/index.js'
import { TokenAuthService } from './auth/tokenAuth.js'
import { RoomManager } from './rooms/roomManager.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const PORT = Number(process.env.PORT) || 5000

const app = express()
app.use(cors())
app.use(express.json())

const authService = new TokenAuthService()
const roomManager = new RoomManager()

const server = http.createServer(app)
const io = new Server<ClientToServerEvents, ServerToClientEvents>(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
  },
})

// Track socket ids per user for kick notifications
const userSockets = new Map<string, Set<string>>()

function emitRoomUpdate(session: SessionState): void {
  io.in(session.code).emit('room:update', session)
}

function scheduleBotSwipes(roomCode: string): void {
  const session = roomManager.getRoom(roomCode)
  if (!session || session.phase !== 'round') return

  const bots = Object.values(session.members).filter((m) => m.isBot)
  for (const bot of bots) {
    let idx = 0
    const step = () => {
      const current = roomManager.getRoom(roomCode)
      if (!current || current.phase !== 'round' || !current.members[bot.id]) return

      if (idx >= current.resInfo.length) {
        const updated = roomManager.finishSwiping(bot.id)
        emitRoomUpdate(updated)
        return
      }

      const card = current.resInfo[idx]
      idx++
      const shouldLike = Math.random() < 0.55
      const updated = shouldLike
        ? roomManager.likeRestaurant(bot.id, card.id)
        : roomManager.dislikeRestaurant(bot.id, card.id)

      emitRoomUpdate(updated)

      if (updated.phase === 'round') {
        setTimeout(step, 900 + Math.floor(Math.random() * 900))
      }
    }

    setTimeout(step, 1200 + Math.floor(Math.random() * 800))
  }
}

interface AuthedRequest extends Request {
  user?: AuthUser
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : undefined
  const user = authService.resolveSession(token)
  if (!user) {
    res.status(401).json({ error: 'Unauthorized' })
    return
  }
  req.user = user
  next()
}

// REST API: Health & Email + Auth Token
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'wechews-server' })
})

app.post('/api/auth/request-token', (req, res) => {
  try {
    const { email, displayName } = req.body as { email?: string; displayName?: string }
    if (!email) {
      res.status(400).json({ error: 'Email is required.' })
      return
    }
    const result = authService.requestToken(email, displayName)
    res.json(result)
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to request token.' })
  }
})

app.post('/api/auth/verify-token', (req, res) => {
  try {
    const { email, token } = req.body as { email?: string; token?: string }
    if (!email || !token) {
      res.status(400).json({ error: 'Email and auth token are required.' })
      return
    }
    const session = authService.verifyToken(email, token)
    res.json(session)
  } catch (err) {
    res.status(401).json({ error: err instanceof Error ? err.message : 'Invalid auth token.' })
  }
})

app.post('/api/auth/guest', (req, res) => {
  try {
    const { code, inviteToken, displayName } = req.body as {
      code?: string
      inviteToken?: string
      displayName?: string
    }
    if (!code || !inviteToken) {
      res.status(400).json({ error: 'A valid invite link or QR code is required for guest join.' })
      return
    }
    const room = roomManager.getRoom(code.trim())
    if (!room || room.inviteToken !== inviteToken) {
      res.status(401).json({ error: 'Invalid or expired invite link.' })
      return
    }
    const session = authService.createGuestSession(displayName || 'Guest')
    res.json(session)
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to join as guest.' })
  }
})

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
  res.json({ user: req.user })
})

app.post('/api/auth/logout', (req, res) => {
  const authHeader = req.headers.authorization
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : undefined
  if (token) {
    authService.revokeSession(token)
  }
  res.json({ ok: true })
})

// REST API: Rooms (works identically alongside Socket.IO for 100% proxy compatibility)
app.get('/api/rooms/current', requireAuth, (req: AuthedRequest, res) => {
  const session = roomManager.getSessionForUser(req.user!.id)
  res.json({ session })
})

app.post('/api/rooms', requireAuth, (req: AuthedRequest, res) => {
  try {
    const session = roomManager.createRoom(req.user!)
    for (const sid of userSockets.get(req.user!.id) ?? []) {
      io.sockets.sockets.get(sid)?.join(session.code)
    }
    emitRoomUpdate(session)
    res.json({ session })
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to create room.' })
  }
})

app.post('/api/rooms/join', requireAuth, (req: AuthedRequest, res) => {
  try {
    const { code, inviteToken } = req.body as { code?: string; inviteToken?: string }
    if (!code) {
      res.status(400).json({ error: 'Room code is required.' })
      return
    }
    const session = roomManager.joinRoom(req.user!, code, inviteToken)
    for (const sid of userSockets.get(req.user!.id) ?? []) {
      io.sockets.sockets.get(sid)?.join(session.code)
    }
    emitRoomUpdate(session)
    res.json({ session })
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to join room.' })
  }
})

app.post('/api/rooms/filters', requireAuth, (req: AuthedRequest, res) => {
  try {
    const { categories } = req.body as { categories?: CuisineCategory[] }
    const session = roomManager.submitFilters(req.user!.id, categories ?? [])
    emitRoomUpdate(session)
    res.json({ session })
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to submit filters.' })
  }
})

app.post('/api/rooms/host-filters', requireAuth, (req: AuthedRequest, res) => {
  try {
    const { filters, majority } = req.body as {
      filters?: Partial<SessionFilters>
      majority?: number
    }
    const session = roomManager.updateHostFilters(req.user!.id, filters ?? {}, majority)
    emitRoomUpdate(session)
    res.json({ session })
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to update filters.' })
  }
})

app.post('/api/rooms/add-bot', requireAuth, (req: AuthedRequest, res) => {
  try {
    const session = roomManager.addBotMember(req.user!.id)
    emitRoomUpdate(session)
    res.json({ session })
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to add bot.' })
  }
})

app.post('/api/rooms/start', requireAuth, (req: AuthedRequest, res) => {
  try {
    const { restaurants } = (req.body ?? {}) as { restaurants?: SessionState['resInfo'] }
    const session = roomManager.startRound(req.user!.id, restaurants)
    emitRoomUpdate(session)
    scheduleBotSwipes(session.code)
    res.json({ session })
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to start round.' })
  }
})

app.post('/api/rooms/like', requireAuth, (req: AuthedRequest, res) => {
  try {
    const { resId } = req.body as { resId?: string }
    if (!resId) {
      res.status(400).json({ error: 'resId is required.' })
      return
    }
    const session = roomManager.likeRestaurant(req.user!.id, resId)
    emitRoomUpdate(session)
    res.json({ session })
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to like.' })
  }
})

app.post('/api/rooms/dislike', requireAuth, (req: AuthedRequest, res) => {
  try {
    const { resId } = req.body as { resId?: string }
    if (!resId) {
      res.status(400).json({ error: 'resId is required.' })
      return
    }
    const session = roomManager.dislikeRestaurant(req.user!.id, resId)
    emitRoomUpdate(session)
    res.json({ session })
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to pass.' })
  }
})

app.post('/api/rooms/finished', requireAuth, (req: AuthedRequest, res) => {
  try {
    const session = roomManager.finishSwiping(req.user!.id)
    emitRoomUpdate(session)
    res.json({ session })
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to finish.' })
  }
})

app.post('/api/rooms/to-top3', requireAuth, (req: AuthedRequest, res) => {
  try {
    const session = roomManager.advanceToTop3(req.user!.id)
    emitRoomUpdate(session)
    res.json({ session })
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to advance.' })
  }
})

app.post('/api/rooms/choose', requireAuth, (req: AuthedRequest, res) => {
  try {
    const { index } = req.body as { index?: number }
    if (typeof index !== 'number') {
      res.status(400).json({ error: 'index is required.' })
      return
    }
    const session = roomManager.chooseWinner(req.user!.id, index)
    emitRoomUpdate(session)
    res.json({ session })
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to choose winner.' })
  }
})

app.post('/api/rooms/kick', requireAuth, (req: AuthedRequest, res) => {
  try {
    const { memberId } = req.body as { memberId?: string }
    if (!memberId) {
      res.status(400).json({ error: 'memberId is required.' })
      return
    }
    const { session, kickedId } = roomManager.kickMember(req.user!.id, memberId)
    for (const sid of userSockets.get(kickedId) ?? []) {
      const target = io.sockets.sockets.get(sid)
      target?.leave(session.code)
      target?.emit('room:kicked', { code: session.code })
    }
    emitRoomUpdate(session)
    res.json({ session })
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to remove member.' })
  }
})

app.post('/api/rooms/leave', requireAuth, (req: AuthedRequest, res) => {
  const result = roomManager.leaveRoom(req.user!.id)
  if (result) {
    for (const sid of userSockets.get(req.user!.id) ?? []) {
      io.sockets.sockets.get(sid)?.leave(result.code)
    }
    if (result.session) {
      emitRoomUpdate(result.session)
    }
  }
  res.json({ ok: true })
})

// Serve built PWA in production if client/dist exists
const clientDistCandidates = [
  path.resolve(__dirname, '../../../client/dist'),
  path.resolve(__dirname, '../../../../client/dist'),
]
const clientDist = clientDistCandidates.find((dir) => fs.existsSync(path.join(dir, 'index.html')))
if (clientDist) {
  app.use(express.static(clientDist))
  app.get('/join/:code', (req, res) => {
    const t = typeof req.query.t === 'string' ? `?t=${encodeURIComponent(req.query.t)}` : ''
    res.redirect(`/#/join/${encodeURIComponent(req.params.code)}${t}`)
  })
  app.get('/{*splat}', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/socket.io')) {
      next()
      return
    }
    res.sendFile(path.join(clientDist, 'index.html'))
  })
}

io.use((socket, next) => {
  const token = socket.handshake.auth?.token as string | undefined
  const user = authService.resolveSession(token)
  if (!user) {
    next(new Error('UNAUTHORIZED'))
    return
  }
  socket.data.user = user
  next()
})

io.on('connection', (socket) => {
  const user = socket.data.user as AuthUser

  const sockets = userSockets.get(user.id) ?? new Set<string>()
  sockets.add(socket.id)
  userSockets.set(user.id, sockets)

  const existing = roomManager.getSessionForUser(user.id)
  if (existing) {
    roomManager.setMemberConnected(user.id, true)
    socket.join(existing.code)
    socket.emit('room:reconnected', existing)
    socket.to(existing.code).emit('room:update', existing)
  }

  const handleError = (code: string, err: unknown) => {
    socket.emit('room:error', {
      code,
      message: err instanceof Error ? err.message : 'Something went wrong.',
    })
  }

  socket.on('room:create', () => {
    try {
      const session = roomManager.createRoom(user)
      socket.join(session.code)
      emitRoomUpdate(session)
    } catch (err) {
      handleError('create', err)
    }
  })

  socket.on('room:join', ({ code, inviteToken }) => {
    try {
      const session = roomManager.joinRoom(user, code, inviteToken)
      socket.join(session.code)
      emitRoomUpdate(session)
    } catch (err) {
      handleError('join', err)
    }
  })

  socket.on('room:reconnect', () => {
    const session = roomManager.getSessionForUser(user.id)
    if (session) {
      roomManager.setMemberConnected(user.id, true)
      socket.join(session.code)
      socket.emit('room:reconnected', session)
    } else {
      socket.emit('room:reconnected', null)
    }
  })

  socket.on('room:submit-filters', ({ categories }) => {
    try {
      const session = roomManager.submitFilters(user.id, categories)
      emitRoomUpdate(session)
    } catch (err) {
      handleError('submit-filters', err)
    }
  })

  socket.on('room:update-host-filters', ({ filters, majority }) => {
    try {
      const session = roomManager.updateHostFilters(user.id, filters, majority)
      emitRoomUpdate(session)
    } catch (err) {
      handleError('update-host-filters', err)
    }
  })

  socket.on('room:add-bot', () => {
    try {
      const session = roomManager.addBotMember(user.id)
      emitRoomUpdate(session)
    } catch (err) {
      handleError('add-bot', err)
    }
  })

  socket.on('room:start', () => {
    try {
      const session = roomManager.startRound(user.id)
      emitRoomUpdate(session)
      scheduleBotSwipes(session.code)
    } catch (err) {
      handleError('start', err)
    }
  })

  socket.on('room:like', ({ resId }) => {
    try {
      const session = roomManager.likeRestaurant(user.id, resId)
      emitRoomUpdate(session)
    } catch (err) {
      handleError('like', err)
    }
  })

  socket.on('room:dislike', ({ resId }) => {
    try {
      const session = roomManager.dislikeRestaurant(user.id, resId)
      emitRoomUpdate(session)
    } catch (err) {
      handleError('dislike', err)
    }
  })

  socket.on('room:finished', () => {
    try {
      const session = roomManager.finishSwiping(user.id)
      emitRoomUpdate(session)
    } catch (err) {
      handleError('finished', err)
    }
  })

  socket.on('room:to-top3', () => {
    try {
      const session = roomManager.advanceToTop3(user.id)
      emitRoomUpdate(session)
    } catch (err) {
      handleError('to-top3', err)
    }
  })

  socket.on('room:choose', ({ index }) => {
    try {
      const session = roomManager.chooseWinner(user.id, index)
      emitRoomUpdate(session)
    } catch (err) {
      handleError('choose', err)
    }
  })

  socket.on('room:kick', ({ memberId }) => {
    try {
      const { session, kickedId } = roomManager.kickMember(user.id, memberId)
      const kickedSockets = userSockets.get(kickedId)
      if (kickedSockets) {
        for (const sid of kickedSockets) {
          const target = io.sockets.sockets.get(sid)
          target?.leave(session.code)
          target?.emit('room:kicked', { code: session.code })
        }
      }
      emitRoomUpdate(session)
    } catch (err) {
      handleError('kick', err)
    }
  })

  socket.on('room:leave', () => {
    const result = roomManager.leaveRoom(user.id)
    if (result) {
      socket.leave(result.code)
      if (result.session) {
        emitRoomUpdate(result.session)
      }
    }
  })

  socket.on('disconnect', () => {
    const set = userSockets.get(user.id)
    if (set) {
      set.delete(socket.id)
      if (set.size === 0) {
        userSockets.delete(user.id)
        const updated = roomManager.setMemberConnected(user.id, false)
        if (updated) {
          emitRoomUpdate(updated)
        }
      }
    }
  })
})

server.listen(PORT, () => {
  console.log(`WeChews server listening on http://localhost:${PORT}`)
})
