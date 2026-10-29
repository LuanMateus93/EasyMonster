// Ciclo de vida da pagina, estado da sessao, sensores/timers e o dispatcher
// de render(). build()/onDestroy() sao os unicos hooks reais de uma Page do
// Zepp OS (sem onPause/onResume) - reabrir o app cai de novo em build(),
// que releem o estado salvo (utils/state.js) para continuar de onde parou.

import { HeartRate } from '@zos/sensor'
import { getDeviceInfo, SCREEN_SHAPE_ROUND } from '@zos/device'
import {
  setPageBrightTime, pauseDropWristScreenOff, pausePalmScreenOff,
  resetPageBrightTime, resetDropWristScreenOff, resetPalmScreenOff
} from '@zos/display'
import { start as startService, stop as stopService } from '@zos/app-service'
import { requestPermission } from '@zos/app'
import { notify } from '@zos/notification'
import { onKey, offKey, KEY_HOME, KEY_BACK, KEY_EVENT_CLICK, KEY_EVENT_LONG_PRESS } from '@zos/interaction'
import { scrollTo } from '@zos/page'

import { loadSession, saveSession, clearSession, loadProfile, saveProfile, appendWorkoutRecord } from '../utils/state'
import { REST_SERVICE_FILE } from '../utils/constants'
import { isHeartRateReadingValid, isTrackedPhase } from '../utils/algorithm'

// A tela apagar (timeout, pulso pra baixo, cobrir com a palma) congela a
// execucao ate acender de novo (em alguns devices pode ate destruir a
// pagina) - o callback de FC (onCurrentChange) para de disparar nesse
// intervalo. Durante o treino o sensor de FC fica ligado (startHrListener),
// entao mantemos a tela acesa pra sensor e app continuarem rodando.
// 30min cobre qualquer serie/descanso real e e renovado a cada startHrListener()
// (inicio da captura, de cada serie e de cada descanso, e ao reabrir o app).
const SCREEN_AWAKE_MS = 30 * 60 * 1000

