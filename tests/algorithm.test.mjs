// Testes unitarios do algoritmo de recomendacao do descanso (utils/algorithm.js).
// Cada bloco corresponde a uma equacao/etapa descrita no TCC.

import { describe, it, expect } from 'vitest'
import {
  estimateMaxHeartRate,
  relativeHeartRate,
  estimateOneRepMax,
  relativeLoad,
  relativeRpe,
  exigenceIndex,
  baseRestTime,
  recoveryPercent,
  isHeartRateReadingValid,
  computeBaseRest,
  evaluateRecoveryStep,
  advanceRest,
  receiveRestReading
} from '../utils/algorithm'
import { IES_WEIGHTS, IES_RANGES, REST_MAX_SECONDS } from '../utils/constants'

describe('Equacao A.1 - FC maxima estimada (Tanaka et al., 2001)', () => {
  it('calcula 208 - 0,7 x idade', () => {
    expect(estimateMaxHeartRate(30)).toBeCloseTo(187)
    expect(estimateMaxHeartRate(20)).toBeCloseTo(194)
    expect(estimateMaxHeartRate(50)).toBeCloseTo(173)
  })

  it('diminui conforme a idade aumenta', () => {
    expect(estimateMaxHeartRate(40)).toBeLessThan(estimateMaxHeartRate(25))
  })
})

describe('Equacao A.2 - FC relativa (reserva de FC, Karvonen)', () => {
  it('calcula (FCfim - FCref) / (FCmax - FCref)', () => {
    // (140 - 70) / (190 - 70) = 70 / 120
    expect(relativeHeartRate(140, 70, 190)).toBeCloseTo(0.5833, 4)
  })

  it('vale 0 quando a FC final e igual a de referencia', () => {
    expect(relativeHeartRate(70, 70, 190)).toBe(0)
  })

  it('vale 1 quando a FC final atinge a FC maxima estimada', () => {
    expect(relativeHeartRate(190, 70, 190)).toBe(1)
  })

  it('limita o resultado ao intervalo [0, 1]', () => {
    expect(relativeHeartRate(200, 70, 190)).toBe(1)
    expect(relativeHeartRate(60, 70, 190)).toBe(0)
  })

  it('retorna 0 quando a FC de referencia nao e menor que a FC maxima', () => {
    expect(relativeHeartRate(150, 190, 190)).toBe(0)
    expect(relativeHeartRate(150, 200, 190)).toBe(0)
  })
})

describe('Equacao A.3 - 1RM estimado (Epley)', () => {
  it('calcula carga x (1 + reps / 30)', () => {
    expect(estimateOneRepMax(100, 10)).toBeCloseTo(133.33, 2)
    expect(estimateOneRepMax(60, 30)).toBeCloseTo(120)
  })

  it('com uma repeticao fica levemente acima da carga', () => {
    expect(estimateOneRepMax(100, 1)).toBeCloseTo(103.33, 2)
  })
})

describe('Equacoes A.4 e A.6 - carga relativa e RPE normalizada', () => {
  it('carga relativa = carga / 1RM', () => {
    expect(relativeLoad(75, 100)).toBeCloseTo(0.75)
  })

  it('carga relativa limitada a 1', () => {
    expect(relativeLoad(120, 100)).toBe(1)
  })

  it('carga relativa vale 0 quando o 1RM e ausente ou invalido', () => {
    expect(relativeLoad(80, 0)).toBe(0)
    expect(relativeLoad(80, null)).toBe(0)
    expect(relativeLoad(80, -10)).toBe(0)
  })

  it('RPE normalizada = RPE / 10', () => {
    expect(relativeRpe(0)).toBe(0)
    expect(relativeRpe(8)).toBeCloseTo(0.8)
    expect(relativeRpe(10)).toBe(1)
  })

  it('RPE fora da escala 0-10 e limitada', () => {
    expect(relativeRpe(12)).toBe(1)
    expect(relativeRpe(-1)).toBe(0)
  })
})

describe('Equacao 3.1 - Indice de Exigencia da Serie (IES)', () => {
  it('aplica os pesos 0,5 (FC) + 0,3 (carga) + 0,2 (RPE)', () => {
    // 0.5*0.5 + 0.3*0.75 + 0.2*0.8 = 0.25 + 0.225 + 0.16
    expect(exigenceIndex({ fcRel: 0.5, cargaRel: 0.75, rpeRel: 0.8 })).toBeCloseTo(0.635)
  })

  it('vale 0 com todos os componentes minimos e 1 com todos maximos', () => {
    expect(exigenceIndex({ fcRel: 0, cargaRel: 0, rpeRel: 0 })).toBe(0)
    expect(exigenceIndex({ fcRel: 1, cargaRel: 1, rpeRel: 1 })).toBeCloseTo(1)
  })

  it('a FC tem o maior peso no indice', () => {
    const soFc = exigenceIndex({ fcRel: 1, cargaRel: 0, rpeRel: 0 })
    const soCarga = exigenceIndex({ fcRel: 0, cargaRel: 1, rpeRel: 0 })
    const soRpe = exigenceIndex({ fcRel: 0, cargaRel: 0, rpeRel: 1 })
    expect(soFc).toBeGreaterThan(soCarga)
    expect(soCarga).toBeGreaterThan(soRpe)
  })
})

