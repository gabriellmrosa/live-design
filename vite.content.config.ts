import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'path';

// Build do content script em um único bundle IIFE para injeção limpa
// via chrome.scripting.executeScript sem problemas de CSP ou chunks soltos.
export default defineConfig({
  plugins: [react()],
  publicDir: 'public',
  define: {
    'process.env.NODE_ENV': JSON.stringify('production'),
  },
  build: {
    outDir: 'dist',
    // Em modo watch (npm run dev), não limpa dist/ para preservar background.js.
    emptyOutDir: process.env.LIVEDESIGN_WATCH !== '1',
    cssCodeSplit: false,
    lib: {
      entry: resolve(__dirname, 'src/content/index.tsx'),
      name: 'LiveDesignContent',
      formats: ['iife'],
      fileName: () => 'content.js',
    },
    rollupOptions: {
      output: {
        inlineDynamicImports: true,
      },
    },
  },
});
