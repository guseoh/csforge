import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

const sourceSha = process.env.VERCEL_GIT_COMMIT_SHA ?? 'UNKNOWN'

export default defineConfig({
  define: { __CSFORGE_CLIENT_SHA__: JSON.stringify(sourceSha) },
  server: {
    port: 5173,
    proxy: {
      '/api': process.env.VITE_API_PROXY_TARGET ?? 'http://localhost:8080',
      '/actuator': process.env.VITE_API_PROXY_TARGET ?? 'http://localhost:8080',
      '/oauth2': process.env.VITE_API_PROXY_TARGET ?? 'http://localhost:8080',
      '/login/oauth2': process.env.VITE_API_PROXY_TARGET ?? 'http://localhost:8080',
    },
  },
  plugins: [
    react(),
    {
      name: 'csforge-release-identity',
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'build-info.json', source: JSON.stringify({
          sourceSha,
        }) })
      },
    },
    VitePWA({
      registerType: 'prompt',
      // AppUpdatePrompt owns registration and the guarded reload; no injected reload handler.
      injectRegister: false,
      workbox: {
        // Read the active release identity from the network, never from an old SW precache.
        globIgnores: ['**/build-info.json'],
        skipWaiting: false,
        clientsClaim: false,
        navigateFallbackDenylist: [
          /^\/api(?:\/|$)/,
          /^\/oauth2(?:\/|$)/,
          /^\/login\/oauth2(?:\/|$)/,
          /^\/actuator(?:\/|$)/,
        ],
      },
      manifest: {
        name: 'CSForge',
        short_name: 'CSForge',
        description: 'Local-first computer science learning workspace',
        theme_color: '#10131a',
        background_color: '#10131a',
        display: 'standalone',
        start_url: '/',
        icons: [
          {
            src: '/icon-192.svg',
            sizes: '192x192',
            type: 'image/svg+xml',
            purpose: 'any maskable',
          },
          {
            src: '/icon-512.svg',
            sizes: '512x512',
            type: 'image/svg+xml',
            purpose: 'any maskable',
          },
          {
            src: '/icon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any',
          },
        ],
      },
    }),
  ],
})
