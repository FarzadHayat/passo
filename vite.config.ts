import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Passo: Dance Groove Trainer',
        short_name: 'Passo',
        description: 'Hands-free Brazilian Zouk and Lambada groovebox for beat, phrasing, and musicality training.',
        theme_color: '#1E2126',
        background_color: '#1E2126',
        display: 'standalone',
        orientation: 'portrait-primary',
        // id stays '/' so installs made before the landing page keep the same app identity.
        id: '/',
        start_url: '/app/',
        scope: '/',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        globIgnores: ['og-image.png'],
      },
    }),
  ],
  build: {
    rolldownOptions: {
      input: {
        landing: 'index.html',
        app: 'app/index.html',
      },
    },
  },
  server: {
    allowedHosts: ['.ts.net'],
  },
  preview: {
    allowedHosts: ['.ts.net'],
  },
  test: {
    include: ['src/**/*.test.ts'],
  },
})
