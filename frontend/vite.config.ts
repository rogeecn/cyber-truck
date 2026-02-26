import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const BACKEND_TARGET = process.env.VITE_BACKEND_TARGET ?? 'http://127.0.0.1:3000'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    allowedHosts: ['aicc.ipao.vip'],
    proxy: {
      '/api': {
        target: BACKEND_TARGET,
        changeOrigin: true
      },
      '/healthz': {
        target: BACKEND_TARGET,
        changeOrigin: true
      }
    }
  }
})
