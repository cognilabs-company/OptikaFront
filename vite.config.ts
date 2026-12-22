import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

// Backend (FastAPI) in dev: /api/* is proxied, so the browser sees one origin (no CORS, SameSite cookie works).
const backend = process.env.BACKEND_URL ?? 'http://127.0.0.1:8020'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': { target: backend, changeOrigin: true },
    },
  },
  build: {
    sourcemap: false,
    rolldownOptions: {
      output: {
        // libraries change rarely: separate chunks stay cached across app releases
        manualChunks(id: string) {
          if (!id.includes('node_modules')) return undefined
          if (/[\\/]uqr[\\/]/.test(id)) return undefined // one settings page needs it: stays in that page's chunk
          if (/[\\/](react|react-dom|scheduler)[\\/]/.test(id)) return 'react'
          if (id.includes('react-router')) return 'router'
          if (id.includes('@tanstack')) return 'query'
          if (/[\\/](zod|react-hook-form|@hookform)[\\/]/.test(id)) return 'forms'
          return 'vendor'
        },
      },
    },
  },
})
