// Configuracao dos testes automatizados (Vitest).
// As APIs do Zepp OS (@zos/*) so existem dentro do relogio - cada arquivo de
// teste simula (vi.mock) apenas as que realmente executa.

import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['tests/**/*.test.js'],
    coverage: {
      provider: 'v8',
      include: ['utils/**'],
      reporter: ['text', 'html']
    }
  }
})
