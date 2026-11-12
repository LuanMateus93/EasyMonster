// Testes da geracao do tempo de descanso pelo app: tempo-base calculado a
// partir da serie (setReview.js) e ajuste durante o descanso conforme a
// recuperacao da FC (resting.js). Tambem a FC do descanso levada para a
// proxima serie (setReady.js e setActive.js) e o sensor de FC ligado o
// treino inteiro (core.js).
//
// As leituras de FC sao entregues direto a onRestReading(hr), a mesma funcao
// que o sensor do relogio chama - por isso o sensor nao precisa ser simulado.

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { criarTreino, criarTreinoComSensor, enviarLeitura, sensor, calcularSerie, passarSegundos, tempoDeDescanso } from './helpers'

// APIs do relogio executadas neste teste:
// - salvar a sessao a cada mudanca do descanso (utils/state.js)
// - parar o servico quando o descanso termina (resting.js)
vi.mock('@zos/fs', () => ({ writeFileSync: () => {} }))
// Importada por page/core.js, mas nao executada neste teste - o mock vazio so
// evita que o import falhe.
vi.mock('@zos/notification', () => ({}))
vi.mock('@zos/app-service', () => ({ stop: () => {} }))

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date(2026, 8, 23, 18, 0, 0))
})

// Descarta o timer do descanso criado pelo app, para nao disparar no proximo teste.
afterEach(() => {
  vi.useRealTimers()
})

// As faixas do tempo-base sao testadas em algorithm.test.mjs (Tabela 1); aqui,
// so que o "Calcular" da tela inicia o descanso com o tempo-base da serie.
describe('Tempo-base gerado apos a serie', () => {
  it('"Calcular" inicia o descanso com o tempo-base da serie (serie pesada: 120s)', () => {
    const treino = criarTreino({ age: 30, fcRef: 70 })
    calcularSerie(treino, { fcFim: 150, load: 80, reps: 10, rpe: 8 })

    expect(treino.session.phase).toBe('resting')
    expect(treino.session.rest.tBase).toBe(120)
    expect(treino.session.rest.finished).toBe(false)
  })
})

// Nos testes abaixo: FC de referencia 70 e FC final 150, tempo-base de 120s.
// 50% de recuperacao corresponde a FC 110.
function iniciarDescanso() {
  const treino = criarTreino({ age: 30, fcRef: 70 })
  calcularSerie(treino, { fcFim: 150, load: 80, reps: 10, rpe: 8 })
  expect(treino.session.rest.tBase).toBe(120)
  return treino
}

describe('Ajuste do descanso conforme a recuperacao da FC', () => {
  it('leitura de FC implausivel nao entra no calculo: fica sem percentual ate a proxima valida', () => {
    const treino = iniciarDescanso()
    treino.onRestReading(130)
    treino.onRestReading(0)
    expect(treino.session.rest.lastHr).toBe(130)
    expect(treino.session.rest.lastRecoveryPercent).toBeNull()

    treino.onRestReading(300)
    expect(treino.session.rest.lastRecoveryPercent).toBeNull()

    treino.onRestReading(110)
    expect(treino.session.rest.lastRecoveryPercent).toBeCloseTo(50)
  })

  // Secao 3.6.4: "Se a leitura da FC for inadequada, o sistema nao utiliza
  // Rec_FC(t) e acrescenta 30s" - mesmo que uma leitura anterior ja passasse de 50%.
  it('leitura inadequada na checagem: o descanso e estendido em 30s', () => {
    const treino = iniciarDescanso()
    passarSegundos(30)
    treino.onRestReading(102) // 60%
    passarSegundos(89)
    treino.onRestReading(0) // inadequada, logo antes da checagem dos 120s
    passarSegundos(1)
    expect(treino.session.rest.finished).toBe(false)
    expect(treino.session.rest.incrementsApplied).toBe(30)

    passarSegundos(20)
    treino.onRestReading(100) // 62,5%
    passarSegundos(10)
    expect(treino.session.rest.finished).toBe(true)
    expect(treino.session.rest.finishReason).toBe('recuperacao-atingida')
    expect(tempoDeDescanso(treino)).toBe(150)
  })

  it('sem nenhuma leitura de FC: o descanso e estendido em 30s a cada checagem ate 300s', () => {
    const treino = iniciarDescanso()
    passarSegundos(120)
    expect(treino.session.rest.finished).toBe(false)
    expect(treino.session.rest.incrementsApplied).toBe(30)

    passarSegundos(179)
    expect(treino.session.rest.finished).toBe(false)

    passarSegundos(1)
    expect(treino.session.rest.finished).toBe(true)
    expect(treino.session.rest.finishReason).toBe('teto-300s')
    expect(tempoDeDescanso(treino)).toBe(300)
  })

  it('FC recuperada: o descanso termina exatamente no tempo-base', () => {
    const treino = iniciarDescanso()
    passarSegundos(60)
    treino.onRestReading(105)

    passarSegundos(59)
    expect(treino.session.rest.finished).toBe(false)

    passarSegundos(1)
    expect(treino.session.rest.finished).toBe(true)
    expect(treino.session.rest.finishReason).toBe('recuperacao-atingida')
    expect(tempoDeDescanso(treino)).toBe(120)
  })

  it('recuperacao insuficiente: o descanso e estendido em 30s', () => {
    const treino = iniciarDescanso()
    treino.onRestReading(140) // 12,5%
    passarSegundos(120)

    expect(treino.session.rest.finished).toBe(false)
    expect(treino.session.rest.incrementsApplied).toBe(30)

    treino.onRestReading(108) // 52,5%
    passarSegundos(30)
    expect(treino.session.rest.finished).toBe(true)
    expect(treino.session.rest.finishReason).toBe('recuperacao-atingida')
    expect(tempoDeDescanso(treino)).toBe(150)
  })

  it('FC que nunca se recupera: o descanso termina no teto de 300s', () => {
    const treino = iniciarDescanso()
    treino.onRestReading(145)

    passarSegundos(299)
    expect(treino.session.rest.finished).toBe(false)

    passarSegundos(1)
    expect(treino.session.rest.finished).toBe(true)
    expect(treino.session.rest.finishReason).toBe('teto-300s')
    expect(tempoDeDescanso(treino)).toBe(300)
  })
})

