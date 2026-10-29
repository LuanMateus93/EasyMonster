// Tela de historico: navega por treino (mais recente primeiro) e, dentro de
// cada treino, pelas series dele. Somente leitura - nao edita nem apaga
// registros. Serve hoje pra confirmar visualmente que o historico esta
// sendo salvo; uma exportacao de verdade (fora do relogio) so entra quando
// houver uma ponte Bluetooth (Side Service) pra isso.

import { COLOR, formatDateTime } from '../theme'
import { loadHistory } from '../../utils/state'

// Motivo do encerramento do descanso (finishRest, utils/algorithm.js) numa
// palavra, pra caber na linha do descanso.
const REST_REASON_LABELS = {
  'recuperacao-atingida': 'recuperado',
  'teto-300s': 'teto',
  'descanso-pulado': 'pulado'
}

export default {
  openHistory() {
    // Mais recente primeiro - o que o usuario quer ver de cara.
    this.historyRecords = loadHistory().slice().reverse()
    this.historyIndex = 0
    this.historySetIndex = 0
    this.historyView = 'workouts'
    this.viewingHistory = true
    this.render()
  },

  closeHistory() {
    this.viewingHistory = false
    this.render()
  },

  // index 0 = treino mais recente. "Antigo" anda pro fim do array (mais
  // velho), "Recente" volta pro inicio. Troca de treino sempre reseta a
  // serie selecionada, pra nao abrir a serie 4 de um treino com so 2.
  historyOlderWorkout() {
    if (this.historyIndex >= this.historyRecords.length - 1) return
    this.historyIndex += 1
    this.historySetIndex = 0
    this.render()
  },

  historyNewerWorkout() {
    if (this.historyIndex <= 0) return
    this.historyIndex -= 1
    this.historySetIndex = 0
    this.render()
  },

  openHistorySets() {
    this.historySetIndex = 0
    this.historyView = 'sets'
    this.render()
  },

  closeHistorySets() {
    this.historyView = 'workouts'
    this.render()
  },

  historyPrevSet() {
    if (this.historySetIndex <= 0) return
    this.historySetIndex -= 1
    this.render()
  },

  historyNextSet() {
    const workout = this.historyRecords[this.historyIndex]
    if (!workout || this.historySetIndex >= workout.sets.length - 1) return
    this.historySetIndex += 1
    this.render()
  },

  renderHistory() {
    if (this.historyView === 'sets') {
      this.renderHistorySets()
    } else {
      this.renderHistoryWorkouts()
    }
  },

  renderEmptyHistory(message) {
    const [titleY, labelY, backY] = this.layoutStack([
      { h: 56, gap: 24 },
      { h: 38, gap: 40 },
      { h: 56 }
    ])
    this.addTitle('HISTORICO', titleY)
    this.addLabel(message, labelY, { size: 20, height: 30 })
    this.addButton('Voltar', backY, () => this.closeHistory(), { height: 56, normalColor: COLOR.neutral, pressColor: COLOR.neutralPress })
  },

  renderHistoryWorkouts() {
    const total = this.historyRecords.length
    if (total === 0) {
      this.renderEmptyHistory('Nenhum treino registrado ainda.')
      return
    }

    const workout = this.historyRecords[this.historyIndex]

    const [titleY, posY, infoY, navY, viewY, backY] = this.layoutStack([
      { h: 40, gap: 12 },
      { h: 26, gap: 16 },
      { h: 34, gap: 28 },
      { h: 52, gap: 14 },
      { h: 56, gap: 14 },
      { h: 50 }
    ])

    this.addTitle('HISTORICO', titleY)
    this.addLabel(`Treino ${this.historyIndex + 1}/${total}`, posY, { size: 16, height: 26 })
    this.addLabel(
      `${formatDateTime(workout.startedAt || workout.recordedAt)} - ${workout.sets.length} serie(s)`,
      infoY,
      { size: 20, height: 34 }
    )

    this.addStepButtonsRow(
      navY, '< Antigo', 'Recente >',
      () => this.historyOlderWorkout(), () => this.historyNewerWorkout()
    )

    this.addButton('Ver Series', viewY, () => this.openHistorySets(), { height: 56 })
    this.addButton('Voltar', backY, () => this.closeHistory(), { height: 50, normalColor: COLOR.neutral, pressColor: COLOR.neutralPress })
  },

  renderHistorySets() {
    const workout = this.historyRecords[this.historyIndex]
    const sets = workout.sets
    const record = sets[this.historySetIndex]

    const [dateY, posY, exerciseY, metricsY, hrY, restY, navY, backY] = this.layoutStack([
      { h: 26, gap: 10 },
      { h: 26, gap: 16 },
      { h: 34, gap: 10 },
      { h: 34, gap: 10 },
      { h: 34, gap: 10 },
      { h: 34, gap: 24 },
      { h: 52, gap: 14 },
      { h: 50 }
    ])

    this.addLabel(formatDateTime(workout.startedAt || workout.recordedAt), dateY, { size: 16, height: 26 })
    this.addLabel(`Serie ${this.historySetIndex + 1}/${sets.length}`, posY, { size: 16, height: 26 })
    this.addLabel(`Serie ${record.setNumber} - ${record.exercise}`, exerciseY, { size: 20, height: 34 })
    this.addLabel(`${record.load}kg x${record.reps} - RPE ${record.rpe}`, metricsY, { size: 20, height: 34 })
    this.addLabel(
      `FC ${workout.fcRef}->${record.fcFim} - IES ${record.ies.toFixed(2)} - base ${record.tBase}s`,
      hrY,
      { size: 16, height: 34 }
    )
    // Treinos gravados antes do registro do descanso (schemaVersion < 3) nao
    // tem record.rest - a linha fica vazia.
    if (record.rest) {
      this.addLabel(this.historyRestText(record.rest), restY, { size: 16, height: 34 })
    }

    this.addStepButtonsRow(
      navY, '< Anterior', 'Proxima >',
      () => this.historyPrevSet(), () => this.historyNextSet()
    )

    this.addButton('Voltar', backY, () => this.closeHistorySets(), { height: 50, normalColor: COLOR.neutral, pressColor: COLOR.neutralPress })
  },

  // Ex.: "Descanso 90s (+30s) - recuperado". Sem prorrogacao, sem o "(+..s)".
  historyRestText(rest) {
    const increments = rest.incrementsApplied > 0 ? ` (+${rest.incrementsApplied}s)` : ''
    return `Descanso ${rest.tFinal}s${increments} - ${REST_REASON_LABELS[rest.finishReason]}`
  }
}
