// Configuracao dos testes automatizados (Vitest).
// As APIs do Zepp OS (@zos/*) so existem dentro do relogio - cada arquivo de
// teste simula (vi.mock) as que realmente executa, e os demais modulos
// importados pelo app sao simulados vazios (tests/helpers.mjs), so para o
// import funcionar.
// Os testes usam .mjs porque o zeus build empacota todo .js do projeto, e
// os testes (que importam o vitest) quebravam o build.

import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['tests/**/*.test.mjs'],
    coverage: {
      provider: 'v8',
      include: ['utils/**'],
      reporter: ['text', 'html']
    }
  }
})
