import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// CourseLens is served at /courselens/ (otterlearning.org/courselens) behind Caddy, which forwards
// /courselens/api/* to the backend on :8010. In development the same forwarding is done by the proxy below.
// Build for another path with VITE_BASE (slashes optional), e.g. VITE_BASE=course-eval-app for the old lab server.
// (Git Bash on Windows rewrites values that start with "/", so write it without the leading slash there.)
const base = `/${(process.env.VITE_BASE || 'courselens').replace(/^\/+|\/+$/g, '')}/`
const prefix = base.replace(/\/$/, '')

export default defineConfig({
  plugins: [react()],
  base,
  server: {
    proxy: {
      [`${prefix}/api`]: {
        target: 'http://127.0.0.1:8010',
        rewrite: (path) => path.slice(prefix.length),
      },
    },
  },
})
