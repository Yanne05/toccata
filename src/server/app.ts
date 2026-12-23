import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { createServer, type IncomingMessage } from 'node:http'
import { resolve } from 'node:path'
import express from 'express'
import helmet from 'helmet'
import { Server } from 'socket.io'
import type { Config } from './config'
import { registerHandlers } from './handlers'
import { RoomManager, type AppServer } from './room-manager'

/** Distingue les instances quand l'hébergeur en ouvre plusieurs. */
const INSTANCE = randomUUID().slice(0, 8)
const CLIENT_DIR = resolve(import.meta.dirname, '../client')

function clientIp(req: IncomingMessage, { trustProxy, clientIpHeader }: Config): string {
  const certified = clientIpHeader && req.headers[clientIpHeader]
  if (typeof certified === 'string' && certified) return certified
  const direct = req.socket.remoteAddress ?? 'inconnue'
  if (trustProxy === 0) return direct
  const chain = String(req.headers['x-forwarded-for'] ?? '').split(',').map((s) => s.trim()).filter(Boolean)
  return chain.at(-trustProxy) ?? direct
}

function originAllowed(req: IncomingMessage, allowed: string[]): boolean {
  const origin = req.headers.origin
  if (!origin) return true // Clients hors navigateur : aucune donnée de session implicite à protéger.
  if (allowed.includes(origin)) return true
  try {
    const expected = req.headers['x-forwarded-host'] ?? req.headers.host
    return new URL(origin).host === expected
  } catch {
    return false
  }
}

export function createApp(config: Config) {
  const app = express()
  app.disable('x-powered-by')
  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: false,
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:'],
          connectSrc: ["'self'", 'ws:', 'wss:'],
          objectSrc: ["'none'"],
          baseUri: ["'self'"],
          formAction: ["'self'"],
          frameAncestors: ["'none'"],
        },
      },
      // Gérés par le proxy HTTPS ; inopérants ou bloquants sur un réseau local en HTTP.
      strictTransportSecurity: false,
      crossOriginOpenerPolicy: false,
      originAgentCluster: false,
    }),
  )

  const http = createServer(app)
  const io: AppServer = new Server(http, {
    cors: config.allowedOrigins.length ? { origin: config.allowedOrigins } : undefined,
    allowRequest: (req, done) => done(null, originAllowed(req, config.allowedOrigins)),
    maxHttpBufferSize: 100_000,
    pingInterval: 10_000,
    pingTimeout: 8_000,
    serveClient: false,
  })
  io.use((socket, next) => {
    socket.data.ip = clientIp(socket.request, config)
    next()
  })

  const manager = new RoomManager(io, config)
  const stopLimiters = registerHandlers(io, manager, config)

  app.get('/healthz', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    res.json({ status: 'ok', instance: INSTANCE, rooms: manager.rooms.size, connections: io.engine.clientsCount })
  })

  if (existsSync(resolve(CLIENT_DIR, 'index.html'))) {
    app.use('/assets', express.static(resolve(CLIENT_DIR, 'assets'), { immutable: true, maxAge: '1y' }))
    app.use('/assets', (_req, res) => void res.sendStatus(404))
    app.use(express.static(CLIENT_DIR, { index: false, maxAge: '1h' }))
    app.get('/{*path}', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache')
      res.sendFile(resolve(CLIENT_DIR, 'index.html'))
    })
  }

  return {
    http,
    io,
    manager,
    listen: () =>
      new Promise<number>((done, reject) => {
        http.once('error', reject)
        http.listen(config.port, config.host, () => {
          const address = http.address()
          done(typeof address === 'object' && address ? address.port : config.port)
        })
      }),
    async close() {
      stopLimiters()
      manager.shutdown()
      await io.close()
    },
  }
}
