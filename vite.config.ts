/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    // Two chunks are knowingly large and both load lazily: the chart library
    // (only on pages with charts) and the synthetic demo dataset (Demo mode only,
    // never in a Supabase deployment). Everything needed for first paint is ~100 kB gzipped.
    chunkSizeWarningLimit: 1200,
  },
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}', 'seed/**/*.test.ts'],
  },
});
