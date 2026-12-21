import { defineConfig } from 'vite';

// Both development and preview forward same-origin API calls to the local
// trusted server. Never expose this demo proxy on a public network.
const proxy = { '/api': { target: 'http://127.0.0.1:8787', changeOrigin: true } };
export default defineConfig({ base: './', server: { host: '127.0.0.1', proxy }, preview: { host: '127.0.0.1', proxy } });
