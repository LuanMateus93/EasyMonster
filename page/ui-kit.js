// Helpers de widget reaproveitados por todas as telas: criar/limpar
// widgets, calcular posicoes que respeitam o vidro redondo do relogio, e
// montar os elementos comuns (titulo, label, botao, linha de stepper).
//
// Cada funcao aqui e um metodo do objeto Page (mesclado em index.js), entao
// `this` sempre se refere a instancia da pagina - e onde vivem this.w,
// this.h, this.isRound, this.widgets etc., inicializados em core.js.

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
  // altura (h) e o espaco livre ate o proximo (gap, ignorado no ultimo).
  // Resolve o layout "estranho" anterior: blocos colados numa tela e um
  // vazio enorme sobrando em outra, dependendo do tamanho real do relogio.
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

  // Numa tela redonda, um retangulo largo perto do topo/base fica com as
  // pontas cortadas pelo proprio vidro circular do relogio (a largura
  // visivel encolhe conforme se afasta do centro vertical). Isso e o que
  // deixava o botao "desajustado" nas fotos do usuario: o botao usava
  // this.w - 60 (quase o diametro inteiro) numa posicao ja distante do
  // centro. Aqui calculamos a largura maxima que cabe sem cortar, dada a
  // faixa vertical [y, y+h] que o widget ocupa.
  safeRowWidth(y, h, maxWidth) {
    if (!this.isRound) return maxWidth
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

  addButton(text, y, onClick, { danger = false, height = 72, width, normalColor, pressColor } = {}) {
    const w = this.safeRowWidth(y, height, width || this.w - 60)
    const x = this.centerX(w)
    const btn = this.addWidget(widget.BUTTON, {
      x,
      y,
      w,
      h: height,
      radius: 20,
      normal_color: normalColor != null ? normalColor : (danger ? COLOR.danger : COLOR.primary),
      press_color: pressColor != null ? pressColor : (danger ? COLOR.dangerPress : COLOR.primaryPress),
      text_size: 30,
      text,
      click_func: onClick
    })
    // setProperty(prop.MORE, ...) do BUTTON exige x/y/w/h no payload - sem
    // eles a chamada nao aplica nada (nem o texto, nem as cores), entao
    // guardamos a geometria aqui para reenviar em toda atualizacao parcial.
    btn.geom = { x, y, w, h: height }
    return btn
  },

  // onOpen (opcional): quando presente, o valor central deixa de ser um TEXT
  // estatico e vira um BUTTON que abre o editor grande do campo (ver
  // screens/fieldEditor.js) - o usuario ve o valor maior e pode ajustar por
  // gesto, em vez de so cutucar o "+"/"-" pequeno repetidas vezes.
  addStepperRow(label, value, y, onDecrement, onIncrement, { prevGlyph = '-', nextGlyph = '+', onOpen } = {}) {
    const rowH = 76
    const rowW = this.safeRowWidth(y, rowH, this.w - 40)
    const startX = this.centerX(rowW)
    const btnW = 56
    const valueY = y + 26
    // pad separa visualmente o "-"/"+" do valor no meio - sem isso os tres
    // ficavam com as bordas coladas, parecendo uma pilula so ("tudo junto e
    // grudado" reportado pelo usuario).
    const pad = 6
    const valueGeom = { x: startX + btnW + pad, y: valueY, w: rowW - btnW * 2 - pad * 2, h: 46 }

    this.addWidget(widget.TEXT, {
      x: startX,
      y,
      w: rowW,
      h: 24,
      color: COLOR.dim,
      text_size: 18,
      align_h: align.CENTER_H,
      align_v: align.CENTER_V,
      text_style: text_style.NONE,
      text: label
    })

    this.addWidget(widget.BUTTON, {
      x: startX,
      y: valueY,
      w: btnW,
      h: 46,
      radius: 14,
      normal_color: COLOR.neutral,
      press_color: COLOR.neutralPress,
      text: prevGlyph,
      text_size: 26,
      click_func: onDecrement
    })

    const valueWidget = onOpen
      ? this.addWidget(widget.BUTTON, {
          ...valueGeom,
          radius: 12,
          normal_color: COLOR.neutral,
          press_color: COLOR.neutralPress,
          text: String(value),
          text_size: 24,
          click_func: onOpen
        })
      : this.addWidget(widget.TEXT, {
          ...valueGeom,
          color: COLOR.text,
          text_size: 24,
          align_h: align.CENTER_H,
          align_v: align.CENTER_V,
          text_style: text_style.NONE,
          text: String(value)
        })
    // Mesma restricao do BUTTON documentada acima em addButton(): atualizar
    // so o texto exige reenviar x/y/w/h junto via prop.MORE. Guardamos aqui
    // pra quem for atualizar o valor depois (ver setReview.js) saber qual
    // caminho usar.
    if (onOpen) valueWidget.geom = valueGeom

    this.addWidget(widget.BUTTON, {
      x: startX + rowW - btnW,
      y: valueY,
      w: btnW,
      h: 46,
      radius: 14,
      normal_color: COLOR.neutral,
      press_color: COLOR.neutralPress,
      text: nextGlyph,
      text_size: 26,
      click_func: onIncrement
    })

    return valueWidget
  }
}
