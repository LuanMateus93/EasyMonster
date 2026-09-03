// Editor grande de um unico campo da serie (exercicio/carga/repeticoes/RPE),
// aberto ao tocar no valor na tela de registro (setReview.js). Uma linha de
// botoes de ajuste por "nivel" de precisao (carga tem 5kg/1kg/0.5kg).

import { widget, align, text_style } from '@zos/ui'
import { getExerciseByIndex } from '../../utils/exercises'
import { COLOR } from '../theme'

export default {
  // Descreve como exibir/editar cada campo no editor grande. Metodo (nao
  // constante de modulo) para fechar sobre `this` e ler this.session.currentSet.
  // steps: tamanhos de passo do mais grosso pro mais fino, cada um vira uma
  // linha de botoes "-"/"+" no editor.
  fieldEditorMeta(field) {
    const set = this.session.currentSet
    const numericLabels = (step) => [`-${step}`, `+${step}`]
    const table = {
      exercise: {
        title: 'EXERCICIO',
        numeric: false,
        format: () => getExerciseByIndex(set.exerciseIndex).name,
        steps: [1],
        labelForStep: () => ['<', '>'],
        change: (delta) => this.changeExercise(delta)
      },
      load: {
        title: 'CARGA (kg)',
        numeric: true,
        format: () => String(set.load),
        steps: [5, 1, 0.5], // 5kg = passo rapido, 1kg/0.5kg = ajuste fino
        labelForStep: numericLabels,
        change: (delta) => this.changeLoad(delta)
      },
      reps: {
        title: 'REPETICOES',
        numeric: true,
        format: () => String(set.reps),
        steps: [1],
        labelForStep: numericLabels,
        change: (delta) => this.changeReps(delta)
      },
      rpe: {
        title: 'RPE (0-10)',
        numeric: true,
        format: () => String(set.rpe),
        steps: [1],
        labelForStep: numericLabels,
        change: (delta) => this.changeRpe(delta)
      }
    }
    return table[field]
  },

  openFieldEditor(field) {
    this.editingField = field
    this.render()
  },

  closeFieldEditor() {
    this.editingField = null
    this.render()
  },

  // Uma linha com dois botoes ("-passo" / "+passo") lado a lado.
  addStepButtonsRow(y, prevLabel, nextLabel, onPrev, onNext) {
    const rowW = this.safeRowWidth(y, 52, this.w - 60)
    const x = this.centerX(rowW)
    const gap = 14
    const halfW = Math.floor((rowW - gap) / 2)

    this.addWidget(widget.BUTTON, {
      x,
      y,
      w: halfW,
      h: 52,
      radius: 16,
      normal_color: COLOR.neutral,
      press_color: COLOR.neutralPress,
      text: prevLabel,
      text_size: 22,
      click_func: onPrev
    })

    this.addWidget(widget.BUTTON, {
      x: x + rowW - halfW,
      y,
      w: halfW,
      h: 52,
      radius: 16,
      normal_color: COLOR.neutral,
      press_color: COLOR.neutralPress,
      text: nextLabel,
      text_size: 22,
      click_func: onNext
    })
  },

  renderFieldEditor() {
    const meta = this.fieldEditorMeta(this.editingField)

    // Refs da lista de steppers pertencem a outra tela (setReview.js) -
    // zerar evita mexer em widget ja apagado.
    this.exerciseValueWidget = null
    this.loadValueWidget = null
    this.repsValueWidget = null
    this.rpeValueWidget = null

    // Sem scroll nesta tela - layout precisa caber nos 480px mesmo no pior
    // caso (carga, com 3 linhas de passo).
    const stepRowCount = meta.steps.length
    const items = [{ h: 44, gap: 20 }, { h: 80, gap: 28 }]
    for (let i = 0; i < stepRowCount; i++) {
      items.push({ h: 52, gap: i === stepRowCount - 1 ? 24 : 14 })
    }
    items.push({ h: 52 })

    const ys = this.layoutStack(items)
    const titleY = ys[0]
    const valueY = ys[1]
    const stepRowYs = ys.slice(2, 2 + stepRowCount)
    const backY = ys[2 + stepRowCount]

    this.addTitle(meta.title, titleY)

    this.editorValueWidget = this.addWidget(widget.TEXT, {
      x: 0,
      y: valueY,
      w: this.w,
      h: 80,
      color: COLOR.text,
      text_size: meta.numeric ? 56 : 28,
      align_h: align.CENTER_H,
      align_v: align.CENTER_V,
      text_style: text_style.NONE,
      text: meta.format()
    })

    meta.steps.forEach((step, i) => {
      const [prevLabel, nextLabel] = meta.labelForStep(step)
      this.addStepButtonsRow(
        stepRowYs[i], prevLabel, nextLabel,
        () => meta.change(-step), () => meta.change(step)
      )
    })

    this.addButton('Voltar', backY, () => this.closeFieldEditor(), { height: 52 })
  }
}
