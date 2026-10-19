// Helpers de widget reaproveitados por todas as telas: criar/limpar
// widgets, calcular posicoes que respeitam o vidro redondo do relogio, e
// montar os elementos comuns (titulo, label, botao, linha de stepper).
// Mesclado em Page (index.js), entao `this` e a instancia da pagina.

import { createWidget, deleteWidget, widget, align, text_style } from '@zos/ui'
import { COLOR } from './theme'

export default {
  addWidget(type, params) {
    const w = createWidget(type, params)
    this.widgets.push(w)
    return w
  },

  clearWidgets() {
    this.widgets.forEach((w) => {
      try {
        deleteWidget(w)
      } catch (e) {}
    })
    this.widgets = []
  },

  centerX(width) {
    return Math.round((this.w - width) / 2)
  },

  // Distribui uma coluna de itens verticalmente centralizada em this.h, em
  // vez de posicoes fixas assumindo sempre 480px. Cada item define sua
  // altura (h) e o espaco ate o proximo (gap, ignorado no ultimo).
  layoutStack(items) {
    const margin = 16
    let totalH = 0
    items.forEach((it, i) => {
      totalH += it.h
      if (i < items.length - 1) totalH += it.gap != null ? it.gap : 24
    })
    let y = Math.round((this.h - totalH) / 2)
    if (y < margin) y = margin

    const ys = []
    items.forEach((it, i) => {
      ys.push(y)
      y += it.h + (i < items.length - 1 ? (it.gap != null ? it.gap : 24) : 0)
    })
    return ys
  },

  // Numa tela redonda, a largura visivel encolhe conforme o widget se
  // afasta do centro vertical (vidro circular corta as pontas). Calcula a
  // largura maxima que cabe sem cortar, dada a faixa vertical [y, y+h].
  //
  // So vale pra quem cabe na altura fisica real (this.h): linha que so
  // existe porque a pagina rola (SCROLL_MODE_FREE, y+h > this.h) nao tem
  // uma posicao fisica fixa no vidro - a curvatura depende de onde a
  // rolagem deixa ela na hora, nao da posicao absoluta no layout. Tratar
  // como "fora dos limites" fazia o calculo assumir perto da borda curva
  // e forcar a largura minima (80px), espremendo a linha inteira.
  safeRowWidth(y, h, maxWidth) {
    if (!this.isRound) return maxWidth
    if (y < 0 || y + h > this.h) return maxWidth
    const r = this.w / 2
    const cy = this.h / 2
    const dy = Math.max(Math.abs(y - cy), Math.abs(y + h - cy))
    if (dy >= r) return 80
    const chord = 2 * Math.sqrt(r * r - dy * dy)
    return Math.max(80, Math.min(maxWidth, Math.floor(chord) - 28))
  },

  addTitle(text, y) {
    return this.addWidget(widget.TEXT, {
      x: 0,
      y,
      w: this.w,
      h: 56,
      color: COLOR.text,
      text_size: 36,
      align_h: align.CENTER_H,
      align_v: align.CENTER_V,
      text_style: text_style.NONE,
      text
    })
  },

  addLabel(text, y, { color = COLOR.dim, size = 24, height = 38 } = {}) {
    return this.addWidget(widget.TEXT, {
      x: 0,
      y,
      w: this.w,
      h: height,
      color,
      text_size: size,
      align_h: align.CENTER_H,
      align_v: align.CENTER_V,
      text_style: text_style.NONE,
      text
    })
  },

  addButton(text, y, onClick, { height = 72, normalColor, pressColor } = {}) {
    const w = this.safeRowWidth(y, height, this.w - 60)
    const x = this.centerX(w)
    const btn = this.addWidget(widget.BUTTON, {
      x,
      y,
      w,
      h: height,
      radius: 20,
      normal_color: normalColor != null ? normalColor : COLOR.primary,
      press_color: pressColor != null ? pressColor : COLOR.primaryPress,
      text_size: 30,
      text,
      click_func: onClick
    })
    // setProperty(prop.MORE, ...) do BUTTON exige x/y/w/h no payload -
    // guardamos a geometria para reenviar em toda atualizacao parcial.
    btn.geom = { x, y, w, h: height }
    return btn
  },

  // Duas acoes lado a lado na mesma linha (ex.: acao principal + "Cancelar
  // Treino") - permite oferecer cancelar em qualquer fase do treino sem
  // aumentar a altura do layout em telas que ja usam quase todo o vidro
  // redondo (resting.js, setReview.js).
  addButtonRow(y, height, buttons) {
    const gap = 12
    const rowW = this.safeRowWidth(y, height, this.w - 40)
    const btnW = Math.floor((rowW - gap) / 2)
    const startX = this.centerX(btnW * 2 + gap)
    return buttons.map((b, i) => {
      const x = startX + i * (btnW + gap)
      const btn = this.addWidget(widget.BUTTON, {
        x,
        y,
        w: btnW,
        h: height,
        radius: 16,
        normal_color: b.normalColor != null ? b.normalColor : (b.danger ? COLOR.danger : COLOR.primary),
        press_color: b.pressColor != null ? b.pressColor : (b.danger ? COLOR.dangerPress : COLOR.primaryPress),
        text_size: b.textSize,
        text: b.text,
        click_func: b.onClick
      })
      btn.geom = { x, y, w: btnW, h: height }
      return btn
    })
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

  // onOpen (opcional): quando presente, o valor central vira um BUTTON que
  // abre o editor grande do campo (screens/fieldEditor.js) em vez de um TEXT.
  // valueTextSize (opcional): tamanho do texto do valor central - menor que
  // o padrao (24) ajuda quando o valor e um texto mais longo (ex.: GRUPO).
  addStepperRow(label, value, y, onDecrement, onIncrement, { prevGlyph = '-', nextGlyph = '+', onOpen, valueTextSize = 24 } = {}) {
    const rowH = 84
    const rowW = this.safeRowWidth(y, rowH, this.w - 40)
    const startX = this.centerX(rowW)
    const btnW = 58
    const valueY = y + 26
    const pad = 6 // separa visualmente o "-"/"+" do valor no meio
    const valueGeom = { x: startX + btnW + pad, y: valueY, w: rowW - btnW * 2 - pad * 2, h: 52 }

    this.addWidget(widget.TEXT, {
      x: startX,
      y,
      w: rowW,
      h: 26,
      color: COLOR.dim,
      text_size: 20,
      align_h: align.CENTER_H,
      align_v: align.CENTER_V,
      text_style: text_style.NONE,
      text: label
    })

    this.addWidget(widget.BUTTON, {
      x: startX,
      y: valueY,
      w: btnW,
      h: 52,
      radius: 16,
      normal_color: COLOR.neutral,
      press_color: COLOR.neutralPress,
      text: prevGlyph,
      text_size: 28,
      click_func: onDecrement
    })

    const valueWidget = onOpen
      ? this.addWidget(widget.BUTTON, {
          ...valueGeom,
          radius: 14,
          normal_color: COLOR.neutral,
          press_color: COLOR.neutralPress,
          text: String(value),
          text_size: valueTextSize,
          click_func: onOpen
        })
      : this.addWidget(widget.TEXT, {
          ...valueGeom,
          color: COLOR.text,
          text_size: valueTextSize,
          align_h: align.CENTER_H,
          align_v: align.CENTER_V,
          text_style: text_style.NONE,
          text: String(value)
        })
    // Mesma restricao do addButton(): atualizar via prop.MORE exige x/y/w/h.
    if (onOpen) valueWidget.geom = valueGeom

    this.addWidget(widget.BUTTON, {
      x: startX + rowW - btnW,
      y: valueY,
      w: btnW,
      h: 52,
      radius: 16,
      normal_color: COLOR.neutral,
      press_color: COLOR.neutralPress,
      text: nextGlyph,
      text_size: 28,
      click_func: onIncrement
    })

    return valueWidget
  },

  // Widget sem conteudo visivel, so pra estender a altura total do
  // conteudo da pagina em SCROLL_MODE_FREE. Sem isso, o scroll para
  // exatamente onde o ultimo widget termina - se esse widget cair perto
  // da borda curva de baixo do vidro redondo, fica sem como puxar ele
  // pra uma posicao mais central/legivel.
  addSpacer(y, h) {
    return this.addWidget(widget.TEXT, {
      x: 0,
      y,
      w: 1,
      h,
      color: COLOR.text,
      text_size: 1,
      align_h: align.CENTER_H,
      align_v: align.CENTER_V,
      text_style: text_style.NONE,
      text: ''
    })
  }
}
