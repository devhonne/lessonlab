import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';

const page = (name) => resolve(import.meta.dirname, 'client', `${name}.html`);
const server = `http://localhost:${process.env.PORT || 3000}`;

const demo = process.env.VITE_DEMO === 'true';
const demoNote = {
  name: 'demo-note',
  transformIndexHtml: (html) => (demo
    ? html.replace('<body>', '<body>\n  <aside class="demo-note" aria-label="About this demo">Demo version. Your changes and results stay in this browser.</aside>')
    : html),
};

export default defineConfig({
  base: demo ? '/lessonlab/' : '/',
  root: 'client',
  plugins: [react(), demoNote],
  build: {
    outDir: demo ? '../dist-demo' : '../dist',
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
