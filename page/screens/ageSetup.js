// Configuracao de idade: usada no calculo de FCmax_est (algorithm.js,
// equacao 3.1). Sempre informada manualmente pelo usuario - o app nao tem
// como saber a idade de ninguem sozinho, entao essa tela e a unica fonte
// do valor (ver core.js: this.profile.age, persistido em profile.json).

import { widget, align, text_style, prop } from '@zos/ui'
import { COLOR } from '../theme'
import { AGE_MIN, AGE_MAX, DEFAULT_AGE } from '../../utils/constants'

export default {
  // pendingStart: true quando a edicao foi aberta a partir do botao
  // "Iniciar Treino" sem idade ainda definida - nesse caso, confirmar aqui
  // encadeia direto pro inicio do treino em vez de so voltar pra home.
  openAgeSetup({ pendingStart = false } = {}) {
    this.ageDraft = this.hasAge() ? this.profile.age : DEFAULT_AGE
    this.pendingStartAfterAge = pendingStart
    this.editingAge = true
    this.render()
  },

  closeAgeSetup() {
    this.editingAge = false
    this.pendingStartAfterAge = false
    this.render()
  },

  changeAgeDraft(delta) {
    this.ageDraft = Math.min(AGE_MAX, Math.max(AGE_MIN, this.ageDraft + delta))
    if (this.ageValueWidget) this.ageValueWidget.setProperty(prop.TEXT, String(this.ageDraft))
  },

  confirmAgeSetup() {
    this.setAge(this.ageDraft)
    const shouldStart = this.pendingStartAfterAge
    this.editingAge = false
    this.pendingStartAfterAge = false
    if (shouldStart) {
      this.startWorkout()
    } else {
      this.render()
    }
  },

  renderAgeSetup() {
    const [titleY, valueY, stepY, confirmY, backY] = this.layoutStack([
      { h: 56, gap: 20 },
      { h: 80, gap: 28 },
      { h: 52, gap: 24 },
      { h: 60, gap: 14 },
      { h: 50 }
    ])

    this.addTitle('SUA IDADE', titleY)

    this.ageValueWidget = this.addWidget(widget.TEXT, {
      x: 0,
      y: valueY,
      w: this.w,
      h: 80,
      color: COLOR.text,
      text_size: 56,
      align_h: align.CENTER_H,
      align_v: align.CENTER_V,
      text_style: text_style.NONE,
      text: String(this.ageDraft)
    })

    this.addStepButtonsRow(
      stepY, '-1', '+1',
      () => this.changeAgeDraft(-1), () => this.changeAgeDraft(1)
    )

    this.addButton('Confirmar', confirmY, () => this.confirmAgeSetup(), { height: 60 })
    this.addButton('Voltar', backY, () => this.closeAgeSetup(), { height: 50, normalColor: COLOR.neutral, pressColor: COLOR.neutralPress })
  }
}