describe('Parametros do IES', () => {
  it('os pesos do IES somam 1', () => {
    expect(IES_WEIGHTS.fc + IES_WEIGHTS.carga + IES_WEIGHTS.rpe).toBeCloseTo(1)
  })

  it('as faixas do IES sao crescentes, terminam em 1 e nao passam do teto de 300s', () => {
    for (let i = 1; i < IES_RANGES.length; i++) {
      expect(IES_RANGES[i].max).toBeGreaterThan(IES_RANGES[i - 1].max)
      expect(IES_RANGES[i].tBase).toBeGreaterThan(IES_RANGES[i - 1].tBase)
    }
    expect(IES_RANGES[IES_RANGES.length - 1].max).toBe(1)
    IES_RANGES.forEach((r) => expect(r.tBase).toBeLessThanOrEqual(REST_MAX_SECONDS))
  })
})

describe('Tabela 1 - tempo-base de descanso a partir do IES', () => {
  it.each([
    [0.0, 60],
    [0.3, 60],
    [0.449, 60],
    [0.45, 90],
    [0.6, 90],
    [0.65, 120],
    [0.79, 120],
    [0.8, 180],
    [0.95, 180],
    [1.0, 180]
  ])('IES %f -> %i s', (ies, esperado) => {
    expect(baseRestTime(ies)).toBe(esperado)
  })
})

describe('Equacao A.7 - percentual de recuperacao da FC', () => {
  it('calcula (FCfim - FCatual) / (FCfim - FCref) x 100', () => {
    // (150 - 110) / (150 - 70) = 40 / 80
    expect(recoveryPercent(150, 110, 70)).toBeCloseTo(50)
    expect(recoveryPercent(150, 130, 70)).toBeCloseTo(25)
  })

  it('vale 0% logo apos a serie e 100% quando volta a FC de referencia', () => {
    expect(recoveryPercent(150, 150, 70)).toBe(0)
    expect(recoveryPercent(150, 70, 70)).toBe(100)
  })

  it('limita o resultado ao intervalo [0, 100]', () => {
    expect(recoveryPercent(150, 60, 70)).toBe(100)
    expect(recoveryPercent(150, 160, 70)).toBe(0)
  })

  it('considera recuperado (100%) quando a FC nao subiu durante a serie', () => {
    expect(recoveryPercent(70, 75, 70)).toBe(100)
    expect(recoveryPercent(65, 75, 70)).toBe(100)
  })
})

describe('RNF06 - validacao da leitura de FC', () => {
  it.each([30, 60, 120, 250])('aceita leitura plausivel (%i bpm)', (hr) => {
    expect(isHeartRateReadingValid(hr)).toBe(true)
  })

  it.each([0, 29, 251, 300, -5])('rejeita leitura fora da faixa (%i bpm)', (hr) => {
    expect(isHeartRateReadingValid(hr)).toBe(false)
  })

  it.each([NaN, Infinity, null, undefined, '80'])('rejeita valor nao numerico (%s)', (hr) => {
    expect(isHeartRateReadingValid(hr)).toBe(false)
  })
})

