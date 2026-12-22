import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Sólo para E2E (lo setea playwright.config.ts): el browser pide /api en
// mismo origen y Vite lo proxya server-side a la API destino. Así los tests
// contra la API desplegada no necesitan CORS abierto a localhost en prod.
// Sin E2E_API_PROXY_TARGET el dev server queda tal cual (VITE_API_URL absoluta).
const apiProxyTarget = process.env.E2E_API_PROXY_TARGET

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
  ],
  server: apiProxyTarget
    ? { proxy: { '/api': { target: apiProxyTarget, changeOrigin: true } } }
    : undefined,
})

