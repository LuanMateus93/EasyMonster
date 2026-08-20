// Notificacao de fim de descanso, disparada de dois lugares possiveis:
// pela propria pagina (evaluateRest em screens/resting.js, quando o app
// esta em primeiro plano) ou pelo App Service (app-service/rest-service.js,
// quando o app foi fechado). Centralizado aqui pra nao divergir o texto/
// formato entre os dois - foi exatamente uma divergencia (a acao sem o
// campo "file", exigido pela Zepp OS) que fez a notificacao do servico
// falhar silenciosamente antes.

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
