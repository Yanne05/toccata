import { existsSync } from 'node:fs'
import { networkInterfaces } from 'node:os'

const LOOPBACK = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/

/**
 * Quand l'animateur ouvre l'application sur « localhost », les autres appareils
 * ne peuvent pas utiliser cette adresse : on fournit alors celle du réseau local.
 */
export function lanAddress(hostHeader: string | undefined): string | null {
  if (!hostHeader || !LOOPBACK.test(hostHeader) || existsSync('/.dockerenv')) return null
  for (const addresses of Object.values(networkInterfaces()))
    for (const a of addresses ?? [])
      if (a.family === 'IPv4' && !a.internal && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address)) return a.address
  return null
}
