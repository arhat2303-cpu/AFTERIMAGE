import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
  test: {
    environment: 'jsdom',
    // AFTERIMAGE is served over HTTPS in production; an HTTPS jsdom origin lets
    // `Secure` auth cookies (nf_jwt / nf_refresh) behave exactly as in the browser.
    environmentOptions: {
      jsdom: { url: 'https://localhost/' },
    },
    globals: true,
    include: ['tests/unit/**/*.test.ts'],
    coverage: {
      reporter: ['text', 'lcov'],
    },
  },
});
