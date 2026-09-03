// Tela de captura da FC de referencia, antes da primeira serie.

import { widget, align, text_style, prop } from '@zos/ui'
import { isHeartRateReadingValid } from '../../utils/algorithm'
import { COLOR } from '../theme'

export default {
  renderCapturingRef() {
    const [titleY, labelY, hrY, buttonY] = this.layoutStack([
      { h: 56, gap: 16 },
      { h: 30, gap: 32 },
      { h: 80, gap: 40 },
      { h: 60 }
    ])
    this.addTitle('FC de referencia', titleY)
    this.addLabel('Fique parado alguns segundos', labelY, { size: 20, height: 30 })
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
    // Neutro ate haver leitura valida - nao deixa prosseguir sem FC (ver confirmFcRef).
    // Cancelar fica sempre disponivel, mesmo sem leitura, pra desistir antes
    // de comecar o treino (ex.: entrou por engano, FC nao esta estabilizando).
    const hasReading = !!this.lastKnownHr
    const [confirmBtn] = this.addButtonRow(buttonY, 60, [
      {
        text: hasReading ? 'Usar valor' : 'Aguardando...',
        onClick: () => this.confirmFcRef(),
        normalColor: hasReading ? COLOR.primary : COLOR.neutral,
        pressColor: hasReading ? COLOR.primaryPress : COLOR.neutral,
        textSize: 18
      },
      { text: 'Cancelar', danger: true, onClick: () => this.cancelWorkout(), textSize: 18 }
    ])
    this.refButton = confirmBtn
  },

  onRefReading(hr) {
    if (!isHeartRateReadingValid(hr)) return
    const justArrived = !this.lastKnownHr
    this.lastKnownHr = hr
    this.session.lastKnownHr = hr
    this.persist()
    if (this.hrValueWidget) {
      this.hrValueWidget.setProperty(prop.TEXT, String(hr))
    }
    if (justArrived && this.refButton) {
      this.refButton.setProperty(prop.MORE, {
        ...this.refButton.geom,
        text: 'Usar valor',
        normal_color: COLOR.primary,
        press_color: COLOR.primaryPress
      })
    }
  },

  confirmFcRef() {
    if (!this.lastKnownHr) return // sem leitura valida ainda - botao inerte
    this.session.fcRef = this.lastKnownHr
    this.session.setNumber = 1
    this.session.phase = 'set_ready'
    this.persist()
    this.stopHrListener()
    this.render()
  }
}
