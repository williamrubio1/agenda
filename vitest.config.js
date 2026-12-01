import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/**/*.test.js'],
    testTimeout: 20_000,
    hookTimeout: 30_000,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.js'],
      // Cobertura global mínima (03 §2). Sube a las metas del dominio cuando exista (Fase 1).
      thresholds: { lines: 80 },
    },
  },
});
