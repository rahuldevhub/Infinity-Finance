import { defineConfig } from 'vite'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  define: {
    global: 'globalThis',
    'process.env': {},
  },
  optimizeDeps: {
    include: ['@react-pdf/renderer'],
  },
  resolve: {
    alias: {
      buffer: 'buffer',
    },
  },
  build: {
    manifest: true,
    commonjsOptions: {
      include: [/node_modules/],
    },
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.ico', 'favicon-16x16.png', 'favicon-32x32.png', 'apple-touch-icon.png'],
      manifest: {
        name: 'Infinity Enterprises',
        short_name: 'InfEnt',
        description: 'GST Accounting for Infinity Enterprises',
        theme_color: '#1a56db',
        background_color: '#ffffff',
        display: 'standalone',
        orientation: 'portrait',
        scope: '/',
        start_url: '/',
        icons: [
          {
            src: 'pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg}'],
        // Precache the shell and its static imports, rather than every lazy screen.
        manifestTransforms: [async (entries) => {
          type Chunk = { file: string; isEntry?: boolean; imports?: string[] };
          const chunks = JSON.parse(readFileSync(resolve('dist/.vite/manifest.json'), 'utf8')) as Record<string, Chunk>;
          const shell = new Set<string>();
          function visit(key: string) {
            const chunk = chunks[key];
            if (!chunk || shell.has(chunk.file)) return;
            shell.add(chunk.file);
            chunk.imports?.forEach(visit);
          }
          Object.entries(chunks).filter(([, chunk]) => chunk.isEntry).forEach(([key]) => visit(key));
          return { manifest: entries.filter(entry => !entry.url.endsWith('.js') || shell.has(entry.url)), warnings: [] };
        }],
        runtimeCaching: [{
          urlPattern: ({ url, sameOrigin }) => sameOrigin && /^\/assets\/.*\.js$/.test(url.pathname),
          handler: 'CacheFirst',
          options: {
            cacheName: 'app-chunks',
            expiration: { maxEntries: 100, maxAgeSeconds: 30 * 24 * 60 * 60 },
            cacheableResponse: { statuses: [200] },
          },
        }],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024, // 5MB
      },
    }),
  ],
})
