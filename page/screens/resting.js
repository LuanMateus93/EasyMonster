// Tela de descanso: contagem regressiva adaptativa com base na recuperacao
// da FC. O App Service e iniciado pelo onDestroy() de core.js (via
// startBackgroundService, tambem em core.js) quando o app fecha durante a
// serie ou com o descanso ainda em andamento. Esta tela para o servico quando
// o descanso termina ou ao seguir para a proxima serie.

import { widget, align, text_style, prop } from '@zos/ui'
import { EXERCISES } from '../../utils/constants'
import { receiveRestReading, advanceRest, finishRest } from '../../utils/algorithm'
import { COLOR, mmss } from '../theme'

export default {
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

  // "--" enquanto a leitura mais recente for inadequada (ou nao houver
  // nenhuma): sem Rec_FC(t), a proxima checagem soma 30s.
  restRecoveryText() {
    const percent = this.session.rest.lastRecoveryPercent
    return percent == null ? 'Recuperacao --' : `Recuperacao ${Math.round(percent)}%`
  },

  onRestReading(hr) {
    const rest = this.session.rest
    if (!rest) return

    // Tela "Pronto!" (descanso encerrado): a leitura valida so atualiza a
    // ultima FC valida, com que a proxima serie abre.
    if (rest.finished) {
      this.recordLastKnownHr(hr)
      return
    }

    const step = receiveRestReading(this.session, hr, Date.now())
    this.lastKnownHr = this.session.lastKnownHr
    this.persist()
    if (step.done) this.stopBackgroundService()
    this.refreshRestView()
  },

  tickRest() {
    if (!this.session.rest || this.session.rest.finished) return
    this.evaluateRest()
    this.refreshRestView()
  },

  evaluateRest() {
    const step = advanceRest(this.session, Date.now())

    if (step.done) {
      this.persist()
      this.stopBackgroundService()
    } else if (step.increment) {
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
    this.stopBackgroundService()
    this.startSet()
  },

  // "Pular Descanso": o descanso termina aqui, e o tempo ate o toque fica
  // como tempo final na serie (finishRest).
  nextSet() {
    this.stopTicker()
    this.stopBackgroundService()

    finishRest(this.session, 'descanso-pulado', Date.now())
    this.session.setNumber += 1
    this.session.rest = null
    this.session.phase = 'set_ready'
    this.persist()
    this.render()
  }
}
