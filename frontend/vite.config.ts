import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { hybridPilotPreview } from './hybrid-pilot-preview'

const sourceSha = process.env.VERCEL_GIT_COMMIT_SHA ?? 'UNKNOWN'

export default defineConfig(({ mode }) => {
  const pilot = mode === 'hybrid-pilot'
  const origin = pilot ? process.env.CSFORGE_HYBRID_ORIGIN : process.env.VITE_API_PROXY_TARGET
  const target = origin ?? 'http://localhost:8080'
  return {
    build: { manifest: pilot },
    define: { __CSFORGE_CLIENT_SHA__: JSON.stringify(sourceSha) },
    server: {
      port: 5173,
      proxy: {
        '/api': target,
        '/actuator': target,
        '/oauth2': target,
        '/login/oauth2': target,
      },
    },
    plugins: [
      react(),
      ...(pilot ? [hybridPilotPreview(origin)] : []),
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
        // Native registration owns the guarded update; no implicit reload handler.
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
            ...(pilot ? [/^\/concepts\/[1-9][0-9]*(?:\?|$)/] : []),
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
  }
})
