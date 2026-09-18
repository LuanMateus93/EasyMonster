// Persistencia dos dados sessão de treino em andamento, perfil do usuário, histórico de treinos concluídos

import { readFileSync, writeFileSync, rmSync } from '@zos/fs'
import { SESSION_FILE, PROFILE_FILE, HISTORY_FILE, HISTORY_SCHEMA_VERSION } from './constants'

// Gera IDs para indentificações
function generateId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

// Lê o arquivo PROFILE_FILE
export function loadProfile() {
  try {
    const raw = readFileSync({ path: PROFILE_FILE, options: { encoding: 'utf8' } })
    if (!raw) return null
    return JSON.parse(raw)
  } catch (e) {
    return null
  }
}

//Salva informações no arquivo PROFILE_FILE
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

// Lê o arquivo SESSION_FILE
export function loadSession() {
  try {
    const raw = readFileSync({ path: SESSION_FILE, options: { encoding: 'utf8' } })
    if (!raw) return null
    return JSON.parse(raw)
  } catch (e) {
    return null
  }
}

//Salva informações no arquivo SESSION_FILE
export function saveSession(session) {
  try {
    writeFileSync({
      path: SESSION_FILE,
      data: JSON.stringify(session),
      options: { encoding: 'utf8' }
    })
  } catch (e) {
    console.log('Falha ao salvar sessão', e)
  }
}

//Função pra limpar SESSION_FILE pra poder criar uma nova sessão depois
export function clearSession() {
  try {
    rmSync({ path: SESSION_FILE })
  } catch (e) {
    // arquivo pode nao existir ainda - tudo bem
  }
}

// Retorna o ID em PROFILE_FILE caso tenha senão adiciona o ID nele
export function getDeviceId() {
  const profile = loadProfile() || {}
  if (profile.deviceId) return profile.deviceId
  profile.deviceId = generateId()
  saveProfile(profile)
  return profile.deviceId
}

//Lê o arquivo HISTORY_FILE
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

//Salva o treino no HISTORY_FILE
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
