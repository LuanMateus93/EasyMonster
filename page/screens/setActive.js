// Tela da serie em execucao: cronometro e FC ao vivo, ate "Finalizar Serie".

import { widget, align, text_style, prop } from '@zos/ui'
import { isHeartRateReadingValid } from '../../utils/algorithm'
import { COLOR, mmss } from '../theme'

export default {
  renderSetActive() {
    const [titleY, timeY, hrY, buttonY] = this.layoutStack([
      { h: 56, gap: 12 },
      { h: 44, gap: 28 },
      { h: 80, gap: 40 },
      { h: 60 }
    ])
    this.addTitle(`Serie ${this.session.setNumber}`, titleY)
    this.timeWidget = this.addWidget(widget.TEXT, {
      x: 0,
      y: timeY,
      w: this.w,
      h: 44,
      color: COLOR.dim,
      text_size: 28,
      align_h: align.CENTER_H,
      align_v: align.CENTER_V,
      text_style: text_style.NONE,
      // Calculado ja no render (e nao '0:00' fixo) - ao reabrir o app no
      // meio da serie, o cronometro nao "zera" ate o primeiro tick.
      text: this.setElapsedText()
    })
    this.hrValueWidget = this.addWidget(widget.TEXT, {
      x: 0,
      y: hrY,
      w: this.w,
      h: 80,
      color: COLOR.text,
      text_size: 60,
      align_h: align.CENTER_H,
      align_v: align.CENTER_V,
      text_style: text_style.NONE,
      text: this.lastKnownHr ? String(this.lastKnownHr) : '--'
    })
    // Cancelar aqui abandona o treino inteiro no meio da serie, sem passar
    // por set_review - distinto de "Finalizar Serie", que so encerra a serie
    // atual e segue o fluxo normal (descanso -> proxima serie).
    this.addButtonRow(buttonY, 60, [
      { text: 'Finalizar Serie', onClick: () => this.endSet(), textSize: 18 },
      { text: 'Cancelar Treino', danger: true, onClick: () => this.cancelWorkout(), textSize: 18 }
    ])
  },

  onSetReading(hr) {
    if (!isHeartRateReadingValid(hr)) return
    this.lastKnownHr = hr
    this.session.lastKnownHr = hr
    this.persist()
    if (this.hrValueWidget) {
      this.hrValueWidget.setProperty(prop.TEXT, String(hr))
    }
  },

  setElapsedText() {
    const set = this.session.currentSet
    if (!set) return '0:00'
    return mmss(Math.floor((Date.now() - set.startedAt) / 1000))
  },

  updateSetActiveTexts() {
    if (!this.timeWidget || !this.session.currentSet) return
    this.timeWidget.setProperty(prop.TEXT, this.setElapsedText())
  },

  endSet() {
    this.session.currentSet.fcFim = this.lastKnownHr || this.session.fcRef
    this.session.phase = 'set_review'
    this.editingField = null
    this.persist()
    this.stopHrListener()
    this.stopTicker()
    this.render()
  }
}
