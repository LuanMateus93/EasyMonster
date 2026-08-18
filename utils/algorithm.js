// Algoritmo de recomendacao do tempo de descanso (TCC, secao 3.6).
// Funcoes puras: recebem numeros, devolvem numeros. Sem I/O, sem UI,
// sem estado - facilita testar a logica isolada do resto do app.

import {
  IES_WEIGHTS,
  IES_RANGES,
  RECOVERY_THRESHOLD_PERCENT,
  REST_INCREMENT_SECONDS,
  REST_MAX_SECONDS,
  HR_MIN_PLAUSIBLE,
  HR_MAX_PLAUSIBLE
} from './constants'

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max)
}

// Equacao 3.1 - Tanaka, Monahan e Seals (2001).
export function estimateMaxHeartRate(age) {
  return 208 - 0.7 * age
}

// Equacao 3.2 - normalizacao inspirada na reserva de FC (Karvonen et al., 1957).
export function relativeHeartRate(fcFim, fcRef, fcMaxEst) {
  const span = fcMaxEst - fcRef
  if (span <= 0) return 0
  return clamp((fcFim - fcRef) / span, 0, 1)
}

// Equacao 3.3 - estimativa de 1RM por Epley (LeSuer et al., 1997).
export function estimateOneRepMax(load, reps) {
  return load * (1 + reps / 30)
}

// Equacao 3.4 - carga relativa e RPE normalizada.
export function relativeLoad(load, oneRepMaxRef) {
  if (!oneRepMaxRef || oneRepMaxRef <= 0) return 0
  return Math.min(1, load / oneRepMaxRef)
}

export function relativeRpe(rpe) {
  return clamp(rpe, 0, 10) / 10
}

// Equacao 3.5 - Indice de Exigencia da Serie (regra heuristica autoral).
export function exigenceIndex({ fcRel, cargaRel, rpeRel }) {
  return (
    IES_WEIGHTS.fc * fcRel +
    IES_WEIGHTS.carga * cargaRel +
    IES_WEIGHTS.rpe * rpeRel
  )
}

// Quadro 2 - selecao do tempo-base a partir do IES.
export function baseRestTime(ies) {
  const range = IES_RANGES.find((r) => ies < r.max)
  return range ? range.tBase : IES_RANGES[IES_RANGES.length - 1].tBase
}

// Equacao 3.6 - percentual operacional de recuperacao da FC durante o descanso.
export function recoveryPercent(fcFim, fcCurrent, fcRef) {
  const span = fcFim - fcRef
  if (span <= 0) return 100
  return clamp(((fcFim - fcCurrent) / span) * 100, 0, 100)
}

// RNF06 - leitura de FC evidentemente incorreta ou instavel.
export function isHeartRateReadingValid(hr) {
  return (
    typeof hr === 'number' &&
    Number.isFinite(hr) &&
    hr >= HR_MIN_PLAUSIBLE &&
    hr <= HR_MAX_PLAUSIBLE
  )
}

// Pipeline completo de caracterizacao da serie -> tempo-base (etapas 3.6.2-3.6.3).
export function computeBaseRest({ age, fcRef, fcFim, load, reps, rpe }) {
  const fcMaxEst = estimateMaxHeartRate(age)
  const fcRel = relativeHeartRate(fcFim, fcRef, fcMaxEst)
  const oneRepMaxRef = estimateOneRepMax(load, reps)
  const cargaRel = relativeLoad(load, oneRepMaxRef)
  const rpeRel = relativeRpe(rpe)
  const ies = exigenceIndex({ fcRel, cargaRel, rpeRel })
  const tBase = baseRestTime(ies)

  return { fcMaxEst, fcRel, oneRepMaxRef, cargaRel, rpeRel, ies, tBase }
}

// Equacao 3.7 - tempo final, dado o tempo-base ja definido e os acrescimos
// acumulados (por falta de recuperacao ou por leitura de sensor inadequada).
export function computeFinalRest(tBase, acrescimosSegundos) {
  return Math.min(REST_MAX_SECONDS, tBase + acrescimosSegundos)
}

// Decide o proximo passo do monitoramento de recuperacao (secao 3.6.4):
// concluido, precisa esperar mais REST_INCREMENT_SECONDS, ou bateu o teto.
export function evaluateRecoveryStep({ elapsedSeconds, tBase, recoveryReading }) {
  if (elapsedSeconds < tBase) {
    return { done: false, reason: 'aguardando-tempo-base' }
  }

  if (elapsedSeconds >= REST_MAX_SECONDS) {
    return { done: true, reason: 'teto-300s' }
  }

  if (recoveryReading == null) {
    return { done: false, reason: 'leitura-inadequada', increment: REST_INCREMENT_SECONDS }
  }

  if (recoveryReading >= RECOVERY_THRESHOLD_PERCENT) {
    return { done: true, reason: 'recuperacao-atingida' }
  }

  return { done: false, reason: 'recuperacao-insuficiente', increment: REST_INCREMENT_SECONDS }
}
