// Configuracao dos testes automatizados (Vitest).
// As APIs do Zepp OS (@zos/*) so existem dentro do relogio - cada arquivo de
// teste simula (vi.mock) as que realmente executa, e os demais modulos
// importados pelo app sao simulados vazios (tests/helpers.js), so para o
// import funcionar.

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
