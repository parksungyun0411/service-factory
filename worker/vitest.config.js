import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/**/*.test.js'],
    alias: {
      'cloudflare:workers': fileURLToPath(new URL('./test/cloudflare-workers.js', import.meta.url)),
    },
  },
});
