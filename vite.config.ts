import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

const path = (p: string) => fileURLToPath(new URL(p, import.meta.url))

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': path('./src/client'), '@shared': path('./src/shared') } },
  build: { outDir: 'dist/client', emptyOutDir: true, assetsInlineLimit: 0, target: 'es2022' },
  server: {
    host: true,
    port: 5173,
    proxy: { '/socket.io': { target: `http://localhost:${process.env.PORT ?? 3000}`, ws: true } },
  },
})
