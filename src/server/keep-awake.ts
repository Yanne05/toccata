const EVERY_MS = 10 * 60_000

/**
 * L'offre gratuite de Render endort un service après 15 minutes sans trafic entrant.
 * Une visite régulière de sa propre adresse publique le garde disponible immédiatement.
 */
export function keepAwake(publicUrl: string | undefined, everyMs = EVERY_MS): () => void {
  if (!publicUrl) return () => {}
  const target = new URL('/healthz', publicUrl)
  const timer = setInterval(async () => {
    try {
      const reply = await fetch(target, { signal: AbortSignal.timeout(30_000) })
      await reply.body?.cancel()
      if (!reply.ok) console.warn(`Visite automatique : réponse ${reply.status}`)
    } catch (error) {
      console.warn('Visite automatique impossible :', error instanceof Error ? error.message : error)
    }
  }, everyMs)
  timer.unref()
  return () => clearInterval(timer)
}