describe('Pipeline completo: caracterizacao da serie -> tempo-base', () => {
  it('serie moderada gera descanso de 120s', () => {
    const r = computeBaseRest({ age: 30, fcRef: 70, fcFim: 150, load: 80, reps: 10, rpe: 8 })

    expect(r.fcMaxEst).toBeCloseTo(187)
    expect(r.fcRel).toBeCloseTo(80 / 117, 4)
    expect(r.oneRepMaxRef).toBeCloseTo(106.67, 2)
    expect(r.cargaRel).toBeCloseTo(0.75)
    expect(r.rpeRel).toBeCloseTo(0.8)
    expect(r.ies).toBeCloseTo(0.5 * (80 / 117) + 0.3 * 0.75 + 0.2 * 0.8, 6)
    expect(r.tBase).toBe(120)
  })

  it('serie leve (FC pouco elevada, RPE baixa) gera descanso de 60s', () => {
    const r = computeBaseRest({ age: 25, fcRef: 70, fcFim: 90, load: 20, reps: 30, rpe: 3 })
    expect(r.ies).toBeLessThan(0.45)
    expect(r.tBase).toBe(60)
  })

  it('serie intensa (FC proxima da maxima, RPE 10) gera descanso de 180s', () => {
    const r = computeBaseRest({ age: 30, fcRef: 60, fcFim: 180, load: 100, reps: 3, rpe: 10 })
    expect(r.ies).toBeGreaterThanOrEqual(0.8)
    expect(r.tBase).toBe(180)
  })

  it('mantendo carga e reps, FC final e RPE maiores nunca reduzem o descanso', () => {
    const leve = computeBaseRest({ age: 30, fcRef: 70, fcFim: 100, load: 60, reps: 10, rpe: 4 })
    const pesada = computeBaseRest({ age: 30, fcRef: 70, fcFim: 170, load: 60, reps: 10, rpe: 9 })
    expect(pesada.ies).toBeGreaterThan(leve.ies)
    expect(pesada.tBase).toBeGreaterThanOrEqual(leve.tBase)
  })

  it('carga 0 (peso do corpo): carga relativa so pelas repeticoes, como com qualquer carga', () => {
    const semCarga = computeBaseRest({ age: 30, fcRef: 70, fcFim: 120, load: 0, reps: 15, rpe: 8 })
    const comCarga = computeBaseRest({ age: 30, fcRef: 70, fcFim: 120, load: 20, reps: 15, rpe: 8 })
    expect(semCarga.cargaRel).toBeCloseTo(30 / 45)
    expect(semCarga.ies).toBeCloseTo(comCarga.ies, 6)
    expect(semCarga.tBase).toBe(comCarga.tBase)
  })
})

describe('Secao 3.6.4 - monitoramento da recuperacao', () => {
  it('aguarda enquanto o tempo-base nao terminou', () => {
    expect(evaluateRecoveryStep({ elapsedSeconds: 59, tBase: 60, recoveryReading: 90 }))
      .toEqual({ done: false, reason: 'aguardando-tempo-base' })
  })

  it('encerra o descanso quando a recuperacao atinge 50% no tempo-base', () => {
    expect(evaluateRecoveryStep({ elapsedSeconds: 60, tBase: 60, recoveryReading: 50 }))
      .toEqual({ done: true, reason: 'recuperacao-atingida' })
    expect(evaluateRecoveryStep({ elapsedSeconds: 60, tBase: 60, recoveryReading: 80 }))
      .toEqual({ done: true, reason: 'recuperacao-atingida' })
  })

  it('estende o descanso em 30s quando a recuperacao e insuficiente', () => {
    expect(evaluateRecoveryStep({ elapsedSeconds: 60, tBase: 60, recoveryReading: 49 }))
      .toEqual({ done: false, reason: 'recuperacao-insuficiente', increment: 30 })
  })

  it('estende o descanso em 30s quando nao ha leitura adequada de FC', () => {
    expect(evaluateRecoveryStep({ elapsedSeconds: 60, tBase: 60, recoveryReading: null }))
      .toEqual({ done: false, reason: 'leitura-inadequada', increment: 30 })
  })

  it('encerra ao atingir o teto de 300s mesmo sem recuperacao', () => {
    expect(evaluateRecoveryStep({ elapsedSeconds: 300, tBase: 300, recoveryReading: 10 }))
      .toEqual({ done: true, reason: 'teto-300s' })
    expect(evaluateRecoveryStep({ elapsedSeconds: 310, tBase: 300, recoveryReading: null }))
      .toEqual({ done: true, reason: 'teto-300s' })
  })

  // Serie do historico da Figura 10b: FC_ref 76, FC_fim 101 e tempo-base de
  // 60s. A checagem dos 60s roda 1s atrasada, e a dos 90s so roda com a
  // leitura dos 91s, que chega depois do encerramento e fica fora do registro.
  it('checagem atrasada: o descanso termina no instante da reavaliacao, nao no da checagem', () => {
    const session = {
      fcRef: 76,
      currentSet: { fcFim: 101 },
      completedSets: [{}],
      rest: { tBase: 60, startedAt: 0, incrementsApplied: 0, lastRecoveryPercent: null, hrReadings: [], finished: false }
    }
    receiveRestReading(session, 92, 53000) // 36%
    advanceRest(session, 61000) // reavaliacao dos 60s: prorroga
    receiveRestReading(session, 88, 88000) // 52%
    receiveRestReading(session, 0, 91000) // inadequada; a reavaliacao dos 90s encerra antes dela

    expect(session.completedSets[0].rest).toEqual({
      tFinal: 90,
      incrementsApplied: 30,
      finishReason: 'recuperacao-atingida',
      hrReadings: [[53, 92], [88, 88]]
    })
    expect(session.lastKnownHr).toBe(88)
  })
})
