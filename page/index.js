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
import { getDeviceInfo } from '@zos/device'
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
    try {
      const info = getDeviceInfo()
      width = info.width
      height = info.height
    } catch (e) {
      console.log('getDeviceInfo falhou, usando fallback 480x480', e)
    }
    this.w = width
    this.h = height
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

  addTitle(text, y) {
    return this.addWidget(widget.TEXT, {
      x: 0,
      y,
      w: this.w,
      h: 50,
      color: COLOR.text,
      text_size: 32,
      align_h: align.CENTER_H,
      align_v: align.CENTER_V,
      text_style: text_style.NONE,
      text
    })
  },

  addLabel(text, y, { color = COLOR.dim, size = 22 } = {}) {
    return this.addWidget(widget.TEXT, {
      x: 0,
      y,
      w: this.w,
      h: 34,
      color,
      text_size: size,
      align_h: align.CENTER_H,
      align_v: align.CENTER_V,
      text_style: text_style.NONE,
      text
    })
  },

  addButton(text, y, onClick, { danger = false, height = 64, width } = {}) {
    const w = width || this.w - 60
    return this.addWidget(widget.BUTTON, {
      x: this.centerX(w),
      y,
      w,
      h: height,
      radius: 16,
      normal_color: danger ? COLOR.danger : COLOR.primary,
      press_color: danger ? COLOR.dangerPress : COLOR.primaryPress,
      text_size: 26,
      text,
      click_func: onClick
    })
  },

  addStepperRow(label, value, y, onDecrement, onIncrement) {
    const rowW = this.w - 40
    const startX = this.centerX(rowW)
    const btnW = 56

    this.addWidget(widget.TEXT, {
      x: startX,
      y,
      w: rowW,
      h: 28,
      color: COLOR.dim,
      text_size: 18,
      align_h: align.CENTER_H,
      align_v: align.CENTER_V,
      text_style: text_style.NONE,
      text: label
    })

    this.addWidget(widget.BUTTON, {
      x: startX,
      y: y + 28,
      w: btnW,
      h: 48,
      radius: 12,
      normal_color: COLOR.neutral,
      press_color: COLOR.neutralPress,
      text: '-',
      text_size: 26,
      click_func: onDecrement
    })

    this.valueWidget = this.addWidget(widget.TEXT, {
      x: startX + btnW,
      y: y + 28,
      w: rowW - btnW * 2,
      h: 48,
      color: COLOR.text,
      text_size: 24,
      align_h: align.CENTER_H,
      align_v: align.CENTER_V,
      text_style: text_style.NONE,
      text: String(value)
    })

    this.addWidget(widget.BUTTON, {
      x: startX + rowW - btnW,
      y: y + 28,
      w: btnW,
      h: 48,
      radius: 12,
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
    this.addTitle('EasyMonster', 60)
    this.addLabel('Descanso adaptativo no treino', 110)
    this.addButton('Iniciar Treino', 220, () => this.startWorkout())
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
    this.addTitle('FC de referencia', 50)
    this.addLabel('Fique parado alguns segundos', 100, { size: 18 })
    this.hrValueWidget = this.addWidget(widget.TEXT, {
      x: 0,
      y: 150,
      w: this.w,
      h: 70,
      color: COLOR.text,
      text_size: 54,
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
      260,
      () => this.confirmFcRef(),
      { height: 56 }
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
    this.addTitle(`Serie ${this.session.setNumber}`, 60)
    this.addLabel('Pronto para comecar?', 110)
    this.addButton('Iniciar Serie', 200, () => this.startSet())
    this.addButton('Finalizar Treino', 290, () => this.finishWorkout(), { danger: true, height: 52 })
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
    this.addTitle(`Serie ${this.session.setNumber}`, 40)
    this.timeWidget = this.addWidget(widget.TEXT, {
      x: 0,
      y: 90,
      w: this.w,
      h: 50,
      color: COLOR.dim,
      text_size: 26,
      align_h: align.CENTER_H,
      align_v: align.CENTER_V,
      text_style: text_style.NONE,
      text: '0:00'
    })
    this.hrValueWidget = this.addWidget(widget.TEXT, {
      x: 0,
      y: 150,
      w: this.w,
      h: 70,
      color: COLOR.text,
      text_size: 54,
      align_h: align.CENTER_H,
      align_v: align.CENTER_V,
      text_style: text_style.NONE,
      text: this.lastKnownHr ? String(this.lastKnownHr) : '--'
    })
    this.addButton('Finalizar Serie', 260, () => this.endSet())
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

    this.addStepperRow('EXERCICIO', exercise.name, 6, () => this.changeExercise(-1), () => this.changeExercise(1))
    this.addStepperRow('CARGA (kg)', set.load, 76, () => this.changeLoad(-2.5), () => this.changeLoad(2.5))
    this.addStepperRow('REPETICOES', set.reps, 146, () => this.changeReps(-1), () => this.changeReps(1))
    this.addStepperRow('RPE (0-10)', set.rpe, 216, () => this.changeRpe(-1), () => this.changeRpe(1))

    this.addButton('Calcular Descanso', 296, () => this.computeAndStartRest(), { height: 56 })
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

    this.addTitle(exercise.name, 30)
    this.addLabel(`Serie ${this.session.setNumber} concluida`, 78, { size: 16 })

    this.countdownWidget = this.addWidget(widget.TEXT, {
      x: 0,
      y: 110,
      w: this.w,
      h: 70,
      color: COLOR.text,
      text_size: 54,
      align_h: align.CENTER_H,
      align_v: align.CENTER_V,
      text_style: text_style.NONE,
      text: this.restStatusText()
    })

    this.recoveryWidget = this.addLabel(this.restDetailText(), 185, { size: 18 })

    this.primaryRestButton = this.addButton(
      rest.finished ? 'Nova Serie' : 'Aguardando recuperacao',
      240,
      () => this.onPrimaryRestClick(),
      { height: 56 }
    )

    this.addButton('Pular Descanso', 306, () => this.nextSet(), { danger: true, height: 48 })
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
        text: this.session.rest.finished ? 'Nova Serie' : 'Aguardando recuperacao',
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
