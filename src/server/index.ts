import { createApp } from './app'
import { loadConfig } from './config'

const app = createApp(loadConfig())
const port = await app.listen()
console.log(`Serveur prêt sur http://localhost:${port}`)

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
