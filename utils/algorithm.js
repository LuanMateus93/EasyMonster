// Algoritmo de recomendacao do tempo de descanso.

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

// Equacao A.1 - Tanaka, Monahan e Seals (2001).
export function estimateMaxHeartRate(age) {
  return 208 - 0.7 * age
}

// Equacao A.2 - normalizacao inspirada na reserva de FC (Karvonen et al., 1957).
export function relativeHeartRate(fcFim, fcRef, fcMaxEst) {
  const span = fcMaxEst - fcRef
  if (span <= 0) return 0
  return clamp((fcFim - fcRef) / span, 0, 1)
}

// Equacao A.3 - estimativa de 1RM por Epley (LeSuer et al., 1997).
export function estimateOneRepMax(load, reps) {
  return load * (1 + reps / 30)
}

// Equacao A.4 - carga relativa.
export function relativeLoad(load, oneRepMaxRef) {
  if (!oneRepMaxRef || oneRepMaxRef <= 0) return 0
  return clamp(load / oneRepMaxRef, 0, 1)
}

// Equacao A.6 - RPE normalizada (escala 0-10 para 0-1).
export function relativeRpe(rpe) {
  return clamp(rpe, 0, 10) / 10
}

// Equacao 3.1 - Indice de Exigencia da Serie (regra heuristica autoral).
export function exigenceIndex({ fcRel, cargaRel, rpeRel }) {
  return (
    IES_WEIGHTS.fc * fcRel +
    IES_WEIGHTS.carga * cargaRel +
    IES_WEIGHTS.rpe * rpeRel
  )
}

// Tabela 1 - selecao do tempo-base a partir do IES.
export function baseRestTime(ies) {
  const range = IES_RANGES.find((r) => ies < r.max)
  return range ? range.tBase : IES_RANGES[IES_RANGES.length - 1].tBase
}

// Equacao A.7 - percentual operacional de recuperacao da FC durante o descanso.
export function recoveryPercent(fcFim, fcCurrent, fcRef) {
  const span = fcFim - fcRef
  if (span <= 0) return 100
  return clamp(((fcFim - fcCurrent) / span) * 100, 0, 100)
}

// RNF06 - leitura de FC evidentemente incorreta. So confere a faixa plausivel
// (HR_MIN_PLAUSIBLE a HR_MAX_PLAUSIBLE); nao detecta instabilidade entre leituras.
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
  // Com 0 kg (peso do corpo) o 1RM estimado e 0: usa a Equacao A.5.
  const cargaRel = load > 0 ? relativeLoad(load, oneRepMaxRef) : 30 / (30 + reps)
  const rpeRel = relativeRpe(rpe)
  const ies = exigenceIndex({ fcRel, cargaRel, rpeRel })
  const tBase = baseRestTime(ies)

  return { fcMaxEst, fcRel, oneRepMaxRef, cargaRel, rpeRel, ies, tBase }
}

// Decide o proximo passo do monitoramento de recuperacao (secao 3.6.4)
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

// Regra do descanso (secao 3.6.4), a mesma para a tela de descanso
// (page/screens/resting.js) e para o App Service (app-service/rest-service.js),
// com o app aberto ou fechado.

// Fases em que o App Service acompanha a FC com o app fechado: serie em
// andamento ou descanso ainda nao encerrado.
export function isTrackedPhase(session) {
  return !!session && (session.phase === 'set_active' ||
    (session.phase === 'resting' && !!session.rest && !session.rest.finished))
}

// Segundos inteiros desde o inicio do descanso ate `now`.
function restElapsedSeconds(rest, now) {
  return Math.floor((now - rest.startedAt) / 1000)
}

// Guarda a leitura de FC mais recente do descanso. Valida: atualiza a FC
// exibida, o Rec_FC(t) e a ultima FC valida (lastKnownHr), com que a proxima
// serie abre e que vira FC_fim se nenhuma leitura valida chegar nela.
// Inadequada (fora de 30-250 bpm): nao entra no calculo e fica sem Rec_FC(t)
// (null) ate a proxima leitura valida. Toda leitura entra na curva do
// descanso (hrReadings) com o segundo em que chegou; a inadequada, como null.
export function recordRestReading(session, hr, now) {
  const rest = session.rest
  const valid = isHeartRateReadingValid(hr)
  rest.hrReadings.push([restElapsedSeconds(rest, now), valid ? hr : null])
  if (valid) {
    session.lastKnownHr = hr
    rest.lastHr = hr
    rest.lastRecoveryPercent = recoveryPercent(session.currentSet.fcFim, hr, session.fcRef)
  } else {
    rest.lastRecoveryPercent = null
  }
}

// Aplica, em ordem, as reavaliacoes que venceram ate `now` (o tempo-base e,
// depois, cada prorrogacao de 30s), cada uma com a leitura mais recente no
// instante dela: sem Rec_FC(t) (leitura inadequada ou nenhuma leitura),
// aplica a regra de contingencia de +30s. A reavaliacao do proprio instante
// `now` so entra se `inclusive`. Atualiza session.rest e devolve o ultimo passo.
function applyDueChecks(session, now, inclusive) {
  const rest = session.rest
  let step = rest.finished
    ? { done: true, reason: rest.finishReason }
    : { done: false, reason: 'aguardando-tempo-base' }
  while (!rest.finished) {
    const checkSeconds = rest.tBase + rest.incrementsApplied
    const checkAt = rest.startedAt + checkSeconds * 1000
    if (checkAt > now || (checkAt === now && !inclusive)) break
    step = evaluateRecoveryStep({
      elapsedSeconds: checkSeconds,
      tBase: checkSeconds,
      recoveryReading: rest.lastRecoveryPercent
    })
    if (step.done) {
      finishRest(session, step.reason, checkAt)
    } else {
      rest.incrementsApplied += step.increment
    }
  }
  return step
}

// Checagem do descanso no instante `now`: a tela checa a cada segundo; o App
// Service, a cada leitura e a cada minuto. Como cada reavaliacao usa a
// leitura do instante dela e o descanso termina no instante da reavaliacao,
// o resultado nao depende de quando a checagem roda.
export function advanceRest(session, now) {
  return applyDueChecks(session, now, true)
}

// Leitura de FC que chega no descanso, na tela ou no App Service. As
// reavaliacoes que venceram antes dela usam a leitura anterior; se uma delas
// encerrar o descanso, esta fica fora do registro e so atualiza a ultima FC
// valida, como na tela "Pronto!". Depois, guarda a leitura e checa o descanso.
export function receiveRestReading(session, hr, now) {
  applyDueChecks(session, now, false)
  if (session.rest.finished) {
    if (isHeartRateReadingValid(hr)) session.lastKnownHr = hr
  } else {
    recordRestReading(session, hr, now)
  }
  return advanceRest(session, now)
}

// Encerra o descanso no instante `at` (pela regra, o da reavaliacao que o
// encerrou; por "Pular Descanso", o do toque) e guarda o resultado dele na
// serie que o originou, a ultima de completedSets, que vai para o historico
// com o treino: tempo final (nunca acima de 300s), prorrogacoes, motivo do
// encerramento e as leituras de FC do descanso.
export function finishRest(session, reason, at) {
  const rest = session.rest
  rest.finished = true
  rest.finishReason = reason
  session.completedSets[session.completedSets.length - 1].rest = {
    tFinal: Math.min(restElapsedSeconds(rest, at), REST_MAX_SECONDS),
    incrementsApplied: rest.incrementsApplied,
    finishReason: reason,
    hrReadings: rest.hrReadings
  }
}
