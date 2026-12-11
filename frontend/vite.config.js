import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

// VITE_BASE lets the app be served under a sub-path (e.g. "/dico/"). Default "/".
const normalizeBase = (b) => {
  if (!b || b === '/') return '/'
  return '/' + b.replace(/^\/+|\/+$/g, '') + '/'
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  base: normalizeBase(loadEnv(mode, '.', 'VITE_').VITE_BASE),
  plugins: [react()],
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:5000',
        changeOrigin: true,
        configure: (proxy) => {
          proxy.on('proxyReq', (proxyReq, req) => {
            proxyReq.setHeader('X-Real-Origin', req.headers.origin || 'unknown');
          });
        }
      }
    },
  },
}))
