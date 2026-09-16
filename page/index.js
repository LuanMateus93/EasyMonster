// Ponto de entrada da unica pagina do app. Zepp OS so aceita uma Page({...})
// por arquivo, entao os modulos abaixo (ciclo de vida, helpers de widget e
// uma tela por fase do treino) sao mesclados num so objeto aqui - cada um
// so define os metodos que le/escreve, tudo se comunica via `this`.
import core from './core'
import uiKit from './ui-kit'
import home from './screens/home'
import ageSetup from './screens/ageSetup'
import history from './screens/history'
import capturingRef from './screens/capturingRef'
import setReady from './screens/setReady'
import setActive from './screens/setActive'
import setReview from './screens/setReview'
import fieldEditor from './screens/fieldEditor'
import resting from './screens/resting'

Page(
  Object.assign(
    {},
    core,
    uiKit,
    home,
    ageSetup,
    history,
    capturingRef,
    setReady,
    setActive,
    setReview,
    fieldEditor,
    resting
  )
)
