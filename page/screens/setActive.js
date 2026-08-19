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
      { h: 72 }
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
      text: '0:00'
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
    this.addButton('Finalizar Serie', buttonY, () => this.endSet())
  },

  onSetReading(hr) {
    if (!isHeartRateReadingValid(hr)) return
    this.lastKnownHr = hr
    if (this.hrValueWidget) {
      this.hrValueWidget.setProperty(prop.TEXT, String(hr))
    }
  },

  updateSetActiveTexts() {
    if (!this.timeWidget || !this.session.currentSet) return
    const elapsed = Math.floor((Date.now() - this.session.currentSet.startedAt) / 1000)
    this.timeWidget.setProperty(prop.TEXT, mmss(elapsed))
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
