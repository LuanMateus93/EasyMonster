// App Service (secao "riscos tecnicos", cap. 3.4.1 do TCC, aplicado aqui
// ao requisito de continuar em segundo plano).
//
// Roda separado da pagina. Segundo a documentacao oficial, aqui dentro
// NAO existem timers (setTimeout) nem UI - so sensor, arquivo e
// notificacao (docs.zepp.com/docs/guides/framework/device/app-service).
// Por isso a checagem de recuperacao so acontece quando o sensor de FC
// entrega uma nova leitura (onCurrentChange), nao numa contagem regressiva
// ativa. Isso e uma limitacao real da plataforma, nao uma escolha nossa.
//
// Objetivo unico deste servico: se o usuario sair do app durante o
// descanso, continuar acompanhando a FC e avisar (notificacao do sistema)
// quando o descanso for concluido. A pagina, quando reaberta, sempre
// recalcula o estado a partir do relogio de parede - este servico so
// adianta esse trabalho e garante o aviso.

import { HeartRate } from '@zos/sensor'
import { notify } from '@zos/notification'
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

function finishRest(session, reason) {
  session.rest.finished = true
  session.rest.finishReason = reason
  session.rest.notified = true
  saveSession(session)

  notify({
    title: 'EasyMonster',
    content: 'Descanso concluido. Volte ao relogio para iniciar a proxima serie.',
    vibrate: 1,
    actions: [{ text: 'OK' }]
  })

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
