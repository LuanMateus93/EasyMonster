// Pagina unica com maquina de estados (fases do treino), em vez de varias
// paginas via @zos/router. Motivo: uma pagina normal do Zepp OS so tem
// onInit/build/onDestroy - nao existe onPause/onResume - entao ao sair do
// app ela e destruida. Reabrir sempre cai de novo em onInit/build, e e
// exatamente ali que o estado salvo em utils/state.js e relido para
// reconstruir a fase certa (isso e o requisito de "continuar de onde
// parou" pedido pelo autor).

import { createWidget, deleteWidget, widget, align, text_style, prop } from '@zos/ui'
import { HeartRate } from '@zos/sensor'
import { getProfile } from '@zos/user'
import { getDeviceInfo, SCREEN_SHAPE_ROUND } from '@zos/device'
import { start as startService, stop as stopService } from '@zos/app-service'
import { requestPermission } from '@zos/app'

import { loadSession, saveSession, clearSession } from '../utils/state'
import { getExerciseByIndex, EXERCISES } from '../utils/exercises'
import { REST_SERVICE_FILE, DEFAULT_AGE } from '../utils/constants'
import {
  computeBaseRest,
  recoveryPercent,
  evaluateRecoveryStep,
  isHeartRateReadingValid
} from '../utils/algorithm'

const COLOR = {
  text: 0xffffff,
  dim: 0x9a9a9a,
  primary: 0x2ecc71,
  primaryPress: 0x27ae60,
  neutral: 0x3a3a3a,
  neutralPress: 0x555555,
  danger: 0xe74c3c,
  dangerPress: 0xc0392b
}

function mmss(totalSeconds) {
  const s = Math.max(0, Math.round(totalSeconds))
  const m = Math.floor(s / 60)
  const r = s % 60
  return `${m}:${r < 10 ? '0' : ''}${r}`
}

