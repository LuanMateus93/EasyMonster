// Testes do App Service (app-service/rest-service.js), que acompanha o
// descanso com o app fechado. Ele deve decidir igual a tela de descanso
// (restTime.test.mjs), com a mesma regra da secao 3.6.4.
//
// O servico nao tem timers: ele checa o descanso quando o sensor entrega uma
// leitura nova e a cada minuto (sensor Time). Aqui os dois sao simulados, e
// cada leitura e cada virada de minuto acontecem no segundo desejado do descanso.

import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest'
import { SESSION_FILE } from '../utils/constants'

// APIs do relogio executadas neste teste: arquivos (@zos/fs) em memoria, os
// sensores de FC e de tempo (@zos/sensor) e o encerramento do servico
// (@zos/app-service).
const relogio = vi.hoisted(() => ({ arquivos: new Map(), fc: null, aoMudarFc: null, aCadaMinuto: null, encerrado: false }))
vi.mock('@zos/fs', () => ({
  readFileSync: ({ path }) => relogio.arquivos.get(path),
  writeFileSync: ({ path, data }) => {
    relogio.arquivos.set(path, data)
  },
  rmSync: ({ path }) => {
    relogio.arquivos.delete(path)
  }
}))
vi.mock('@zos/sensor', () => ({
  HeartRate: class {
    getCurrent() {
      return relogio.fc
    }
    onCurrentChange(callback) {
      relogio.aoMudarFc = callback
    }
    offCurrentChange() {
      relogio.aoMudarFc = null
    }
  },
  Time: class {
    onPerMinute(callback) {
      relogio.aCadaMinuto = callback
    }
  }
}))
vi.mock('@zos/app-service', () => ({
  exit: () => {
    relogio.encerrado = true
  }
}))

// O arquivo do servico chama AppService({...}) ao ser importado.
let servico
beforeAll(async () => {
  globalThis.AppService = (definicao) => {
    servico = definicao
  }
  await import('../app-service/rest-service')
})

const INICIO = new Date(2026, 8, 23, 18, 0, 0).getTime()

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(INICIO)
  relogio.arquivos.clear()
  relogio.fc = null
  relogio.aoMudarFc = null
  relogio.aCadaMinuto = null
  relogio.encerrado = false
})

afterEach(() => {
  vi.useRealTimers()
})

// Mesmo descanso dos testes da tela: FC de referencia 70, FC final 150 e
// tempo-base de 120s. 50% de recuperacao corresponde a FC 110.
function fecharAppNoDescanso() {
  relogio.arquivos.set(SESSION_FILE, JSON.stringify({
    phase: 'resting',
    fcRef: 70,
    currentSet: { fcFim: 150 },
    completedSets: [{ setNumber: 1, fcFim: 150, tBase: 120 }],
    rest: {
      tBase: 120,
      startedAt: INICIO,
      incrementsApplied: 0,
      lastHr: 150,
      lastRecoveryPercent: null,
      hrReadings: [],
      finished: false,
      finishReason: null
    }
  }))
  servico.onInit()
}

function leituraAos(segundos, fc) {
  vi.setSystemTime(INICIO + segundos * 1000)
  relogio.fc = fc
  relogio.aoMudarFc()
}

// O relogio vira o minuto (o descanso comeca as 18:00:00, entao as viradas
// caem nos segundos 60, 120, 180...): o servico checa sem leitura nova.
function minutoAos(segundos) {
  vi.setSystemTime(INICIO + segundos * 1000)
  relogio.aCadaMinuto()
}

function sessaoGravada() {
  return JSON.parse(relogio.arquivos.get(SESSION_FILE))
}

function descansoGravado() {
  return sessaoGravada().rest
}

