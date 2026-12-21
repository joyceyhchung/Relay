import { defineConfig } from 'vite';

// Bundle the modular Firebase messaging worker into a classic script, making
// it self-contained (no external CDN scripts) and available to Vite's public dir.
export default defineConfig({
  publicDir: false,
  build: {
    outDir: 'public', emptyOutDir: false,
    lib: { entry: 'src/firebase/sw.ts', name: 'RelayMessagingWorker', formats: ['iife'], fileName: () => 'firebase-messaging-sw.js' },
  },
});
