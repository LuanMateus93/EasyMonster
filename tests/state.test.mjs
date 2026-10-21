// Testes da persistencia local (utils/state.js): perfil (idade), sessao do
// treino em andamento (inclui o descanso), historico e protecao contra
// falhas de arquivo.

import { describe, it, expect, beforeEach, vi } from 'vitest'
import {
  loadProfile,
  saveProfile,
  loadSession,
  saveSession,
  clearSession,
  loadHistory,
  appendWorkoutRecord
} from '../utils/state'
import { PROFILE_FILE, SESSION_FILE, HISTORY_FILE } from '../utils/constants'

// API do relogio executada neste teste: arquivos (@zos/fs), guardados aqui
// em memoria. falharGravacao simula o relogio sem conseguir gravar.
const disco = vi.hoisted(() => ({ arquivos: new Map(), falharGravacao: false }))
vi.mock('@zos/fs', () => ({
  readFileSync: ({ path }) => {
    if (!disco.arquivos.has(path)) throw new Error(`arquivo inexistente: ${path}`)
    return disco.arquivos.get(path)
  },
  writeFileSync: ({ path, data }) => {
    if (disco.falharGravacao) throw new Error('falha de gravacao simulada')
    disco.arquivos.set(path, data)
  },
  rmSync: ({ path }) => {
    if (!disco.arquivos.has(path)) throw new Error(`arquivo inexistente: ${path}`)
    disco.arquivos.delete(path)
  }
}))

beforeEach(() => {
  disco.arquivos.clear()
  disco.falharGravacao = false
})

describe('Perfil (idade usada no calculo da FCmax)', () => {
  it('salva e recupera a idade', () => {
    saveProfile({ age: 28 })
    expect(loadProfile()).toEqual({ age: 28 })
  })

  it('perfil ausente, vazio ou corrompido e lido como null', () => {
    expect(loadProfile()).toBeNull()
    disco.arquivos.set(PROFILE_FILE, '')
    expect(loadProfile()).toBeNull()
    disco.arquivos.set(PROFILE_FILE, '{corrompido')
    expect(loadProfile()).toBeNull()
  })
})

describe('Sessao do treino em andamento', () => {
  it('salva e recupera o descanso em andamento sem perder valores', () => {
    const session = {
      phase: 'resting',
      fcRef: 70,
      setNumber: 2,
      rest: { tBase: 120, startedAt: 1000, incrementsApplied: 30, lastRecoveryPercent: 42.5, finished: false }
    }
    saveSession(session)
    expect(loadSession()).toEqual(session)
  })

  it('sessao ausente, vazia ou corrompida e lida como null', () => {
    expect(loadSession()).toBeNull()
    disco.arquivos.set(SESSION_FILE, '')
    expect(loadSession()).toBeNull()
    disco.arquivos.set(SESSION_FILE, '{corrompido')
    expect(loadSession()).toBeNull()
  })

  it('clearSession apaga a sessao ao encerrar o treino', () => {
    saveSession({ phase: 'set_ready' })
    clearSession()
    expect(loadSession()).toBeNull()
  })

  it('clearSession nao falha quando nao ha sessao', () => {
    expect(() => clearSession()).not.toThrow()
  })
})

describe('Leitura do historico', () => {
  it('historico ausente, vazio, corrompido ou que nao e uma lista e lido como lista vazia', () => {
    expect(loadHistory()).toEqual([])
    disco.arquivos.set(HISTORY_FILE, '')
    expect(loadHistory()).toEqual([])
    disco.arquivos.set(HISTORY_FILE, 'arquivo corrompido')
    expect(loadHistory()).toEqual([])
    disco.arquivos.set(HISTORY_FILE, '{"treino": 1}')
    expect(loadHistory()).toEqual([])
  })
})

describe('Falha na gravacao de arquivos', () => {
  it('nao interrompe o app ao salvar perfil, sessao ou historico', () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    disco.falharGravacao = true

    expect(() => saveProfile({ age: 30 })).not.toThrow()
    expect(() => saveSession({ phase: 'resting' })).not.toThrow()
    expect(() => appendWorkoutRecord({ sets: [] })).not.toThrow()
    expect(log).toHaveBeenCalled() // a falha e registrada no log

    log.mockRestore()
  })
})
