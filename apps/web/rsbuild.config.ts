import { defineConfig } from '@rsbuild/core'
import { pluginReact } from '@rsbuild/plugin-react'
import { tanstackStart } from '@tanstack/react-start/plugin/rsbuild'

// The portal (bin/laya_portal.py) serves dist/client as static files and owns /api,
// so the app builds as an SPA: one prerendered shell, no Node server at runtime.
const PORTAL = process.env.LAYA_PORTAL_URL ?? 'http://127.0.0.1:8765'

export default defineConfig({
  server: {
    port: 3000,
    host: '127.0.0.1',
    // changeOrigin rewrites Host to the portal's, which its DNS-rebinding check expects.
    proxy: { '/api': { target: PORTAL, changeOrigin: true } },
  },
  plugins: [
    pluginReact(),
    tanstackStart({
      spa: { enabled: true, prerender: { outputPath: '/index.html' } },
    }),
  ],
})
