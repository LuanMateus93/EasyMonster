// Tela de descanso: contagem regressiva adaptativa com base na recuperacao
// da FC. Inicia o App Service, que mantem a logica rodando em segundo
// plano se o usuario sair do app.

import { widget, align, text_style, prop } from '@zos/ui'
import { start as startService, stop as stopService } from '@zos/app-service'
import { requestPermission } from '@zos/app'
import { notify } from '@zos/notification'
import { REST_SERVICE_FILE } from '../../utils/constants'
import { recoveryPercent, evaluateRecoveryStep, isHeartRateReadingValid } from '../../utils/algorithm'
import { EXERCISES } from '../../utils/constants'
import { COLOR, mmss } from '../theme'

export default {
  startBackgroundService() {
    try {
      requestPermission({
        permissions: ['device:os.bg_service', 'device:os.notification'],
        callback: () => {
          try {
            startService({
              file: REST_SERVICE_FILE,
              complete_func: (result) => {
                console.log('rest-service start', JSON.stringify(result))
              }
            })
          } catch (e) {
            console.log('nao foi possivel iniciar o servico em segundo plano', e)
          }
        }
      })
    } catch (e) {
      console.log('permissao de segundo plano indisponivel', e)
    }
  },

  renderResting() {
    const set = this.session.currentSet
    const exercise = EXERCISES[set.exerciseIndex]
    const rest = this.session.rest

    const [titleY, subY, countdownY, hrY, recoveryY, primaryY, secondaryY] = this.layoutStack([
      { h: 56, gap: 8 },
      { h: 30, gap: 20 },
      { h: 80, gap: 16 },
      { h: 32, gap: 6 },
      { h: 32, gap: 22 },
      { h: 60, gap: 14 },
      { h: 50 }
    ])

    this.addTitle(exercise.name, titleY)
    this.addLabel(
      rest.finished ? `Proxima: Serie ${this.session.setNumber + 1}` : `Serie ${this.session.setNumber} concluida`,
      subY,
      { size: 18, height: 30 }
    )

    this.countdownWidget = this.addWidget(widget.TEXT, {
      x: 0,
      y: countdownY,
      w: this.w,
      h: 80,
      color: COLOR.text,
      text_size: 60,
      align_h: align.CENTER_H,
      align_v: align.CENTER_V,
      text_style: text_style.NONE,
      text: this.restStatusText()
    })

    this.hrWidget = this.addLabel(this.restHrText(), hrY, { color: COLOR.text, size: 26, height: 32 })
    this.recoveryWidget = this.addLabel(this.restRecoveryText(), recoveryY, { color: COLOR.text, size: 24, height: 32 })

    if (rest.finished) {
      this.addButton('Iniciar Serie', primaryY, () => this.startNextSet(), { height: 60 })
      this.addButtonRow(secondaryY, 50, [
        {
          text: 'Finalizar Treino',
          onClick: () => this.completeWorkout(),
          normalColor: COLOR.neutral,
          pressColor: COLOR.neutralPress,
          textSize: 18
        },
        { text: 'Cancelar Treino', danger: true, onClick: () => this.cancelWorkout(), textSize: 18 }
      ])
    } else {
      // Botao inerte: so mostra o estado - avancar e sempre via "Pular Descanso".
      this.addButton('Recuperando...', primaryY, () => {}, {
        height: 60,
        normalColor: COLOR.neutral,
        pressColor: COLOR.neutralPress
      })
      this.addButtonRow(secondaryY, 50, [
        {
          text: 'Pular Descanso',
          onClick: () => this.nextSet(),
          normalColor: COLOR.neutral,
          pressColor: COLOR.neutralPress,
          textSize: 18
        },
        { text: 'Cancelar Treino', danger: true, onClick: () => this.cancelWorkout(), textSize: 18 }
      ])
    }
  },

  restStatusText() {
    const rest = this.session.rest
    if (rest.finished) return 'Pronto!'
    const elapsed = Math.floor((Date.now() - rest.startedAt) / 1000)
    const checkpoint = rest.tBase + rest.incrementsApplied
    const remaining = Math.max(0, checkpoint - elapsed)
    return mmss(remaining)
  },

  restHrText() {
    const rest = this.session.rest
    return rest.lastHr ? `FC ${rest.lastHr} bpm` : 'FC --'
  },

  restRecoveryText() {
    const rest = this.session.rest
    return `Recuperacao ${Math.round(rest.lastRecoveryPercent || 0)}%`
  },

  onRestReading(hr) {
    const rest = this.session.rest
    if (!rest || rest.finished) return
    if (!isHeartRateReadingValid(hr)) return

    rest.lastHr = hr
    rest.lastHrAt = Date.now()
    rest.lastRecoveryPercent = recoveryPercent(this.session.currentSet.fcFim, hr, this.session.fcRef)
    this.persist()
    this.evaluateRest()
    this.refreshRestView()
  },

  tickRest() {
    if (!this.session.rest || this.session.rest.finished) return
    this.evaluateRest()
    this.refreshRestView()
  },

  evaluateRest() {
    const rest = this.session.rest
    if (!rest || rest.finished) return

    const elapsedSeconds = Math.floor((Date.now() - rest.startedAt) / 1000)
    const checkpoint = rest.tBase + rest.incrementsApplied
    const recoveryReading = rest.lastHrAt ? rest.lastRecoveryPercent : null

    const step = evaluateRecoveryStep({ elapsedSeconds, tBase: checkpoint, recoveryReading })

    if (step.done) {
      rest.finished = true
      rest.finishReason = step.reason
      // rest-service.js tambem pode detectar o fim primeiro - a flag evita
      // notificar 2x quando pagina e servico correm juntos por um instante.
      if (!rest.notified) {
        rest.notified = true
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
      }
      this.persist()
      try {
        stopService({ file: REST_SERVICE_FILE, complete_func: () => {} })
      } catch (e) {}
    } else if (step.increment) {
      rest.incrementsApplied += step.increment
      this.persist()
    }
  },

  // Enquanto descansando, so os textos mudam. Quando a recuperacao termina,
  // o conjunto de botoes muda, entao um re-render completo e mais simples
  // que tentar mutar widgets.
  refreshRestView() {
    if (this.session.rest.finished) {
      this.render()
    } else {
      this.updateRestTexts()
    }
  },

  updateRestTexts() {
    if (this.countdownWidget) this.countdownWidget.setProperty(prop.TEXT, this.restStatusText())
    if (this.hrWidget) this.hrWidget.setProperty(prop.TEXT, this.restHrText())
    if (this.recoveryWidget) this.recoveryWidget.setProperty(prop.TEXT, this.restRecoveryText())
  },

  startNextSet() {
    this.session.setNumber += 1
    this.session.rest = null
    try {
      stopService({ file: REST_SERVICE_FILE, complete_func: () => {} })
    } catch (e) {}
    this.startSet()
  },

  nextSet() {
    this.stopHrListener()
    this.stopTicker()
    try {
      stopService({ file: REST_SERVICE_FILE, complete_func: () => {} })
    } catch (e) {}

    this.session.setNumber += 1
    this.session.rest = null
    this.session.phase = 'set_ready'
    this.persist()
    this.render()
  }
}
