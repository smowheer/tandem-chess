import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative URLs, so the site works at https://<user>.github.io/<repo>/.
  base: './',
  build: { target: 'es2022' },
  test: { include: ['tests/**/*.test.ts'] },
});
