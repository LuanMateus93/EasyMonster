// App Service: mantem o acompanhamento do descanso com o app fechado.
// Nao ha timers nem UI aqui (limitacao da plataforma) - a checagem so
// roda a cada nova leitura do sensor de FC (onCurrentChange).

import { HeartRate } from '@zos/sensor'
import { exit } from '@zos/app-service'
import { notify } from '@zos/notification'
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

function finishRest(session, reason) {
  session.rest.finished = true
  session.rest.finishReason = reason
  session.rest.notified = true
  saveSession(session)

  try {
    notify({
      title: 'EasyMonster',
      content: 'Descanso concluido. Volte ao relogio para iniciar a proxima serie.',
      vibrate: 1,
      actions: [{ text: 'Abrir', file: 'page/index' }]
    })
  } catch (e) {
    console.log('nao foi possivel notificar fim do descanso', e)
  }

  stopSensor()
  exit()
}

AppService({
  onInit() {
    const session = loadSession()

    if (!session || session.phase !== 'resting' || !session.rest) {
      exit()
      return
    }

    heartRateSensor = new HeartRate()

    onChangeHandler = () => {
      const current = loadSession()
      if (!current || current.phase !== 'resting' || !current.rest || current.rest.finished) {
        stopSensor()
        exit()
        return
      }

      const hr = heartRateSensor.getCurrent()
      const elapsedSeconds = Math.floor((Date.now() - current.rest.startedAt) / 1000)
      const checkpoint = current.rest.tBase + current.rest.incrementsApplied

      let recoveryReading = null
      if (isHeartRateReadingValid(hr)) {
        current.rest.lastHr = hr
        current.rest.lastHrAt = Date.now()
        recoveryReading = recoveryPercent(current.currentSet.fcFim, hr, current.fcRef)
        current.rest.lastRecoveryPercent = recoveryReading
      }

      const step = evaluateRecoveryStep({
        elapsedSeconds,
        tBase: checkpoint,
        recoveryReading
      })

      if (step.done) {
        finishRest(current, step.reason)
        return
      }

      if (step.increment) {
        current.rest.incrementsApplied += step.increment
      }

      saveSession(current)
    }

    heartRateSensor.onCurrentChange(onChangeHandler)
  },

  onDestroy() {
    stopSensor()
  }
})
