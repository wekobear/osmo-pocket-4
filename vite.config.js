import { defineConfig } from 'vite'

// Only the local editing server loads the v5 peer required by the editor.
// Both runtimes execute the same authored timeline code in src/score.js.
export default defineConfig(async ({ mode, command, isPreview }) => {
  const editing = mode === 'editor' && command === 'serve' && !isPreview
  const editor = editing && (await import('@animatorkit/editor/vite')).default
  const local = { host: '127.0.0.1', strictPort: true, port: editing ? 4175 : 4174 }
  return {
    // The same static bundle works at the preview root and under /osmo-pocket-4/.
    base: './',
    server: local,
    cacheDir: editing ? 'node_modules/.vite-editor' : 'node_modules/.vite-viewer',
    preview: local,
    plugins: editing ? [editor({ docked: false })] : [],
    resolve: { alias: editing ? {} : { animejs: 'animejs-v4' }, dedupe: ['three'] },
    build: {
      rollupOptions: {
        output: {
          manualChunks: { optics: ['three'], motion: ['animejs', 'animejs/adapters/three'] },
        },
      },
    },
  }
})
