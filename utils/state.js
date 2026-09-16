// Persistencia do estado da sessao ativa em disco (@zos/fs). Paginas do
// Zepp OS nao tem onPause/onResume, so onInit/onDestroy - por isso todo
// evento relevante grava aqui, com timestamp em relogio de parede, para o
// app recalcular onde o usuario estava ao reabrir. Tambem e o ponto de
// encontro entre a pagina (foreground) e o App Service (background).

import { readFileSync, writeFileSync, rmSync } from '@zos/fs'
import { SESSION_FILE, PROFILE_FILE, HISTORY_FILE, HISTORY_SCHEMA_VERSION } from './constants'

// Sem crypto.randomUUID no runtime do Zepp OS - unicidade local (nao
// criptografica) basta para identificar deviceId e registros de historico.
function generateId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

// Perfil (idade) e independente da sessao de treino: sobrevive a
// completeWorkout()/cancelWorkout() (clearSession()), que so apagam o
// progresso do treino atual.
export function loadProfile() {
  try {
    const raw = readFileSync({ path: PROFILE_FILE, options: { encoding: 'utf8' } })
    if (!raw) return null
    return JSON.parse(raw)
  } catch (e) {
    return null
  }
}

export function saveProfile(profile) {
  try {
    writeFileSync({
      path: PROFILE_FILE,
      data: JSON.stringify(profile),
      options: { encoding: 'utf8' }
    })
  } catch (e) {
    console.log('Falha ao salvar perfil', e)
  }
}

export function loadSession() {
  try {
    const raw = readFileSync({ path: SESSION_FILE, options: { encoding: 'utf8' } })
    if (!raw) return null
    return JSON.parse(raw)
  } catch (e) {
    return null
  }
}

export function saveSession(session) {
  try {
    writeFileSync({
      path: SESSION_FILE,
      data: JSON.stringify(session),
      options: { encoding: 'utf8' }
    })
  } catch (e) {
    console.log('Falha ao salvar sessao', e)
  }
}

export function clearSession() {
  try {
    rmSync({ path: SESSION_FILE })
  } catch (e) {
    // arquivo pode nao existir ainda - tudo bem
  }
}

// Identificador estavel do relogio/instalacao, gerado uma vez e guardado no
// perfil. Vai junto de cada registro do historico para, numa eventual
// exportacao para um backend com varios usuarios, saber de quem e cada linha.
export function getDeviceId() {
  const profile = loadProfile() || {}
  if (profile.deviceId) return profile.deviceId
  profile.deviceId = generateId()
  saveProfile(profile)
  return profile.deviceId
}

export function loadHistory() {
  try {
    const raw = readFileSync({ path: HISTORY_FILE, options: { encoding: 'utf8' } })
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch (e) {
    return []
  }
}

// Acrescenta um treino concluido ao historico (fields.sets = series daquele
// treino). Nunca sobrescreve nem remove registros existentes - so cresce,
// um registro por treino finalizado (nunca por treino cancelado).
export function appendWorkoutRecord(fields) {
  const history = loadHistory()
  history.push({
    id: generateId(),
    deviceId: getDeviceId(),
    schemaVersion: HISTORY_SCHEMA_VERSION,
    recordedAt: Date.now(),
    ...fields
  })
  try {
    writeFileSync({
      path: HISTORY_FILE,
      data: JSON.stringify(history),
      options: { encoding: 'utf8' }
    })
  } catch (e) {
    console.log('Falha ao salvar historico', e)
  }
}
