import { defineConfig } from 'vitest/config'

// Unit tests de lógica pura (src/lib, constantes). Sin DOM por defecto:
// los tests de componentes/e2e van con Playwright (e2e/).
export default defineConfig({
  test: {
    name: 'unit',
    environment: 'node',
    include: ['src/**/*.test.{ts,tsx}'],
  },
})
