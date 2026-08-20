// Tela inicial: logo + idade + botao "Iniciar Treino".

import { widget } from '@zos/ui'
import { COLOR } from '../theme'

export default {
  renderHome() {
    // Precisa bater com o tamanho real do PNG (assets/default.*/EasyMonsterLogo.png,
    // ja redimensionado para 113x130). O widget.IMG do Zepp OS nao redimensiona
    // pelo w/h informado aqui - ele so posiciona a imagem no tamanho nativo do
    // arquivo. Passar um w/h diferente do arquivo real cortava a logo (o que
    // apareceu nas fotos): o proximo widget era desenhado por cima da parte
    // da imagem que "sobrava" fora da altura assumida.
    const logoW = 113
    const logoH = 130
    const [logoY, titleY, labelY, ageY, buttonY] = this.layoutStack([
      { h: logoH, gap: 12 },
      { h: 56, gap: 16 },
      { h: 38, gap: 28 },
      { h: 44, gap: 24 },
      { h: 72 }
    ])
    this.addWidget(widget.IMG, {
      x: this.centerX(logoW),
      y: logoY,
      w: logoW,
      h: logoH,
      src: 'EasyMonsterLogo.png'
    })
    this.addTitle('EasyMonster', titleY)
    this.addLabel('Descanso adaptativo no treino', labelY)

    // Idade e usada no calculo de FCmax_est (algorithm.js) e so existe se o
    // usuario ja passou pela tela de configuracao (ageSetup.js) - tocar
    // aqui abre a mesma tela pra revisar/trocar o valor a qualquer momento.
    this.addButton(
      this.hasAge() ? `Idade: ${this.profile.age} anos` : 'Definir idade',
      ageY,
      () => this.openAgeSetup(),
      { height: 44, normalColor: COLOR.neutral, pressColor: COLOR.neutralPress }
    )

    this.addButton('Iniciar Treino', buttonY, () => this.startWorkout())
  },

  startWorkout() {
    // Sem idade nao ha como estimar FCmax_est (equacao 3.1) - manda pra
    // configuracao de idade primeiro e volta pra ca automaticamente assim
    // que o usuario confirmar (ver ageSetup.js: pendingStartAfterAge).
    if (!this.hasAge()) {
      this.openAgeSetup({ pendingStart: true })
      return
    }
    this.session = this.createInitialSession()
    this.session.age = this.profile.age
    this.session.phase = 'capturing_ref'
    this.lastKnownHr = null
    this.persist()
    this.startHrListener((hr) => this.onRefReading(hr))
    this.render()
  }
}
