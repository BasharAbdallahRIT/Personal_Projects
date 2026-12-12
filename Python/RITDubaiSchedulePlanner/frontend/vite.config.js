import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// Preconnect to the API origin so the first data request skips DNS/TLS setup.
const preconnect = (apiUrl) => ({
  name: 'api-preconnect',
  transformIndexHtml: () => [{ tag: 'link', attrs: { rel: 'preconnect', href: new URL(apiUrl).origin, crossorigin: '' }, injectTo: 'head' }],
})

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  return {
    plugins: [react(), preconnect(env.VITE_API_URL || 'http://localhost:8000')],
  }
})
