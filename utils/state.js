// Persistencia do estado da sessao ATIVA (nao e o historico do RF10 -
// aquele foi deixado de fora por enquanto, cf. combinado com o autor).
//
// Serve a um unico proposito: sobreviver ao app ser destruido quando o
// usuario sai da tela (paginas do Zepp OS nao tem onPause/onResume, so
// onInit/onDestroy - ver docs.zepp.com/docs/guides/framework/device/life-cycle).
// Por isso todo evento relevante grava aqui, com timestamp em relogio de
// parede, para o app recalcular onde o usuario estava ao reabrir.
//
// O arquivo tambem e o ponto de encontro entre a pagina (foreground) e o
// App Service (background): eles nao conversam diretamente, so pelo
// @zos/fs (ver docs.zepp.com/docs/guides/framework/device/app-service).

import { readFileSync, writeFileSync, rmSync } from '@zos/fs'
import { SESSION_FILE, PROFILE_FILE } from './constants'

// Perfil (idade) e independente da sessao de treino: sobrevive a
// finishWorkout()/clearSession(), que so apagam o progresso do treino
// atual - o usuario nao deveria precisar reinformar a idade a cada treino.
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
