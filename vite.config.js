import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';

const page = (name) => resolve(import.meta.dirname, 'client', `${name}.html`);
const server = `http://localhost:${process.env.PORT || 3000}`;

export default defineConfig({
  root: 'client',
  plugins: [react()],
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    // Inlined fonts would be blocked by the Content Security Policy.
    assetsInlineLimit: 0,
    rollupOptions: { input: ['index', 'library', 'builder', 'learn', 'insights'].map(page) },
  },
  server: {
    port: 5173,
    proxy: Object.fromEntries(['/api', '/uploads', '/join', '/sandbox.html'].map((path) => [path, server])),
  },
  test: { root: import.meta.dirname, include: ['tests/unit/**/*.test.js', 'tests/api/**/*.test.js'], testTimeout: 30000, hookTimeout: 60000 },
});
