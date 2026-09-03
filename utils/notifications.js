// Notificacao de fim de descanso, disparada pela pagina (screens/resting.js)
// ou pelo App Service (app-service/rest-service.js). Centralizado aqui pra
// nao divergir o texto/formato entre os dois.

import { notify } from '@zos/notification'

export function notifyRestFinished() {
  try {
    notify({
      title: 'EasyMonster',
      content: 'Descanso concluido. Volte ao relogio para iniciar a proxima serie.',
      vibrate: 1,
      actions: [{ text: 'Abrir', file: 'page/index' }]
    })
  } catch (e) {
    console.log('nao foi possivel notificar fim do descanso', e)
  }
}
