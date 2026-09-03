// Tela "pronto para a proxima serie": ponte entre series, com opcao de
// encerrar o treino (finalizar, guardando o progresso, ou cancelar,
// descartando tudo).

import { COLOR } from '../theme'

export default {
  renderSetReady() {
    const [titleY, labelY, startY, finishY] = this.layoutStack([
      { h: 56, gap: 24 },
      { h: 38, gap: 48 },
      { h: 72, gap: 20 },
      { h: 56 }
    ])
    this.addTitle(`Serie ${this.session.setNumber}`, titleY)
    this.addLabel('Pronto para comecar?', labelY)
    this.addButton('Iniciar Serie', startY, () => this.startSet())
    this.addButtonRow(finishY, 56, [
      {
        text: 'Finalizar Treino',
        onClick: () => this.completeWorkout(),
        normalColor: COLOR.neutral,
        pressColor: COLOR.neutralPress,
        textSize: 18
      },
      { text: 'Cancelar Treino', danger: true, onClick: () => this.cancelWorkout(), textSize: 18 }
    ])
  },

  startSet() {
    const previous = this.session.currentSet
    this.session.currentSet = {
      exerciseIndex: previous ? previous.exerciseIndex : 0,
      load: previous ? previous.load : 20,
      reps: previous ? previous.reps : 10,
      rpe: previous ? previous.rpe : 5,
      fcStart: this.lastKnownHr,
      fcFim: null,
      startedAt: Date.now()
    }
    this.session.phase = 'set_active'
    this.persist()
    this.startHrListener((hr) => this.onSetReading(hr))
    this.startTicker(() => this.updateSetActiveTexts())
    this.render()
  }
}
