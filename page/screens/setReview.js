// Tela de registro dos dados da serie: exercicio, carga, repeticoes, RPE.
// Cada linha tem setas de ajuste rapido e, ao tocar no valor, abre o editor
// grande (ver screens/fieldEditor.js) para o mesmo campo.

import { prop } from '@zos/ui'
import { getExerciseByIndex } from '../../utils/exercises'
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

    // Ref do editor grande e da outra tela (renderFieldEditor) - zerar evita
    // que change*() tente atualizar um widget ja apagado por clearWidgets().
    this.editorValueWidget = null

    this.exerciseValueWidget = this.addStepperRow(
      'EXERCICIO', exercise.name, row1Y,
      () => this.changeExercise(-1), () => this.changeExercise(1),
      { prevGlyph: '<', nextGlyph: '>', onOpen: () => this.openFieldEditor('exercise') }
    )
    // Passo rapido de 5kg na lista - ajustes finos (1kg, 0.5kg) ficam no
    // editor grande (abre ao tocar no valor - ver fieldEditor.js).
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

    // "Cancelar Treino" fica disponivel aqui tambem - permite abandonar o
    // treino mesmo depois de finalizar a serie, antes de calcular o descanso.
    this.addButtonRow(buttonY, 56, [
      { text: 'Calcular', onClick: () => this.computeAndStartRest(), textSize: 20 },
      { text: 'Cancelar Treino', danger: true, onClick: () => this.cancelWorkout(), textSize: 18 }
    ])
  },

  // Atualiza o valor tanto na lista quanto no editor grande (fieldEditor.js)
  // sem um render() completo. So um dos dois esta na tela a cada momento -
  // o outro ref foi zerado (ver renderSetReview/renderFieldEditor).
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
    set.exerciseIndex += delta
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

    // Serie encerrada e ja caracterizada - acumula no session (persistido
    // junto com o resto), NAO grava no historico ainda. So vira historico de
    // verdade se o treino for finalizado (completeWorkout(), core.js) -
    // cancelar o treino descarta a sessao inteira, series incluidas.
    this.session.completedSets.push({
      setNumber: this.session.setNumber,
      exercise: getExerciseByIndex(set.exerciseIndex).name,
      load: set.load,
      reps: set.reps,
      rpe: set.rpe,
      fcFim: set.fcFim,
      fcMaxEst: result.fcMaxEst,
      fcRel: result.fcRel,
      cargaRel: result.cargaRel,
      rpeRel: result.rpeRel,
      ies: result.ies,
      tBase: result.tBase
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

    // O app-service so deve rodar com a pagina fechada (senao os dois
    // avaliam a recuperacao em paralelo e o servico pode notificar o fim
    // do descanso mesmo com o app aberto) - ele e iniciado no onDestroy().
    this.startHrListener((hr) => this.onRestReading(hr))
    this.startTicker(() => this.tickRest())
    this.render()
  }
}