describe('Descanso com o app fechado (App Service)', () => {
  it('FC recuperada na checagem: o descanso termina no tempo-base', () => {
    fecharAppNoDescanso()
    leituraAos(60, 105)
    expect(descansoGravado().finished).toBe(false)

    leituraAos(120, 104) // 57,5%
    expect(descansoGravado().finished).toBe(true)
    expect(descansoGravado().finishReason).toBe('recuperacao-atingida')
    expect(relogio.encerrado).toBe(true)
  })

  it('leitura inadequada na checagem: o descanso e estendido em 30s, igual a tela', () => {
    fecharAppNoDescanso()
    leituraAos(30, 102) // 60%
    leituraAos(120, 0) // inadequada na checagem
    expect(descansoGravado().finished).toBe(false)
    expect(descansoGravado().incrementsApplied).toBe(30)
    expect(descansoGravado().lastHr).toBe(102)

    leituraAos(150, 100) // 62,5%
    expect(descansoGravado().finished).toBe(true)
    expect(descansoGravado().finishReason).toBe('recuperacao-atingida')
    expect(relogio.encerrado).toBe(true)
  })

  // Como na tela, a checagem dos 120s usa a leitura mais recente naquele
  // instante, e nao a de 108 bpm, que chega logo depois.
  it('recuperacao insuficiente na checagem: o descanso e estendido em 30s, igual a tela', () => {
    fecharAppNoDescanso()
    leituraAos(0, 140) // 12,5%
    leituraAos(120.5, 108) // 52,5%, logo depois da checagem dos 120s
    expect(descansoGravado().finished).toBe(false)
    expect(descansoGravado().incrementsApplied).toBe(30)

    minutoAos(180) // sem leitura nova: a checagem dos 150s roda na virada do minuto
    expect(sessaoGravada().completedSets[0].rest).toMatchObject({
      tFinal: 150,
      incrementsApplied: 30,
      finishReason: 'recuperacao-atingida'
    })
    expect(relogio.encerrado).toBe(true)
  })

  it('sem nenhuma leitura: o descanso e estendido em 30s a cada checagem ate 300s, igual a tela', () => {
    fecharAppNoDescanso()
    minutoAos(60)
    minutoAos(120)
    minutoAos(180)
    minutoAos(240)
    expect(descansoGravado().finished).toBe(false)
    expect(descansoGravado().incrementsApplied).toBe(150)

    minutoAos(300)
    expect(sessaoGravada().completedSets[0].rest).toMatchObject({
      tFinal: 300,
      incrementsApplied: 180,
      finishReason: 'teto-300s'
    })
    expect(relogio.encerrado).toBe(true)
  })

  it('leitura valida depois da inadequada volta a valer na checagem', () => {
    fecharAppNoDescanso()
    leituraAos(30, 0)
    expect(descansoGravado().lastRecoveryPercent).toBeNull()

    leituraAos(120, 104) // 57,5%
    expect(descansoGravado().finished).toBe(true)
    expect(descansoGravado().finishReason).toBe('recuperacao-atingida')
  })

  it('FC que nunca se recupera: o descanso termina no teto de 300s', () => {
    fecharAppNoDescanso()
    leituraAos(120, 145)
    leituraAos(150, 146)
    leituraAos(299, 145)
    expect(descansoGravado().finished).toBe(false)

    leituraAos(300, 146)
    expect(descansoGravado().finished).toBe(true)
    expect(descansoGravado().finishReason).toBe('teto-300s')
  })

  // Checagem atrasada: o descanso termina no teto, e a leitura que chega
  // depois dele fica fora do registro.
  it('leitura que so chega depois dos 300s: o tempo final fica em 300s', () => {
    fecharAppNoDescanso()
    leituraAos(120, 145)
    leituraAos(290, 146)
    leituraAos(340, 145) // 50s sem leitura

    expect(sessaoGravada().completedSets[0].rest).toEqual({
      tFinal: 300,
      incrementsApplied: 180,
      finishReason: 'teto-300s',
      hrReadings: [[120, 145], [290, 146]]
    })
    expect(sessaoGravada().lastKnownHr).toBe(145) // so atualiza a ultima FC valida
    expect(relogio.encerrado).toBe(true)
  })

  it('guarda a ultima FC valida do descanso para a proxima serie', () => {
    fecharAppNoDescanso()
    leituraAos(30, 120)
    leituraAos(60, 0) // inadequada
    expect(sessaoGravada().lastKnownHr).toBe(120)
  })

  it('grava na serie o resultado do descanso encerrado com o app fechado', () => {
    fecharAppNoDescanso()
    leituraAos(30, 0) // inadequada
    leituraAos(120, 120) // 37,5%
    leituraAos(152, 104) // 57,5%, depois da checagem dos 150s, que prorroga
    minutoAos(180)

    expect(sessaoGravada().completedSets[0].rest).toEqual({
      tFinal: 180,
      incrementsApplied: 60,
      finishReason: 'recuperacao-atingida',
      hrReadings: [[30, null], [120, 120], [152, 104]]
    })
  })
})
