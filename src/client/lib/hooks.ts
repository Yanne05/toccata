import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'

/** Relit une valeur à intervalle régulier ; ne provoque un rendu que si elle change. */
export function usePolled<T extends string | number | boolean>(read: () => T, intervalMs: number): T {
  const [value, setValue] = useState(read)
  const latest = useRef(read)
  latest.current = read
  useEffect(() => {
    setValue(latest.current())
    const timer = setInterval(() => setValue(latest.current()), intervalMs)
    return () => clearInterval(timer)
  }, [intervalMs])
  return value
}

export const useFullscreen = () => {
  const active = useSyncExternalStore(
    (l) => {
      document.addEventListener('fullscreenchange', l)
      return () => document.removeEventListener('fullscreenchange', l)
    },
    () => document.fullscreenElement !== null,
  )
  const toggle = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen()
    else void document.documentElement.requestFullscreen().catch(() => {})
  }, [])
  return { active, toggle, supported: document.fullscreenEnabled }
}

/** Empêche l'écran de s'éteindre pendant l'attente et la projection. */
export function useWakeLock() {
  useEffect(() => {
    let lock: WakeLockSentinel | undefined
    let stopped = false
    const acquire = async () => {
      if (document.visibilityState !== 'visible' || !('wakeLock' in navigator)) return
      try {
        const next = await navigator.wakeLock.request('screen')
        if (stopped) void next.release()
        else lock = next
      } catch {
        /* Refusé en économie d'énergie : sans conséquence. */
      }
    }
    void acquire()
    document.addEventListener('visibilitychange', acquire)
    return () => {
      stopped = true
      document.removeEventListener('visibilitychange', acquire)
      void lock?.release()
    }
  }, [])
}

/**
 * Anime le déplacement des enfants quand leur ordre change (technique FLIP).
 * Chaque enfant suivi porte un attribut data-flip unique.
 */
export function useFlip<T extends HTMLElement>(order: string) {
  const container = useRef<T>(null)
  const positions = useRef(new Map<string, { x: number; y: number }>())
  useLayoutEffect(() => {
    const root = container.current
    if (!root) return
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    const next = new Map<string, { x: number; y: number }>()
    for (const el of root.querySelectorAll<HTMLElement>('[data-flip]')) {
      // offsetLeft/Top ignorent les transformations en cours : pas de saut si l'ordre change deux fois de suite.
      const now = { x: el.offsetLeft, y: el.offsetTop }
      const id = el.dataset.flip!
      const before = positions.current.get(id)
      next.set(id, now)
      if (!before || reduced || (before.x === now.x && before.y === now.y)) continue
      el.animate(
        [{ transform: `translate(${before.x - now.x}px, ${before.y - now.y}px)` }, { transform: 'none' }],
        { duration: 420, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' },
      )
    }
    positions.current = next
  }, [order])
  return container
}

export function useTitle(title: string) {
  useEffect(() => {
    document.title = title
  }, [title])
}
