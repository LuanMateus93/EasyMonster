// Testes do historico: cada serie calculada guarda os valores do algoritmo
// e o resultado do seu descanso e, ao finalizar o treino, tudo e gravado em
// history.json (utils/state.js).

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { criarTreino, calcularSerie, passarSegundos } from './helpers'
import { loadHistory } from '../utils/state'
import { computeBaseRest } from '../utils/algorithm'
import { EXERCISES, HISTORY_SCHEMA_VERSION } from '../utils/constants'

// APIs do relogio executadas neste teste: ler e gravar arquivos (historico,
// sessao e perfil), guardados aqui em memoria.
const arquivos = vi.hoisted(() => new Map())
vi.mock('@zos/fs', () => ({
  readFileSync: ({ path }) => {
    if (!arquivos.has(path)) throw new Error(`arquivo inexistente: ${path}`)
    return arquivos.get(path)
  },
  writeFileSync: ({ path, data }) => {
    arquivos.set(path, data)
  }
}))

// Importadas por page/core.js, mas nao executadas neste teste - o mock vazio
// so evita que o import falhe.
vi.mock('@zos/notification', () => ({}))
vi.mock('@zos/app-service', () => ({}))

beforeEach(() => {
  arquivos.clear()
  vi.useFakeTimers()
  vi.setSystemTime(new Date(2026, 8, 23, 18, 0, 0))
})

// Descarta o timer do descanso criado pelo app, para nao disparar no proximo teste.
afterEach(() => {
  vi.useRealTimers()
})

describe('Registro da serie', () => {
  it('guarda os dados informados e os valores calculados pelo algoritmo', () => {
    const treino = criarTreino({ age: 30, fcRef: 70 })
    calcularSerie(treino, { fcFim: 150, load: 80, reps: 10, rpe: 8, exerciseIndex: 0 })

    const esperado = computeBaseRest({ age: 30, fcRef: 70, fcFim: 150, load: 80, reps: 10, rpe: 8 })
    expect(treino.session.completedSets).toEqual([
      {
        setNumber: 1,
        exercise: EXERCISES[0].name,
        load: 80,
        reps: 10,
        rpe: 8,
        fcFim: 150,
        fcMaxEst: esperado.fcMaxEst,
        fcRel: esperado.fcRel,
        cargaRel: esperado.cargaRel,
        rpeRel: esperado.rpeRel,
        ies: esperado.ies,
        tBase: esperado.tBase
      }
    ])
  })

  it('numera as series em ordem e calcula cada uma com seus proprios dados', () => {
    const treino = criarTreino({ age: 30, fcRef: 70 })
    calcularSerie(treino, { fcFim: 100, rpe: 4 })
    calcularSerie(treino, { fcFim: 150, rpe: 8 })
    calcularSerie(treino, { fcFim: 180, rpe: 10 })

    const series = treino.session.completedSets
    expect(series.map((s) => s.setNumber)).toEqual([1, 2, 3])
    expect(series.map((s) => s.fcFim)).toEqual([100, 150, 180])
    series.forEach((s) => {
      const esperado = computeBaseRest({ age: 30, fcRef: 70, fcFim: s.fcFim, load: s.load, reps: s.reps, rpe: s.rpe })
      expect(s.ies).toBe(esperado.ies)
      expect(s.tBase).toBe(esperado.tBase)
    })
  })
})

// Nos testes abaixo: FC de referencia 70 e FC final 150, tempo-base de 120s.
// 50% de recuperacao corresponde a FC 110.
describe('Resultado do descanso', () => {
  function iniciarDescanso() {
    const treino = criarTreino({ age: 30, fcRef: 70 })
    calcularSerie(treino, { fcFim: 150, load: 80, reps: 10, rpe: 8 })
    return treino
  }

  it('descanso encerrado pela regra: grava o tempo final, as prorrogacoes, o motivo e as leituras de FC', () => {
    const treino = iniciarDescanso()
    passarSegundos(40)
    treino.onRestReading(130)
    passarSegundos(40)
    treino.onRestReading(0) // inadequada
    passarSegundos(20)
    treino.onRestReading(115) // 43,75%: a checagem dos 120s prorroga
    passarSegundos(40)
    treino.onRestReading(105) // 56,25%
    passarSegundos(10)

    expect(treino.session.completedSets[0].rest).toEqual({
      tFinal: 150,
      incrementsApplied: 30,
      finishReason: 'recuperacao-atingida',
      hrReadings: [[40, 130], [80, null], [100, 115], [140, 105]]
    })
  })

  it('"Pular Descanso" grava o tempo ate o toque como tempo final', () => {
    const treino = iniciarDescanso()
    passarSegundos(30)
    treino.onRestReading(140)
    passarSegundos(15)
    treino.nextSet()

    expect(treino.session.completedSets[0].rest).toEqual({
      tFinal: 45,
      incrementsApplied: 0,
      finishReason: 'descanso-pulado',
      hrReadings: [[30, 140]]
    })
  })

  it('finalizar o treino leva o resultado do descanso ao historico, sem as leituras da tela "Pronto!"', () => {
    const treino = iniciarDescanso()
    passarSegundos(60)
    treino.onRestReading(105) // 56,25%
    passarSegundos(60) // encerrado no tempo-base
    treino.onRestReading(98) // tela "Pronto!"
    treino.completeWorkout()

    expect(loadHistory()[0].sets[0].rest).toEqual({
      tFinal: 120,
      incrementsApplied: 0,
      finishReason: 'recuperacao-atingida',
      hrReadings: [[60, 105]]
    })
  })
})

describe('Gravacao do treino no historico', () => {
  it('finalizar o treino grava um registro com todas as series', () => {
    const treino = criarTreino({ age: 30, fcRef: 70 })
    calcularSerie(treino, { fcFim: 140 })
    calcularSerie(treino, { fcFim: 160 })
    treino.completeWorkout()

    const historico = loadHistory()
    expect(historico).toHaveLength(1)
    expect(historico[0]).toMatchObject({
      startedAt: treino.session.startedAt,
      age: 30,
      fcRef: 70,
      schemaVersion: HISTORY_SCHEMA_VERSION,
      sets: treino.session.completedSets
    })
    expect(historico[0].id).toEqual(expect.any(String))
    expect(historico[0].deviceId).toEqual(expect.any(String))
    expect(historico[0].recordedAt).toEqual(expect.any(Number))
  })

  it('finalizar sem nenhuma serie calculada nao grava nada', () => {
    const treino = criarTreino()
    treino.completeWorkout()
    expect(loadHistory()).toEqual([])
  })

  it('varios treinos se acumulam em ordem, com ids distintos', () => {
    const primeiro = criarTreino({ fcRef: 70 })
    calcularSerie(primeiro, { fcFim: 140 })
    primeiro.completeWorkout()

    vi.setSystemTime(Date.now() + 60 * 60 * 1000)
    const segundo = criarTreino({ fcRef: 65 })
    calcularSerie(segundo, { fcFim: 150 })
    segundo.completeWorkout()

    const historico = loadHistory()
    expect(historico.map((t) => t.fcRef)).toEqual([70, 65])
    expect(historico[0].id).not.toBe(historico[1].id)
    expect(historico[0].deviceId).toBe(historico[1].deviceId)
  })
})
