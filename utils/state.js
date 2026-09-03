// Persistencia do estado da sessao ativa em disco (@zos/fs). Paginas do
// Zepp OS nao tem onPause/onResume, so onInit/onDestroy - por isso todo
// evento relevante grava aqui, com timestamp em relogio de parede, para o
// app recalcular onde o usuario estava ao reabrir. Tambem e o ponto de
// encontro entre a pagina (foreground) e o App Service (background).

import { readFileSync, writeFileSync, rmSync } from '@zos/fs'
import { SESSION_FILE, PROFILE_FILE } from './constants'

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
