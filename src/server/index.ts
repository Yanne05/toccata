import { createApp } from './app'
import { loadConfig } from './config'
import { keepAwake } from './keep-awake'

const app = createApp(loadConfig())
const port = await app.listen()
console.log(`Serveur prêt sur http://localhost:${port}`)

// RENDER_EXTERNAL_URL est définie par Render ; ailleurs, aucune visite n'a lieu.
if (process.env.KEEP_AWAKE !== '0') keepAwake(process.env.RENDER_EXTERNAL_URL)

let stopping = false
for (const signal of ['SIGINT', 'SIGTERM'] as const)
  process.on(signal, async () => {
    if (stopping) return
    stopping = true
    // Les parties vivent en mémoire : les navigateurs sont prévenus avant l'arrêt.
    setTimeout(() => process.exit(1), 5000).unref()
    await app.close()
    process.exit(0)
  })
