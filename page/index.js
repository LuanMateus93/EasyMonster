// Ponto de entrada da unica pagina do app. Zepp OS so aceita uma pagina
// normal via Page({...}) - nao existe suporte nativo a "varias paginas
// dentro de uma pagina" nem a arquivos de pagina que se importam entre si
// como rotas. O jeito de nao ter um arquivo gigante com tudo dentro e
// dividir por assunto e juntar tudo num so objeto aqui, que e o que o
// framework realmente espera receber:
//
//   core     -> ciclo de vida (build/onDestroy), estado da sessao,
//                sensores/timers, rolagem por gesto, dispatcher de render()
//   uiKit    -> helpers de widget reaproveitados por todas as telas
//   screens/ -> uma fase do treino por arquivo (home, ageSetup,
//                capturingRef, setReady, setActive, setReview, fieldEditor,
//                resting)
//
// Cada modulo de tela so define os metodos que le e escreve; tudo se
// comunica atraves de `this` (a instancia da pagina), do mesmo jeito que
// aconteceria se estivesse tudo num arquivo so - so que agora cada arquivo
// mostra so o que uma tela faz.
import core from './core'
import uiKit from './ui-kit'
import home from './screens/home'
import ageSetup from './screens/ageSetup'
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
    capturingRef,
    setReady,
    setActive,
    setReview,
    fieldEditor,
    resting
  )
)
