// App Service: mantem o acompanhamento da FC com o app fechado - durante a
// serie (so registra a ultima FC, pra fcFim refletir o fim real da serie)
// e durante o descanso (tambem registra a ultima FC, avalia a recuperacao e
// encerra o descanso).
// Nao ha timers nem UI aqui (limitacao da plataforma) - a checagem roda a
// cada nova leitura do sensor de FC (onCurrentChange) e a cada minuto
// (onPerMinute do sensor Time), mesmo sem leituras.

import { HeartRate, Time } from '@zos/sensor'
import { exit } from '@zos/app-service'
import { loadSession, saveSession } from '../utils/state'
import { isHeartRateReadingValid, isTrackedPhase, receiveRestReading, advanceRest } from '../utils/algorithm'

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

// Serie em andamento: so guarda a leitura - quem decide o fim da serie e o
// usuario ("Finalizar Serie", setActive.js), que usa lastKnownHr como fcFim.
function onSetReading(session, hr) {
  if (!isHeartRateReadingValid(hr)) return
  session.lastKnownHr = hr
  saveSession(session)
}

// Descanso: mesma regra da tela (utils/algorithm.js), checada a cada leitura.
function onRestReading(session, hr) {
  const step = receiveRestReading(session, hr, Date.now())
  saveSession(session)
  if (step.done) stopAndExit()
}

// A cada minuto, checa o descanso mesmo sem leitura nova. As reavaliacoes que
// venceram no intervalo saem iguais as da tela, porque cada uma usa a leitura
// do instante dela, e o descanso termina no instante da reavaliacao.
function onMinute() {
  const current = loadSession()
  if (!isTrackedPhase(current)) {
    stopAndExit()
    return
  }
  if (current.phase !== 'resting') return

  const step = advanceRest(current, Date.now())
  saveSession(current)
  if (step.done) stopAndExit()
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
    new Time().onPerMinute(onMinute)
  },

  onDestroy() {
    stopSensor()
  }
})
