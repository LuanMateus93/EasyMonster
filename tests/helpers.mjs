// Monta a logica do treino usando o codigo real do app (page/core.js,
// capturingRef.js, setReady.js, setActive.js, setReview.js e resting.js)

import { vi } from 'vitest'
import { HeartRate } from '@zos/sensor'
import core from '../page/core'
import capturingRef from '../page/screens/capturingRef'
import setReady from '../page/screens/setReady'
import setActive from '../page/screens/setActive'
import setReview from '../page/screens/setReview'
import resting from '../page/screens/resting'

// Sensor de FC falso: conta quantas vezes foi ligado e desligado e entrega
// a leitura que o teste mandar (enviarLeitura).
vi.mock('@zos/sensor', () => {
  const estado = { ligado: 0, desligado: 0, aoMudar: null, fc: null }
  class HeartRate {
    getCurrent() {
      return estado.fc
    }
    onCurrentChange(callback) {
      estado.ligado++
      estado.aoMudar = callback
    }
    offCurrentChange() {
      estado.desligado++
      estado.aoMudar = null
    }
  }
  HeartRate.estado = estado
  return { HeartRate }
})
export const sensor = HeartRate.estado

// Pra não dar erro nos módulos importados no arquivos do app real
vi.mock('@zos/ui', () => ({}))
vi.mock('@zos/page', () => ({}))
vi.mock('@zos/device', () => ({}))
vi.mock('@zos/display', () => ({}))
vi.mock('@zos/interaction', () => ({}))
vi.mock('@zos/app', () => ({}))

export function criarTreino({ age = 30, fcRef = 70 } = {}) {
  sensor.ligado = 0
  sensor.desligado = 0
  sensor.aoMudar = null
  sensor.fc = null
  const treino = Object.assign({}, core, capturingRef, setReady, setActive, setReview, resting, {
    render() {},
    startHrListener() {},
    resetToIdle() {}
  })
  treino.session = {
    ...core.createInitialSession(),
    phase: 'set_review',
    age,
    fcRef,
    startedAt: Date.now()
  }
  return treino
}

// Treino desde a captura da FC de referencia, com o sensor (falso) ligado
// pelo codigo real do app.
export function criarTreinoComSensor({ age = 30 } = {}) {
  const treino = criarTreino({ age, fcRef: null })
  treino.startHrListener = core.startHrListener
  treino.resetToIdle = core.resetToIdle
  treino.keepScreenAwake = () => {}
  treino.releaseScreen = () => {}
  treino.session.phase = 'capturing_ref'
  treino.startHrListener()
  return treino
}

// O sensor entrega uma leitura, como o relogio faz.
export function enviarLeitura(fc) {
  sensor.fc = fc
  sensor.aoMudar()
}

// Registra os dados de uma serie finalizada e executa o "Calcular".
export function calcularSerie(treino, { fcFim, load = 60, reps = 10, rpe = 7, exerciseIndex = 0 }) {
  treino.session.setNumber += 1
  treino.session.currentSet = { exerciseIndex, load, reps, rpe, fcFim }
  treino.computeAndStartRest()
}

// Avanca o relogio falso. O timer real da tela de descanso dispara a cada segundo e faz as checagens do descanso.
export function passarSegundos(segundos) {
  vi.advanceTimersByTime(segundos * 1000)
}

// Segundos decorridos desde o inicio do descanso.
export function tempoDeDescanso(treino) {
  return Math.floor((Date.now() - treino.session.rest.startedAt) / 1000)
}
