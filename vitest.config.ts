import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { projects: ['packages/game', 'packages/server', 'packages/web'] },
});
