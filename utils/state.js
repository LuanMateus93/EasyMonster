// Persistencia dos dados sessão de treino em andamento, perfil do usuário, histórico de treinos concluídos

import { readFileSync, writeFileSync, rmSync } from '@zos/fs'
import { SESSION_FILE, PROFILE_FILE, HISTORY_FILE, HISTORY_SCHEMA_VERSION } from './constants'

// Gera IDs para indentificações
function generateId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

// Lê um arquivo JSON; null se ele não existir, estiver vazio ou inválido
function readJson(path) {
  try {
    const raw = readFileSync({ path, options: { encoding: 'utf8' } })
    if (!raw) return null
    return JSON.parse(raw)
  } catch (e) {
    return null
  }
}

// Grava um valor como JSON; `what` identifica o arquivo no log de falha
function writeJson(path, value, what) {
  try {
    writeFileSync({
      path,
      data: JSON.stringify(value),
      options: { encoding: 'utf8' }
    })
  } catch (e) {
    console.log(`Falha ao salvar ${what}`, e)
  }
}

// Lê o arquivo PROFILE_FILE
export function loadProfile() {
  return readJson(PROFILE_FILE)
}

//Salva informações no arquivo PROFILE_FILE
export function saveProfile(profile) {
  writeJson(PROFILE_FILE, profile, 'perfil')
}

// Lê o arquivo SESSION_FILE
export function loadSession() {
  return readJson(SESSION_FILE)
}

//Salva informações no arquivo SESSION_FILE
export function saveSession(session) {
  writeJson(SESSION_FILE, session, 'sessão')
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
function getDeviceId() {
  const profile = loadProfile() || {}
  if (profile.deviceId) return profile.deviceId
  profile.deviceId = generateId()
  saveProfile(profile)
  return profile.deviceId
}

//Lê o arquivo HISTORY_FILE
export function loadHistory() {
  const parsed = readJson(HISTORY_FILE)
  return Array.isArray(parsed) ? parsed : []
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
  writeJson(HISTORY_FILE, history, 'historico')
}