// Secao 4.3.2: em "Finalizar Serie", "a ultima leitura valida recebida e
// registrada como FC_fim". As leituras do descanso tambem contam: a proxima
// serie abre com a mais recente e, se nenhuma leitura valida chegar durante
// a serie, ela vira FC_fim.
describe('FC do descanso levada para a proxima serie', () => {
  function descansoAtePronto() {
    const treino = iniciarDescanso()
    passarSegundos(60)
    treino.onRestReading(105) // 56,25%
    passarSegundos(60)
    expect(treino.session.rest.finished).toBe(true)
    return treino
  }

  it('a proxima serie abre com a ultima FC valida do descanso', () => {
    const treino = descansoAtePronto()
    treino.startNextSet()
    expect(treino.session.phase).toBe('set_active')
    expect(treino.lastKnownHr).toBe(105)
  })

  it('leitura inadequada no descanso nao apaga a ultima FC valida', () => {
    const treino = iniciarDescanso()
    treino.onRestReading(120)
    treino.onRestReading(0)
    expect(treino.session.lastKnownHr).toBe(120)
  })

  it('na tela "Pronto!" a leitura valida ainda atualiza a FC da proxima serie', () => {
    const treino = descansoAtePronto()
    treino.onRestReading(98)
    treino.onRestReading(0) // inadequada
    expect(treino.session.rest.lastHr).toBe(105) // o descanso encerrado nao muda
    treino.startNextSet()
    expect(treino.lastKnownHr).toBe(98)
  })

  it('"Pular Descanso" tambem leva a ultima FC valida do descanso', () => {
    const treino = iniciarDescanso()
    treino.onRestReading(120)
    treino.nextSet()
    treino.startSet()
    expect(treino.lastKnownHr).toBe(120)
  })

  it('sem leitura valida na serie, a FC final e a ultima FC valida do descanso', () => {
    const treino = descansoAtePronto()
    treino.startNextSet()
    treino.onSetReading(0) // inadequada
    treino.endSet()
    expect(treino.session.currentSet.fcFim).toBe(105)
  })

  it('leitura valida na serie substitui a FC do descanso', () => {
    const treino = descansoAtePronto()
    treino.startNextSet()
    treino.onSetReading(160)
    treino.endSet()
    expect(treino.session.currentSet.fcFim).toBe(160)
  })
})

