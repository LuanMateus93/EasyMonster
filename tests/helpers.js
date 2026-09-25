// Monta a logica do treino usando o codigo real do app (page/core.js, setReview.js e resting.js)

import { vi } from 'vitest'
import core from '../page/core'
import setReview from '../page/screens/setReview'
import resting from '../page/screens/resting'

// Pra não dar erro nos módulos importados no arquivos do app real
vi.mock('@zos/ui', () => ({}))
vi.mock('@zos/page', () => ({}))
vi.mock('@zos/sensor', () => ({}))
vi.mock('@zos/device', () => ({}))
vi.mock('@zos/display', () => ({}))
vi.mock('@zos/interaction', () => ({}))
vi.mock('@zos/app', () => ({}))

export function criarTreino({ age = 30, fcRef = 70 } = {}) {
  const treino = Object.assign({}, core, setReview, resting, {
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
