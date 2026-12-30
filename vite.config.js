import { defineConfig } from 'vite'

// Tells a page served by the local dev server where local Boxity services would be. Never part of a
// build: there the platform tells the page itself (docs.bloxity.io, Environments).
const LOCAL_ENV = { env: 'local', apiUrl: 'http://localhost:4000', playUrl: 'http://localhost:2567', portalUrl: 'http://localhost:3000', staticUrl: 'https://static.bloxity.io' }

export default defineConfig({
  base: './', // the zipped dist/ runs from any path
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 700,
    rollupOptions: { output: { manualChunks: (id) => (id.includes('node_modules/three/') ? 'three' : undefined) } },
  },
  plugins: [
    {
      name: 'boxity-local-env',
      apply: 'serve',
      transformIndexHtml: () => [{ tag: 'script', children: `window.BLOXITY_ENV = ${JSON.stringify(LOCAL_ENV)}`, injectTo: 'head-prepend' }],
    },
  ],
})
