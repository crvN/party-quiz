import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { name: 'game', include: ['src/**/*.test.ts'], testTimeout: 2000 },
});