Page({
  build() {
    // getDeviceInfo exige a permissao "data:os.device.info" no app.json.
    // Sem ela a chamada lanca excecao e, como e a primeira coisa executada
    // no build(), nenhum widget chega a ser criado - tela fica em branco
    // sem nenhum log visivel. Por isso o fallback aqui: mesmo que essa
    // chamada falhe de novo por outro motivo, o app continua desenhando.
    let width = 480
    let height = 480
    let isRound = true
    try {
      const info = getDeviceInfo()
      width = info.width
      height = info.height
      isRound = info.screenShape === SCREEN_SHAPE_ROUND
    } catch (e) {
      console.log('getDeviceInfo falhou, usando fallback 480x480 redondo', e)
    }
    this.w = width
    this.h = height
    this.isRound = isRound
    this.widgets = []
    this.hrSensor = null
    this.hrHandler = null
    this.tickTimer = null

    const existing = loadSession()
    this.session = existing && existing.phase && existing.phase !== 'idle'
      ? existing
      : this.createInitialSession()

    this.ensureAge()
    this.resumeSideEffects()
    this.render()
  },

  onDestroy() {
    this.stopHrListener()
    this.stopTicker()
    if (this.session) saveSession(this.session)
  },

  // ---------- estado ----------

  createInitialSession() {
    return {
      phase: 'idle',
      age: null,
      fcRef: null,
      setNumber: 0,
      currentSet: null,
      rest: null
    }
  },

  ensureAge() {
    if (this.session.age) return
    let age = DEFAULT_AGE
    try {
      const profile = getProfile()
      if (profile && typeof profile.age === 'number' && profile.age > 0) {
        age = profile.age
      }
    } catch (e) {
      // permissao nao concedida ou API indisponivel - segue com o fallback
    }
    this.session.age = age
  },

  persist() {
    saveSession(this.session)
  },

  // Reconstroi sensores/timers coerentes com a fase recuperada do disco.
  // E aqui que a continuidade em segundo plano vira realidade na tela.
  resumeSideEffects() {
    const phase = this.session.phase

    if (phase === 'capturing_ref') {
      this.startHrListener((hr) => this.onRefReading(hr))
    } else if (phase === 'set_active') {
      this.startHrListener((hr) => this.onSetReading(hr))
      this.startTicker(() => this.updateSetActiveTexts())
    } else if (phase === 'resting') {
      // O App Service pode ter continuado sozinho enquanto o app estava
      // fora. Agora que a pagina voltou ao primeiro plano, ela assume de
      // novo o trabalho e libera o servico (nao ha necessidade das duas
      // coisas rodando ao mesmo tempo).
      try {
        stopService({ file: REST_SERVICE_FILE, complete_func: () => {} })
      } catch (e) {}
      this.startHrListener((hr) => this.onRestReading(hr))
      this.startTicker(() => this.tickRest())
    }
  },

  // ---------- sensores e timers ----------

  startHrListener(onReading) {
    this.stopHrListener()
    this.hrSensor = new HeartRate()
    this.hrHandler = () => onReading(this.hrSensor.getCurrent())
    this.hrSensor.onCurrentChange(this.hrHandler)
  },

  stopHrListener() {
    if (this.hrSensor && this.hrHandler) {
      try {
        this.hrSensor.offCurrentChange(this.hrHandler)
      } catch (e) {}
    }
    this.hrSensor = null
    this.hrHandler = null
  },

  startTicker(fn) {
    this.stopTicker()
    this.tickTimer = setInterval(fn, 1000)
  },

  stopTicker() {
    if (this.tickTimer) clearInterval(this.tickTimer)
    this.tickTimer = null
  },

  // ---------- widgets ----------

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
    let totalH = 0
    items.forEach((it, i) => {
      totalH += it.h
      if (i < items.length - 1) totalH += it.gap != null ? it.gap : 24
    })
    let y = Math.round((this.h - totalH) / 2)
    if (y < 16) y = 16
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

  addButton(text, y, onClick, { danger = false, height = 72, width } = {}) {
    const w = this.safeRowWidth(y, height, width || this.w - 60)
    return this.addWidget(widget.BUTTON, {
      x: this.centerX(w),
      y,
      w,
      h: height,
      radius: 20,
      normal_color: danger ? COLOR.danger : COLOR.primary,
      press_color: danger ? COLOR.dangerPress : COLOR.primaryPress,
      text_size: 30,
      text,
      click_func: onClick
    })
  },

  addStepperRow(label, value, y, onDecrement, onIncrement) {
    const rowH = 76
    const rowW = this.safeRowWidth(y, rowH, this.w - 40)
    const startX = this.centerX(rowW)
    const btnW = 56
    const valueY = y + 26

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
      text: '-',
      text_size: 26,
      click_func: onDecrement
    })

    this.valueWidget = this.addWidget(widget.TEXT, {
      x: startX + btnW,
      y: valueY,
      w: rowW - btnW * 2,
      h: 46,
      color: COLOR.text,
      text_size: 24,
      align_h: align.CENTER_H,
      align_v: align.CENTER_V,
      text_style: text_style.NONE,
      text: String(value)
    })

    this.addWidget(widget.BUTTON, {
      x: startX + rowW - btnW,
      y: valueY,
      w: btnW,
      h: 46,
      radius: 14,
      normal_color: COLOR.neutral,
      press_color: COLOR.neutralPress,
      text: '+',
      text_size: 26,
      click_func: onIncrement
    })

    return this.valueWidget
  },

  // ---------- render dispatcher ----------

  render() {
    this.clearWidgets()
    switch (this.session.phase) {
      case 'capturing_ref':
        this.renderCapturingRef()
        break
      case 'set_ready':
        this.renderSetReady()
        break
      case 'set_active':
        this.renderSetActive()
        break
      case 'set_review':
        this.renderSetReview()
        break
      case 'resting':
        this.renderResting()
        break
      default:
        this.renderHome()
    }
  },

  // ---------- fase: home ----------

  renderHome() {
    // Precisa bater com o tamanho real do PNG (assets/default.*/EasyMonsterLogo.png,
    // ja redimensionado para 113x130). O widget.IMG do Zepp OS nao redimensiona
    // pelo w/h informado aqui - ele so posiciona a imagem no tamanho nativo do
    // arquivo. Passar um w/h diferente do arquivo real cortava a logo (o que
    // apareceu nas fotos): o proximo widget era desenhado por cima da parte
    // da imagem que "sobrava" fora da altura assumida.
    const logoW = 113
    const logoH = 130
    const [logoY, titleY, labelY, buttonY] = this.layoutStack([
      { h: logoH, gap: 16 },
      { h: 56, gap: 20 },
      { h: 38, gap: 48 },
      { h: 72 }
    ])
    this.addWidget(widget.IMG, {
      x: this.centerX(logoW),
      y: logoY,
      w: logoW,
      h: logoH,
      src: 'EasyMonsterLogo.png'
    })
    this.addTitle('EasyMonster', titleY)
    this.addLabel('Descanso adaptativo no treino', labelY)
    this.addButton('Iniciar Treino', buttonY, () => this.startWorkout())
  },

  startWorkout() {
    this.session = this.createInitialSession()
    this.ensureAge()
    this.session.phase = 'capturing_ref'
    this.lastKnownHr = null
    this.persist()
    this.startHrListener((hr) => this.onRefReading(hr))
    this.render()
  },

  // ---------- fase: captura da FC de referencia ----------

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
    // O botao so faz algo quando ha leitura valida (ver confirmFcRef).
    // Enquanto isso ele fica visualmente neutro para deixar claro que
    // ainda nao da pra prosseguir - RNF07 do TCC exige nao seguir adiante
    // com sinal fisiologico ausente/de baixa qualidade.
    this.refButton = this.addButton(
      this.lastKnownHr ? 'Usar este valor' : 'Aguardando leitura de FC...',
      buttonY,
      () => this.confirmFcRef(),
      { height: 60 }
    )
    if (!this.lastKnownHr) {
      this.refButton.setProperty(prop.MORE, {
        normal_color: COLOR.neutral,
        press_color: COLOR.neutral
      })
    }
  },

  onRefReading(hr) {
    if (!isHeartRateReadingValid(hr)) return
    const justArrived = !this.lastKnownHr
    this.lastKnownHr = hr
    if (this.hrValueWidget) {
      this.hrValueWidget.setProperty(prop.TEXT, String(hr))
    }
    if (justArrived && this.refButton) {
      this.refButton.setProperty(prop.MORE, {
        text: 'Usar este valor',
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
  },

  // ---------- fase: pronto para a proxima serie ----------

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
    this.addButton('Finalizar Treino', finishY, () => this.finishWorkout(), { danger: true, height: 56 })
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
  },

  // ---------- fase: serie em execucao ----------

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
    this.persist()
    this.stopHrListener()
    this.stopTicker()
    this.render()
  },

  // ---------- fase: registro dos dados da serie ----------

  renderSetReview() {
    const set = this.session.currentSet
    const exercise = getExerciseByIndex(set.exerciseIndex)

    const [row1Y, row2Y, row3Y, row4Y, buttonY] = this.layoutStack([
      { h: 76, gap: 8 },
      { h: 76, gap: 8 },
      { h: 76, gap: 8 },
      { h: 76, gap: 20 },
      { h: 56 }
    ])

    this.addStepperRow('EXERCICIO', exercise.name, row1Y, () => this.changeExercise(-1), () => this.changeExercise(1))
    this.addStepperRow('CARGA (kg)', set.load, row2Y, () => this.changeLoad(-2.5), () => this.changeLoad(2.5))
    this.addStepperRow('REPETICOES', set.reps, row3Y, () => this.changeReps(-1), () => this.changeReps(1))
    this.addStepperRow('RPE (0-10)', set.rpe, row4Y, () => this.changeRpe(-1), () => this.changeRpe(1))

    // Texto curto de proposito: essa linha fica perto da borda inferior da
    // tela redonda, onde safeRowWidth() ja limita bastante a largura
    // disponivel - "Calcular Descanso" nao cabia sem estourar o botao.
    this.addButton('Calcular', buttonY, () => this.computeAndStartRest(), { height: 56 })
  },

  changeExercise(delta) {
    const set = this.session.currentSet
    set.exerciseIndex = ((set.exerciseIndex + delta) % EXERCISES.length + EXERCISES.length) % EXERCISES.length
    this.persist()
    this.render()
  },

  changeLoad(delta) {
    const set = this.session.currentSet
    set.load = Math.max(0, Math.round((set.load + delta) * 10) / 10)
    this.persist()
    this.render()
  },

  changeReps(delta) {
    const set = this.session.currentSet
    set.reps = Math.max(1, set.reps + delta)
    this.persist()
    this.render()
  },

  changeRpe(delta) {
    const set = this.session.currentSet
    set.rpe = Math.min(10, Math.max(0, set.rpe + delta))
    this.persist()
    this.render()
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
  },

  // ---------- fase: descanso ----------

  startBackgroundService() {
    try {
      requestPermission({
        permissions: ['device:os.bg_service', 'device:os.notification'],
        callback: () => {
          try {
            startService({
              file: REST_SERVICE_FILE,
              complete_func: (result) => {
                console.log('rest-service start', JSON.stringify(result))
              }
            })
          } catch (e) {
            console.log('nao foi possivel iniciar o servico em segundo plano', e)
          }
        }
      })
    } catch (e) {
      console.log('permissao de segundo plano indisponivel', e)
    }
  },

  renderResting() {
    const set = this.session.currentSet
    const exercise = getExerciseByIndex(set.exerciseIndex)
    const rest = this.session.rest

    const [titleY, subY, countdownY, recoveryY, primaryY, skipY] = this.layoutStack([
      { h: 56, gap: 8 },
      { h: 30, gap: 24 },
      { h: 80, gap: 20 },
      { h: 34, gap: 32 },
      { h: 60, gap: 16 },
      { h: 50 }
    ])

    this.addTitle(exercise.name, titleY)
    this.addLabel(`Serie ${this.session.setNumber} concluida`, subY, { size: 18, height: 30 })

    this.countdownWidget = this.addWidget(widget.TEXT, {
      x: 0,
      y: countdownY,
      w: this.w,
      h: 80,
      color: COLOR.text,
      text_size: 60,
      align_h: align.CENTER_H,
      align_v: align.CENTER_V,
      text_style: text_style.NONE,
      text: this.restStatusText()
    })

    this.recoveryWidget = this.addLabel(this.restDetailText(), recoveryY, { size: 20, height: 34 })

    this.primaryRestButton = this.addButton(
      rest.finished ? 'Nova Serie' : 'Recuperando...',
      primaryY,
      () => this.onPrimaryRestClick(),
      { height: 60 }
    )

    this.addButton('Pular Descanso', skipY, () => this.nextSet(), { danger: true, height: 50 })
  },

  restStatusText() {
    const rest = this.session.rest
    if (rest.finished) return 'Pronto!'
    const elapsed = Math.floor((Date.now() - rest.startedAt) / 1000)
    const checkpoint = rest.tBase + rest.incrementsApplied
    const remaining = Math.max(0, checkpoint - elapsed)
    return mmss(remaining)
  },

  restDetailText() {
    const rest = this.session.rest
    const hrText = rest.lastHr ? `FC ${rest.lastHr}` : 'FC --'
    const recText = `Recuperacao ${Math.round(rest.lastRecoveryPercent || 0)}%`
    return `${hrText}  |  ${recText}`
  },

  onRestReading(hr) {
    const rest = this.session.rest
    if (!rest || rest.finished) return
    if (!isHeartRateReadingValid(hr)) return

    rest.lastHr = hr
    rest.lastHrAt = Date.now()
    rest.lastRecoveryPercent = recoveryPercent(this.session.currentSet.fcFim, hr, this.session.fcRef)
    this.persist()
    this.evaluateRest()
    this.updateRestTexts()
  },

  tickRest() {
    if (!this.session.rest || this.session.rest.finished) return
    this.evaluateRest()
    this.updateRestTexts()
  },

  evaluateRest() {
    const rest = this.session.rest
    if (!rest || rest.finished) return

    const elapsedSeconds = Math.floor((Date.now() - rest.startedAt) / 1000)
    const checkpoint = rest.tBase + rest.incrementsApplied
    const recoveryReading = rest.lastHrAt ? rest.lastRecoveryPercent : null

    const step = evaluateRecoveryStep({ elapsedSeconds, tBase: checkpoint, recoveryReading })

    if (step.done) {
      rest.finished = true
      rest.finishReason = step.reason
      this.persist()
      try {
        stopService({ file: REST_SERVICE_FILE, complete_func: () => {} })
      } catch (e) {}
    } else if (step.increment) {
      rest.incrementsApplied += step.increment
      this.persist()
    }
  },

  updateRestTexts() {
    if (this.countdownWidget) this.countdownWidget.setProperty(prop.TEXT, this.restStatusText())
    if (this.recoveryWidget) this.recoveryWidget.setProperty(prop.TEXT, this.restDetailText())
    if (this.primaryRestButton) {
      this.primaryRestButton.setProperty(prop.MORE, {
        text: this.session.rest.finished ? 'Nova Serie' : 'Recuperando...',
        normal_color: this.session.rest.finished ? COLOR.primary : COLOR.neutral,
        press_color: this.session.rest.finished ? COLOR.primaryPress : COLOR.neutralPress
      })
    }
  },

  onPrimaryRestClick() {
    if (this.session.rest.finished) this.nextSet()
  },

  nextSet() {
    this.stopHrListener()
    this.stopTicker()
    try {
      stopService({ file: REST_SERVICE_FILE, complete_func: () => {} })
    } catch (e) {}

    this.session.setNumber += 1
    this.session.rest = null
    this.session.phase = 'set_ready'
    this.persist()
    this.render()
  },

  // ---------- encerramento ----------

  finishWorkout() {
    this.stopHrListener()
    this.stopTicker()
    try {
      stopService({ file: REST_SERVICE_FILE, complete_func: () => {} })
    } catch (e) {}

    clearSession()
    this.session = this.createInitialSession()
    this.render()
  }
})
