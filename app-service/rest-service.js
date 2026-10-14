// App Service: mantem o acompanhamento da FC com o app fechado - durante a
// serie (so registra a ultima FC, pra fcFim refletir o fim real da serie)
// e durante o descanso (avalia a recuperacao e encerra o descanso).
// Nao ha timers nem UI aqui (limitacao da plataforma) - a checagem so
// roda a cada nova leitura do sensor de FC (onCurrentChange).

import { HeartRate } from '@zos/sensor'
import { exit } from '@zos/app-service'
import { loadSession, saveSession } from '../utils/state'
import { recoveryPercent, evaluateRecoveryStep, isHeartRateReadingValid } from '../utils/algorithm'

let heartRateSensor = null
let onChangeHandler = null

function stopSensor() {
  if (heartRateSensor && onChangeHandler) {
    try {
      heartRateSensor.offCurrentChange(onChangeHandler)
    } catch (e) {
      // sensor pode ja ter sido liberado pelo sistema
    }
  }
  heartRateSensor = null
  onChangeHandler = null
}

function stopAndExit() {
  stopSensor()
  exit()
}

function isActiveRest(session) {
  return session.phase === 'resting' && session.rest && !session.rest.finished
}

function isTrackedPhase(session) {
  return !!session && (session.phase === 'set_active' || isActiveRest(session))
}

function finishRest(session, reason) {
  session.rest.finished = true
  session.rest.finishReason = reason
  saveSession(session)
  stopAndExit()
}

// Serie em andamento: so guarda a leitura - quem decide o fim da serie e o
// usuario ("Finalizar Serie", setActive.js), que usa lastKnownHr como fcFim.
function onSetReading(session, hr) {
  if (!isHeartRateReadingValid(hr)) return
  session.lastKnownHr = hr
  saveSession(session)
}

function onRestReading(session, hr) {
  const elapsedSeconds = Math.floor((Date.now() - session.rest.startedAt) / 1000)
  const checkpoint = session.rest.tBase + session.rest.incrementsApplied

  let recoveryReading = null
  if (isHeartRateReadingValid(hr)) {
    session.rest.lastHr = hr
    session.rest.lastHrAt = Date.now()
    recoveryReading = recoveryPercent(session.currentSet.fcFim, hr, session.fcRef)
    session.rest.lastRecoveryPercent = recoveryReading
  }

  const step = evaluateRecoveryStep({
    elapsedSeconds,
    tBase: checkpoint,
    recoveryReading
  })

  if (step.done) {
    finishRest(session, step.reason)
    return
  }

  if (step.increment) {
    session.rest.incrementsApplied += step.increment
  }

  saveSession(session)
}

AppService({
  onInit() {
    if (!isTrackedPhase(loadSession())) {
      exit()
      return
    }

    heartRateSensor = new HeartRate()

    onChangeHandler = () => {
      // Rele do disco a cada leitura: a pagina pode ter sido reaberta e
      // mudado de fase (ou encerrado o treino) enquanto o servico rodava.
      const current = loadSession()
      if (!isTrackedPhase(current)) {
        stopAndExit()
        return
      }

      const hr = heartRateSensor.getCurrent()
      if (current.phase === 'set_active') {
        onSetReading(current, hr)
      } else {
        onRestReading(current, hr)
      }
    }

    heartRateSensor.onCurrentChange(onChangeHandler)
  },

  onDestroy() {
    stopSensor()
  }
})
