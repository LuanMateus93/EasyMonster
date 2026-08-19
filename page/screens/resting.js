// Tela de descanso: contagem regressiva adaptativa com base na recuperacao
// da FC, incluindo o App Service que mantem a logica rodando em segundo
// plano se o usuario sair do app.

import { widget, align, text_style, prop } from '@zos/ui'
import { start as startService, stop as stopService } from '@zos/app-service'
import { requestPermission } from '@zos/app'
import { REST_SERVICE_FILE } from '../../utils/constants'
import { recoveryPercent, evaluateRecoveryStep, isHeartRateReadingValid } from '../../utils/algorithm'
import { getExerciseByIndex } from '../../utils/exercises'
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
    const exercise = getExerciseByIndex(set.exerciseIndex)
    const rest = this.session.rest

    const [titleY, subY, countdownY, recoveryY, primaryY, skipY] = this.layoutStack([
      { h: 56, gap: 8 },
      { h: 30, gap: 24 },
      { h: 80, gap: 20 },
      { h: 34, gap: 32 },
      { h: 60, gap: 16 },
      { h: 50 }
    ])

    this.addTitle(exercise.name, titleY)
    this.addLabel(`Serie ${this.session.setNumber} concluida`, subY, { size: 18, height: 30 })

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

    this.recoveryWidget = this.addLabel(this.restDetailText(), recoveryY, { size: 20, height: 34 })

    this.primaryRestButton = this.addButton(
      rest.finished ? 'Nova Serie' : 'Recuperando...',
      primaryY,
      () => this.onPrimaryRestClick(),
      { height: 60 }
    )

    this.addButton('Pular Descanso', skipY, () => this.nextSet(), { danger: true, height: 50 })
  },

  restStatusText() {
    const rest = this.session.rest
    if (rest.finished) return 'Pronto!'
    const elapsed = Math.floor((Date.now() - rest.startedAt) / 1000)
    const checkpoint = rest.tBase + rest.incrementsApplied
    const remaining = Math.max(0, checkpoint - elapsed)
    return mmss(remaining)
  },

  restDetailText() {
    const rest = this.session.rest
    const hrText = rest.lastHr ? `FC ${rest.lastHr}` : 'FC --'
    const recText = `Recuperacao ${Math.round(rest.lastRecoveryPercent || 0)}%`
    return `${hrText}  |  ${recText}`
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
    this.updateRestTexts()
  },

  tickRest() {
    if (!this.session.rest || this.session.rest.finished) return
    this.evaluateRest()
    this.updateRestTexts()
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
      this.persist()
      try {
        stopService({ file: REST_SERVICE_FILE, complete_func: () => {} })
      } catch (e) {}
    } else if (step.increment) {
      rest.incrementsApplied += step.increment
      this.persist()
    }
  },

  updateRestTexts() {
    if (this.countdownWidget) this.countdownWidget.setProperty(prop.TEXT, this.restStatusText())
    if (this.recoveryWidget) this.recoveryWidget.setProperty(prop.TEXT, this.restDetailText())
    if (this.primaryRestButton) {
      this.primaryRestButton.setProperty(prop.MORE, {
        ...this.primaryRestButton.geom,
        text: this.session.rest.finished ? 'Nova Serie' : 'Recuperando...',
        normal_color: this.session.rest.finished ? COLOR.primary : COLOR.neutral,
        press_color: this.session.rest.finished ? COLOR.primaryPress : COLOR.neutralPress
      })
    }
  },

  onPrimaryRestClick() {
    if (this.session.rest.finished) this.nextSet()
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
