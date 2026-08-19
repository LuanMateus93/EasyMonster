// Tela de registro dos dados da serie: exercicio, carga, repeticoes, RPE.
// Cada linha tem setas de ajuste rapido e, ao tocar no valor, abre o editor
// grande (ver screens/fieldEditor.js) para o mesmo campo.

import { prop } from '@zos/ui'
import { getExerciseByIndex, EXERCISES } from '../../utils/exercises'
import { computeBaseRest } from '../../utils/algorithm'

export default {
  renderSetReview() {
    const set = this.session.currentSet
    const exercise = getExerciseByIndex(set.exerciseIndex)

    const [row1Y, row2Y, row3Y, row4Y, buttonY] = this.layoutStack([
      { h: 76, gap: 14 },
      { h: 76, gap: 14 },
      { h: 76, gap: 14 },
      { h: 76, gap: 24 },
      { h: 56 }
    ])

    // Os refs do editor grande sao da outra tela (renderFieldEditor) - so
    // existe um dos dois conjuntos de widgets vivo por vez. Zerar aqui evita
    // que change*() tente atualizar um widget que clearWidgets() ja apagou.
    this.editorValueWidget = null

    this.exerciseValueWidget = this.addStepperRow(
      'EXERCICIO', exercise.name, row1Y,
      () => this.changeExercise(-1), () => this.changeExercise(1),
      { prevGlyph: '<', nextGlyph: '>', onOpen: () => this.openFieldEditor('exercise') }
    )
    // Passo rapido de 5kg na lista, igual ao padrao do treino nativo da
    // Amazfit - ajustes mais finos (1kg, 0.5kg) ficam no editor grande
    // (abre ao tocar no valor - ver fieldEditor.js).
    this.loadValueWidget = this.addStepperRow(
      'CARGA (kg)', set.load, row2Y,
      () => this.changeLoad(-5), () => this.changeLoad(5),
      { onOpen: () => this.openFieldEditor('load') }
    )
    this.repsValueWidget = this.addStepperRow(
      'REPETICOES', set.reps, row3Y,
      () => this.changeReps(-1), () => this.changeReps(1),
      { onOpen: () => this.openFieldEditor('reps') }
    )
    this.rpeValueWidget = this.addStepperRow(
      'RPE (0-10)', set.rpe, row4Y,
      () => this.changeRpe(-1), () => this.changeRpe(1),
      { onOpen: () => this.openFieldEditor('rpe') }
    )

    // Texto curto de proposito: essa linha fica perto da borda inferior da
    // tela redonda, onde safeRowWidth() ja limita bastante a largura
    // disponivel - "Calcular Descanso" nao cabia sem estourar o botao.
    this.addButton('Calcular', buttonY, () => this.computeAndStartRest(), { height: 56 })
  },

  // updateFieldWidget mantem os dois lugares onde um valor pode aparecer
  // (a linha na lista e o numero grande do editor, em fieldEditor.js) em
  // dia sem um render() completo. So um dos dois esta de fato na tela a
  // cada momento - o outro ref foi zerado (ver renderSetReview /
  // renderFieldEditor) e o guard abaixo evita tocar nele.
  updateFieldWidget(listWidget, editorField, text) {
    if (listWidget) {
      if (listWidget.geom) {
        listWidget.setProperty(prop.MORE, { ...listWidget.geom, text })
      } else {
        listWidget.setProperty(prop.TEXT, text)
      }
    }
    if (this.editingField === editorField && this.editorValueWidget) {
      this.editorValueWidget.setProperty(prop.TEXT, text)
    }
  },

  changeExercise(delta) {
    const set = this.session.currentSet
    set.exerciseIndex = ((set.exerciseIndex + delta) % EXERCISES.length + EXERCISES.length) % EXERCISES.length
    this.persist()
    this.updateFieldWidget(this.exerciseValueWidget, 'exercise', getExerciseByIndex(set.exerciseIndex).name)
  },

  changeLoad(delta) {
    const set = this.session.currentSet
    set.load = Math.max(0, Math.round((set.load + delta) * 10) / 10)
    this.persist()
    this.updateFieldWidget(this.loadValueWidget, 'load', String(set.load))
  },

  changeReps(delta) {
    const set = this.session.currentSet
    set.reps = Math.max(1, set.reps + delta)
    this.persist()
    this.updateFieldWidget(this.repsValueWidget, 'reps', String(set.reps))
  },

  changeRpe(delta) {
    const set = this.session.currentSet
    set.rpe = Math.min(10, Math.max(0, set.rpe + delta))
    this.persist()
    this.updateFieldWidget(this.rpeValueWidget, 'rpe', String(set.rpe))
  },

  computeAndStartRest() {
    const set = this.session.currentSet
    const result = computeBaseRest({
      age: this.session.age,
      fcRef: this.session.fcRef,
      fcFim: set.fcFim,
      load: set.load,
      reps: set.reps,
      rpe: set.rpe
    })

    this.session.rest = {
      tBase: result.tBase,
      startedAt: Date.now(),
      incrementsApplied: 0,
      lastHr: set.fcFim,
      lastHrAt: Date.now(),
      lastRecoveryPercent: 0,
      finished: false,
      finishReason: null
    }
    this.session.phase = 'resting'
    this.persist()

    this.startBackgroundService()
    this.startHrListener((hr) => this.onRestReading(hr))
    this.startTicker(() => this.tickRest())
    this.render()
  }
}
