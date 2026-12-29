import basicSsl from '@vitejs/plugin-basic-ssl';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

// `npm run dev:https` sets HTTPS=true. Browsers only allow camera access on
// HTTPS (or on localhost), so a real phone needs this.
const useHttps = process.env.HTTPS === 'true';

// GitHub Pages serves this project from a sub-folder: /POSEMATCH/.
// `npm run dev` still runs at the site root (http://localhost:5173/), while
// `npm run build` writes every asset URL under /POSEMATCH/.
const PAGES_BASE = '/POSEMATCH/';

export default defineConfig(({ command }) => {
  const base = command === 'build' ? PAGES_BASE : '/';

  return {
    base,
    plugins: [
      react(),
      tailwindcss(),
      ...(useHttps ? [basicSsl()] : []),
      // PWA: generates the web app manifest + a service worker on `npm run build`.
      // The service worker is NOT active in `npm run dev` (devOptions.enabled is
      // false), so development never serves stale cached files. Test offline /
      // install using `npm run build` + `npm run preview` (or preview:https).
      VitePWA({
        registerType: 'prompt',
        injectRegister: 'auto',
        // Extra public files to precache. The manifest icons are listed explicitly
        // because their paths include the GitHub Pages base (/POSEMATCH/icons/...).
        // icon.svg is picked up by globPatterns below.
        includeAssets: [
          'icons/apple-touch-icon.png',
          'icons/icon-192.png',
          'icons/icon-512.png',
          'icons/icon-maskable-192.png',
          'icons/icon-maskable-512.png',
        ],
        manifest: {
          id: base,
          name: 'PoseMatch — Find Your Pose. Capture Your Moment.',
          short_name: 'PoseMatch',
          description:
            'See your reference photo over the live camera, match the pose, and capture. Works offline; photos stay on your device.',
          theme_color: '#070709',
          background_color: '#070709',
          display: 'standalone',
          orientation: 'any',
          start_url: base,
          scope: base,
          categories: ['photo', 'lifestyle'],
          icons: [
            { src: `${base}icons/icon-192.png`, sizes: '192x192', type: 'image/png', purpose: 'any' },
            { src: `${base}icons/icon-512.png`, sizes: '512x512', type: 'image/png', purpose: 'any' },
            { src: `${base}icons/icon-maskable-192.png`, sizes: '192x192', type: 'image/png', purpose: 'maskable' },
            { src: `${base}icons/icon-maskable-512.png`, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        },
        workbox: {
          // Precache the whole app shell (JS, CSS, HTML, fonts) so it starts offline.
          // The manifest, its icons and apple-touch-icon are added by the plugin, so
          // png/webmanifest are left out here to avoid listing any file twice.
          globPatterns: ['**/*.{js,css,html,svg,ico,woff,woff2}'],
          // Never precache the MediaPipe model / WASM runtime (multi-MB AI files).
          // They are lazy-loaded on first use and cached at runtime by the
          // CacheFirst strategy below.
          globIgnores: ['**/pose-match/**'],
          navigateFallback: `${base}index.html`,
          cleanupOutdatedCaches: true,
          // A new version waits until the user taps "Reload" (registerType: 'prompt').
          skipWaiting: false,
          clientsClaim: true,
          // Runtime caching for lazy-loaded AI assets
          runtimeCaching: [
            {
              urlPattern: new RegExp(`${base}pose-match/mediaPipe/.*`),
              handler: 'CacheFirst',
              options: {
                cacheName: 'posematch-ai-assets',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 30 * 24 * 60 * 60, // 30 days
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
        },
      }),
    ],
    server: {
      host: useHttps ? true : undefined,
      // Lets you open the dev server through a tunnel (e.g. cloudflared) on iPhone.
      allowedHosts: true,
    },
    preview: {
      allowedHosts: true,
    },
    test: {
      environment: 'node',
      include: ['src/**/*.test.ts'],
    },
  };
});