// O sensor fica ligado da captura da FC de referencia ate o fim do treino.
// Desligar e religar a cada tela fazia o sensor medir do zero, e a FC
// ficava parada no inicio de cada serie e de cada descanso.
describe('Sensor de FC ligado o treino inteiro', () => {
  it('liga uma vez e so desliga ao encerrar o treino', () => {
    const treino = criarTreinoComSensor()
    enviarLeitura(72)
    treino.confirmFcRef() // preparacao
    treino.startSet()
    enviarLeitura(150)
    treino.endSet() // registro da serie
    treino.computeAndStartRest()
    enviarLeitura(105)
    passarSegundos(120)
    expect(treino.session.rest.finished).toBe(true)
    treino.startNextSet()
    expect(sensor.ligado).toBe(1)
    expect(sensor.desligado).toBe(0)

    treino.cancelWorkout()
    expect(sensor.desligado).toBe(1)
  })

  it('cada leitura vai para a tela da fase atual', () => {
    const treino = criarTreinoComSensor()
    enviarLeitura(72)
    expect(treino.lastKnownHr).toBe(72) // captura
    treino.confirmFcRef()
    treino.startSet()
    enviarLeitura(150)
    treino.endSet()
    expect(treino.session.currentSet.fcFim).toBe(150) // serie
    treino.computeAndStartRest()
    enviarLeitura(111) // FC de referencia 72: 50% e o meio entre 150 e 72
    expect(treino.session.rest.lastRecoveryPercent).toBeCloseTo(50) // descanso
  })

  it('leituras na preparacao e no registro da serie tambem contam', () => {
    const treino = criarTreinoComSensor()
    enviarLeitura(72)
    treino.confirmFcRef()
    enviarLeitura(95) // preparacao
    enviarLeitura(0) // inadequada: nao conta
    expect(treino.session.fcRef).toBe(72) // a FC de referencia nao muda
    treino.startSet()
    expect(treino.lastKnownHr).toBe(95) // a serie abre com a FC da preparacao

    enviarLeitura(150)
    treino.endSet()
    enviarLeitura(140) // registro da serie
    expect(treino.session.currentSet.fcFim).toBe(150) // a FC final ja gravada nao muda
    expect(treino.session.lastKnownHr).toBe(140)
  })
})

// Sem leitura valida durante a serie, a FC final vem sempre da ultima FC
// valida guardada - nunca fica vazia, nem na primeira serie.
describe('FC final sem leitura valida na serie', () => {
  it('primeira serie: a FC final e a leitura usada como FC de referencia', () => {
    const treino = criarTreinoComSensor()
    enviarLeitura(72)
    treino.confirmFcRef()
    treino.startSet()
    enviarLeitura(0) // inadequada
    treino.endSet()
    expect(treino.session.currentSet.fcFim).toBe(72)
  })

  it('app reaberto no meio da serie: a FC final e a ultima FC salva antes de fechar', () => {
    const antes = criarTreinoComSensor()
    enviarLeitura(72)
    antes.confirmFcRef()
    antes.startSet()
    enviarLeitura(140)

    // A pagina e destruida e recriada: so a sessao salva sobrevive.
    const depois = criarTreino()
    depois.session = JSON.parse(JSON.stringify(antes.session))
    depois.resumeSideEffects()
    depois.endSet()
    expect(depois.session.currentSet.fcFim).toBe(140)
  })
})

// Teste feito no relogio: tempo-base de 60s, app fechado e relogio fora do
// pulso; ao reabrir, o historico mostrou "Descanso 300s (+240s) - teto". A
// pagina reaberta grava o mesmo descanso que o App Service grava sozinho
// (restService.test.mjs), por isso o registro nao indica qual dos dois o encerrou.
describe('Descanso com o app reaberto', () => {
  it('reaberto depois do teto, sem leituras: a pagina grava 300s com +240s, igual ao servico', () => {
    const antes = criarTreino({ age: 25, fcRef: 70 })
    calcularSerie(antes, { fcFim: 90, load: 20, reps: 30, rpe: 3 }) // serie leve
    expect(antes.session.rest.tBase).toBe(60)

    // A pagina e destruida no inicio do descanso: so a sessao salva sobrevive.
    antes.stopTicker()
    const sessaoSalva = JSON.parse(JSON.stringify(antes.session))

    passarSegundos(360) // 6 min com o app fechado e nenhuma leitura

    const depois = criarTreino()
    depois.session = sessaoSalva
    depois.resumeSideEffects()
    passarSegundos(1) // primeira checagem da tela reaberta

    expect(depois.session.rest.finished).toBe(true)
    expect(depois.session.completedSets[0].rest).toEqual({
      tFinal: 300,
      incrementsApplied: 240,
      finishReason: 'teto-300s',
      hrReadings: []
    })
  })
})