export default {
  build() {
    // Fallback 480x480 redondo: se getDeviceInfo() falhar (ex.: permissao
    // "data:os.device.info" ausente), o app continua desenhando em vez de
    // ficar com a tela em branco sem log nenhum.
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

    // Campo aberto no editor grande (null = lista normal de steppers).
    // Nao persiste: se o app fechar no meio da edicao, reabre na lista.
    this.editingField = null

    // Tela de idade (screens/ageSetup.js), sobreposta a home. Tambem nao
    // persiste - se o app fechar no meio, reabre na home.
    this.editingAge = false
    this.pendingStartAfterAge = false

    // Tela de historico (screens/history.js), sobreposta a home. So leitura,
    // recarregada do disco a cada abertura (openHistory()) - nao precisa
    // persistir nada daqui.
    this.viewingHistory = false
    this.historyRecords = []
    this.historyIndex = 0
    this.historySetIndex = 0
    this.historyView = 'workouts'

    // Perfil (idade) e independente da sessao de treino - ver utils/state.js.
    this.profile = loadProfile() || { age: null }

    const existing = loadSession()
    this.session = existing && existing.phase && existing.phase !== 'idle'
      ? existing
      : this.createInitialSession()

    // Pedida cedo pra ja estar concedida quando onDestroy() precisar notificar
    // ou iniciar o app-service (requestPermission e assincrono - pedir so
    // na hora seria tarde, a pagina ja estaria destruida antes do callback).
    try {
      requestPermission({
        permissions: ['device:os.notification', 'device:os.bg_service'],
        callback: () => {}
      })
    } catch (e) {}

    // onDestroy() sozinho nao sabe por que a pagina foi destruida. HOME/BACK
    // (clique ou pressionar e segurar - as duas formas de sair pelo botao
    // fisico) e o unico sinal confiavel de que o usuario decidiu sair;
    // qualquer outro motivo de encerramento nao deve notificar.
    this.exitedViaKeyPress = false
    this.keyHandler = (key, keyEvent) => {
      if ((key === KEY_HOME || key === KEY_BACK) &&
          (keyEvent === KEY_EVENT_CLICK || keyEvent === KEY_EVENT_LONG_PRESS)) {
        this.exitedViaKeyPress = true
      }
      return false
    }
    try {
      onKey({ callback: this.keyHandler })
    } catch (e) {}

    this.resumeSideEffects()
    this.render()
  },

  onDestroy() {
    this.stopHrListener()
    this.stopTicker()
    try {
      offKey({ callback: this.keyHandler })
    } catch (e) {}

    // Grava antes de iniciar o app-service: ele le a sessao do disco no
    // onInit() e precisa ver o estado mais recente da pagina. Em idle nao
    // grava: o session.json so existe com treino em andamento (resetToIdle
    // o apaga ao finalizar/cancelar).
    if (this.session && this.session.phase !== 'idle') saveSession(this.session)

    // Serie em andamento ou descanso sem terminar e a pagina fechando (por
    // qualquer motivo): so agora o app-service assume, pra nao rodar em
    // paralelo com a pagina aberta. Na serie ele so registra a FC
    // (lastKnownHr), pra fcFim nao ficar com a leitura de antes de sair.
    if (isTrackedPhase(this.session)) this.startBackgroundService()

    // Avisa que o treino segue em andamento so quando o fechamento foi uma
    // acao explicita do usuario (HOME/BACK) - qualquer outro motivo de
    // encerramento (ex.: tela apagando sozinha, hoje raro durante o treino
    // gracas ao keepScreenAwake) nao deve notificar.
    if (this.exitedViaKeyPress && this.session && this.session.phase !== 'idle') {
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
  },

  // ---------- estado ----------

  createInitialSession() {
    return {
      phase: 'idle',
      age: null,
      fcRef: null,
      setNumber: 0,
      currentSet: null,
      rest: null,
      lastKnownHr: null,
      startedAt: null,
      // Series ja calculadas (setReview.js/computeAndStartRest) no treino em
      // andamento. So vira historico (utils/state.js) se o treino terminar
      // por completeWorkout() - cancelWorkout() descarta junto com o resto.
      completedSets: []
    }
  },

  hasAge() {
    return typeof this.profile.age === 'number' && this.profile.age > 0
  },

  // Rele o perfil do disco antes de salvar: getDeviceId() (utils/state.js)
  // pode ter gravado o deviceId depois do build(), e this.profile nao tem ele.
  setAge(age) {
    this.profile = { ...(loadProfile() || {}), age }
    saveProfile(this.profile)
  },

  persist() {
    saveSession(this.session)
  },

  // Reconstroi sensores/timers coerentes com a fase recuperada do disco.
  resumeSideEffects() {
    const phase = this.session.phase

    // lastKnownHr vive so na instancia da pagina - se a tela apagou e o
    // Zepp OS destruiu/reconstruiu a pagina no meio de uma fase, sem isso
    // a FC ao vivo voltaria a "--" e endSet() gravaria a FC final vazia se
    // nenhuma leitura nova chegasse, em vez da ultima leitura real.
    // Restaurado em qualquer fase: ele segue as leituras validas de todas as
    // telas do treino (onHrReading), e a proxima serie (startSet()) abre com ele.
    this.lastKnownHr = this.session.lastKnownHr || null

    if (phase === 'capturing_ref') {
      // A FC de referencia sempre comeca em "--" e espera uma leitura nova
      // do sensor - mesmo ao reabrir o app no meio da captura.
      this.lastKnownHr = null
      this.session.lastKnownHr = null
    } else if (phase === 'set_active') {
      this.stopBackgroundService()
      this.startTicker(() => this.updateSetActiveTexts())
    } else if (phase === 'resting') {
      this.stopBackgroundService()
      this.startTicker(() => this.tickRest())
    }
    if (phase !== 'idle') this.startHrListener()
  },

  // Inicia o app-service, que assume a FC com a pagina fechada (chamado so
  // pelo onDestroy()).
  startBackgroundService() {
    try {
      requestPermission({
        permissions: ['device:os.bg_service'],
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

  // Libera o app-service (pode ter continuado sozinho em segundo plano) - a
  // pagina volta a assumir o trabalho em primeiro plano.
  stopBackgroundService() {
    try {
      stopService({ file: REST_SERVICE_FILE, complete_func: () => {} })
    } catch (e) {}
  },

  // ---------- sensores e timers ----------

  // Liga o sensor de FC uma vez por treino (ou ao reabrir o app no meio
  // dele) e so desliga ao encerrar o treino ou fechar o app. Desligar e
  // religar a cada tela fazia o sensor medir do zero (onCurrentChange liga a
  // medicao continua, offCurrentChange desliga), e a FC ficava parada (uns
  // 25 s no teste no relogio) no inicio de cada serie e de cada descanso.
  // Chamar de novo so renova a tela acesa.
  startHrListener() {
    this.keepScreenAwake()
    if (this.hrSensor) return
    this.hrSensor = new HeartRate()
    this.hrHandler = () => this.onHrReading(this.hrSensor.getCurrent())
    this.hrSensor.onCurrentChange(this.hrHandler)
  },

  // Cada leitura vai para a tela da fase atual. Na preparacao da serie e no
  // registro dela, so atualiza a ultima FC valida.
  onHrReading(hr) {
    switch (this.session.phase) {
      case 'capturing_ref':
        this.onRefReading(hr)
        break
      case 'set_active':
        this.onSetReading(hr)
        break
      case 'resting':
        this.onRestReading(hr)
        break
      case 'set_ready':
      case 'set_review':
        this.recordLastKnownHr(hr)
    }
  },

  // Guarda a leitura valida como a ultima FC (lastKnownHr), com que a
  // proxima serie abre e que vira FC_fim se nenhuma leitura valida chegar nela.
  // Devolve se a leitura era valida e foi guardada.
  recordLastKnownHr(hr) {
    if (!isHeartRateReadingValid(hr)) return false
    this.lastKnownHr = hr
    this.session.lastKnownHr = hr
    this.persist()
    return true
  },

  keepScreenAwake() {
    try {
      setPageBrightTime({ brightTime: SCREEN_AWAKE_MS })
      pauseDropWristScreenOff({ duration: SCREEN_AWAKE_MS })
      pausePalmScreenOff({ duration: SCREEN_AWAKE_MS })
    } catch (e) {
      console.log('nao foi possivel manter a tela acesa', e)
    }
  },

  // Desfaz o keepScreenAwake ao encerrar o treino: a tela volta a apagar no
  // tempo do sistema, ao abaixar o pulso e ao cobrir com a palma. Sem isso,
  // com o app aberto na tela inicial, ela seguia acesa ate o fim dos 30min.
  releaseScreen() {
    try {
      resetPageBrightTime()
      resetDropWristScreenOff()
      resetPalmScreenOff()
    } catch (e) {
      console.log('nao foi possivel restaurar a tela', e)
    }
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
    // Todas as telas sao a mesma pagina nativa (so trocamos o conteudo) -
    // a posicao de rolagem e global e nao reseta sozinha ao trocar de
    // fase. Sem isso, sair de uma tela rolada (setReview.js) deixava
    // qualquer tela seguinte "presa" na mesma posicao de rolagem.
    try {
      scrollTo(0)
    } catch (e) {}
    if (this.viewingHistory) {
      this.renderHistory()
      return
    }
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

  // Para sensores/timers e devolve a pagina ao estado inicial (idle),
  // limpando a sessao em disco. Usado tanto por completeWorkout() quanto
  // por cancelWorkout() - a diferenca entre "salvar" e "descartar" fica so
  // na etapa anterior a essa, que cada um decide chamar ou nao.
  resetToIdle() {
    this.stopHrListener()
    this.stopTicker()
    this.stopBackgroundService()
    this.releaseScreen()

    clearSession()
    this.session = this.createInitialSession()
    this.render()
  },

  // Treino encerrado normalmente ("Finalizar Treino"). So agora as series
  // acumuladas em session.completedSets (setReview.js/computeAndStartRest)
  // viram um registro no historico - um treino, com todas as suas series
  // dentro. Sem series concluidas (finalizou antes de calcular a primeira),
  // nao ha nada pra registrar.
  completeWorkout() {
    if (this.session.completedSets.length > 0) {
      appendWorkoutRecord({
        startedAt: this.session.startedAt,
        age: this.session.age,
        fcRef: this.session.fcRef,
        sets: this.session.completedSets
      })
    }
    this.resetToIdle()
  },

  // Treino abortado pelo usuario ("Cancelar Treino", disponivel em
  // qualquer fase) - descarta a sessao inteira, series ja calculadas
  // incluidas. Nada e gravado no historico.
  cancelWorkout() {
    this.resetToIdle()
  }
}
