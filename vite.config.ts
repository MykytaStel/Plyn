import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { SECURITY_HEADERS, renderHeadersFile } from './worker/securityHeaders.ts';

/**
 * 0.29 (IMP-02): the security headers and CSP. The build writes `_headers` for
 * Workers Static Assets; `vite preview` sends the same headers, so E2E and
 * Lighthouse run under the production policy. The dev server sends none
 * (HMR needs inline code).
 */
function securityHeaders(): Plugin {
  return {
    name: 'plyn-security-headers',
    apply: 'build',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: '_headers', source: renderHeadersFile() });
    }
  };
}

export default defineConfig({
  base: './',
  preview: { headers: { ...SECURITY_HEADERS } },
  plugins: [
    react(),
    securityHeaders(),
    VitePWA({
      // 0.22 (IMP-15): a new version waits instead of taking over open tabs.
      // src/services/pwa/registerApp.ts registers it and offers "Update now".
      registerType: 'prompt',
      injectRegister: false,
      manifest: {
        // 0.29 (EXP-10): a name that reads the same in every UI language, and a
        // description in both. Browsers read the manifest once, at install, so a
        // per-language manifest would keep the first language for good.
        name: 'Plyn',
        short_name: 'Plyn',
        description:
          'Спокійне читання короткими картками · Calm reading in short cards',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'portrait-primary',
        background_color: '#16181D',
        theme_color: '#16181D',
        // The default UI language (the plugin would write 'en' if left out).
        lang: 'uk',
        dir: 'ltr',
        share_target: {
          action: './',
          method: 'GET',
          params: {
            title: 'title',
            text: 'text',
            url: 'url'
          }
        },
        icons: [
          { src: './icons/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
          { src: './icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: './icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          {
            src: './icons/icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable'
          }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}'],
        // The first install controls the page at once (offline after the first
        // visit). A later version still waits: no skipWaiting in prompt mode.
        clientsClaim: true
      }
    })
  ]
});
