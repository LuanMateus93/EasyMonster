// Tela de registro dos dados da serie: grupo, exercicio, carga, repeticoes,
// RPE. Cada linha tem setas de ajuste rapido. Exceto no GRUPO, tocar no valor
// abre o editor grande (ver screens/fieldEditor.js) para o mesmo campo.

import { prop } from '@zos/ui'
import { setScrollMode, SCROLL_MODE_FREE } from '@zos/page'
import { EXERCISES, EXERCISE_GROUPS } from '../../utils/constants'
import { computeBaseRest } from '../../utils/algorithm'

export default {
  renderSetReview() {
    const set = this.session.currentSet
    const exercise = EXERCISES[set.exerciseIndex]

    // Com GRUPO + EXERCICIO + CARGA + REPETICOES + RPE + botoes, o conteudo
    // passa da altura da tela - a pagina rola livremente (arrastar o dedo)
    // pra revelar o que nao coube, em vez de tentar espremer tudo.
    setScrollMode({ mode: SCROLL_MODE_FREE })

    const [, groupY, row1Y, row2Y, row3Y, row4Y, buttonY, spacerY] = this.layoutStack([
      // Espacador inicial (sem widget) - sem ele, GRUPO cai colado no topo
      // do vidro redondo (y=16) e a curvatura estreita demais a linha,
      // cortando o nome do grupo (ex.: "Panturrilha").
      { h: 0, gap: 36 },
      { h: 84, gap: 16 },
      { h: 84, gap: 16 },
      { h: 84, gap: 16 },
      { h: 84, gap: 16 },
      { h: 84, gap: 24 },
      { h: 76, gap: 20 },
      // Espacador final (sem widget) - da margem pra rolar os botoes pra
      // longe da borda curva de baixo em vez de pararem colados nela.
      { h: 120 }
    ])

    // Ref do editor grande e da outra tela (renderFieldEditor) - zerar evita
    // que change*() tente atualizar um widget ja apagado por clearWidgets().
    this.editorValueWidget = null

    this.groupValueWidget = this.addStepperRow(
      'GRUPO', exercise.group, groupY,
      () => this.changeGroup(-1), () => this.changeGroup(1),
      { prevGlyph: '<', nextGlyph: '>', valueTextSize: 20 }
    )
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
    this.addButtonRow(buttonY, 76, [
      { text: 'Calcular', onClick: () => this.computeAndStartRest(), textSize: 26 },
      { text: 'Cancelar Treino', danger: true, onClick: () => this.cancelWorkout(), textSize: 22 }
    ])
    this.addSpacer(spacerY, 120)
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

  changeGroup(delta) {
    const set = this.session.currentSet
    const currentGroup = EXERCISES[set.exerciseIndex].group
    const groupIndex = EXERCISE_GROUPS.indexOf(currentGroup)

    let nextGroupIndex
    if (delta > 0) {
      nextGroupIndex = groupIndex + 1 >= EXERCISE_GROUPS.length ? 0 : groupIndex + 1
    } else {
      nextGroupIndex = groupIndex - 1 < 0 ? EXERCISE_GROUPS.length - 1 : groupIndex - 1
    }
    const nextGroup = EXERCISE_GROUPS[nextGroupIndex]

    // Troca de grupo sempre cai no primeiro exercicio do novo grupo.
    set.exerciseIndex = EXERCISES.findIndex((e) => e.group === nextGroup)
    this.persist()
    this.updateFieldWidget(this.groupValueWidget, 'group', nextGroup)
    this.updateFieldWidget(this.exerciseValueWidget, 'exercise', EXERCISES[set.exerciseIndex].name)
  },

  changeExercise(delta) {
    const set = this.session.currentSet
    const currentGroup = EXERCISES[set.exerciseIndex].group
    // So circula dentro do grupo atual - trocar de grupo e responsabilidade
    // do stepper GRUPO (changeGroup), nao deste.
    const groupIndices = EXERCISES
      .map((_, i) => i)
      .filter((i) => EXERCISES[i].group === currentGroup)
    const position = groupIndices.indexOf(set.exerciseIndex)

    let nextPosition
    if (delta > 0) {
      nextPosition = position + 1 >= groupIndices.length ? 0 : position + 1
    } else {
      nextPosition = position - 1 < 0 ? groupIndices.length - 1 : position - 1
    }
    set.exerciseIndex = groupIndices[nextPosition]
    this.persist()
    this.updateFieldWidget(this.exerciseValueWidget, 'exercise', EXERCISES[set.exerciseIndex].name)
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
      exercise: EXERCISES[set.exerciseIndex].name,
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
      lastRecoveryPercent: null,
      // Leituras de FC do descanso, [segundo, FC]; vao para a serie em
      // completedSets quando o descanso termina (finishRest).
      hrReadings: [],
      finished: false,
      finishReason: null
    }
    this.session.phase = 'resting'
    this.persist()

    // O sensor ja esta ligado desde a captura: aqui so renova a tela acesa.
    // A pagina acompanha o descanso; o app-service so assume quando ela
    // fecha (onDestroy()), pra os dois nao avaliarem a recuperacao em paralelo.
    this.startHrListener()
    this.startTicker(() => this.tickRest())
    this.render()
  }
}
