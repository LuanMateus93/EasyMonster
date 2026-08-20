// Ciclo de vida da pagina, estado da sessao, sensores/timers e o dispatcher
// de render(). O que qualquer tela precisa para existir, mas que nao e
// especifico de nenhuma tela.
//
// build()/onDestroy() sao os unicos hooks reais de uma Page do Zepp OS (nao
// ha onPause/onResume - ao sair do app a pagina e destruida). Reabrir cai
// de novo em build(), e e ali que o estado salvo em utils/state.js e relido
// para reconstruir a fase certa ("continuar de onde parou").
//
// render() chama this.renderHome/this.renderCapturingRef/etc., que vivem
// nos modulos de screens/* - esse acoplamento so existe em tempo de
// execucao (todos os modulos sao mesclados num so objeto em index.js), nao
// via import direto.

import { HeartRate } from '@zos/sensor'
import { getDeviceInfo, SCREEN_SHAPE_ROUND } from '@zos/device'
import { stop as stopService } from '@zos/app-service'
import { requestPermission } from '@zos/app'
import { notify } from '@zos/notification'

import { loadSession, saveSession, clearSession, loadProfile, saveProfile } from '../utils/state'
import { REST_SERVICE_FILE } from '../utils/constants'

export default {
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

    // Qual campo da tela de registro da serie esta aberto em edicao grande
    // (null = lista normal de steppers). Vive so na instancia da pagina,
    // nao e persistido - se o app for fechado no meio da edicao, reabre na
    // lista, que e um fallback razoavel.
    this.editingField = null

    // Tela de configuracao de idade (screens/ageSetup.js), sobreposta a
    // home enquanto ativa. Mesmo tratamento de editingField: nao persiste,
    // se o app fechar no meio reabre na home.
    this.editingAge = false
    this.pendingStartAfterAge = false

    // Perfil (idade) e independente da sessao de treino - ver
    // utils/state.js. profile.age so e null antes do usuario informar a
    // idade pela primeira vez.
    this.profile = loadProfile() || { age: null }

    const existing = loadSession()
    this.session = existing && existing.phase && existing.phase !== 'idle'
      ? existing
      : this.createInitialSession()

    // Pedida cedo (abertura do app) pra ja estar concedida se o usuario
    // fechar o relogio no meio de uma serie ativa (ver onDestroy abaixo) -
    // requestPermission e assincrono, entao pedir so na hora do notify()
    // seria tarde demais.
    try {
      requestPermission({
        permissions: ['device:os.notification'],
        callback: () => {}
      })
    } catch (e) {}

    this.resumeSideEffects()
    this.render()
  },

  onDestroy() {
    this.stopHrListener()
    this.stopTicker()

    // Se o usuario fechar o relogio com um treino em andamento (qualquer
    // fase exceto idle - inclui descanso, que tambem ganha depois o aviso
    // proprio de "descanso concluido" via app-service), avisa que o treino
    // segue em andamento. Chamado direto aqui (sem app-service) pois
    // notify() e sincrono (retorna o id da notificacao, nao uma promise) e
    // a pagina ainda esta viva neste ponto do ciclo de vida.
    if (this.session && this.session.phase !== 'idle') {
      try {
        notify({
          title: 'EasyMonster',
          content: 'Treino em andamento. Toque para voltar ao relogio.',
          vibrate: 1,
          actions: [{ text: 'Voltar', file: 'page/index' }]
        })
      } catch (e) {
        console.log('nao foi possivel notificar treino em andamento', e)
      }
    }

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

  hasAge() {
    return typeof this.profile.age === 'number' && this.profile.age > 0
  },

  setAge(age) {
    this.profile.age = age
    saveProfile(this.profile)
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

  // ---------- render dispatcher ----------

  render() {
    this.clearWidgets()
    if (this.editingAge) {
      this.renderAgeSetup()
      return
    }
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
        if (this.editingField) this.renderFieldEditor()
        else this.renderSetReview()
        break
      case 'resting':
        this.renderResting()
        break
      default:
        this.renderHome()
    }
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
}
