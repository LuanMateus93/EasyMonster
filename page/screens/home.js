// Tela inicial: logo + idade + botao "Iniciar Treino".

import { widget } from '@zos/ui'
import { COLOR } from '../theme'

export default {
  renderHome() {
    // Precisa bater com o tamanho real do PNG (assets/.../EasyMonsterLogo.png)
    // - widget.IMG nao redimensiona pelo w/h informado aqui, so posiciona a
    // imagem no tamanho nativo do arquivo.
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

    // Idade e usada no calculo de FCmax_est (algorithm.js) - tocar aqui abre
    // ageSetup.js pra definir ou revisar o valor.
    this.addButton(
      this.hasAge() ? `Idade: ${this.profile.age} anos` : 'Definir idade',
      ageY,
      () => this.openAgeSetup(),
      { height: 44, normalColor: COLOR.neutral, pressColor: COLOR.neutralPress }
    )

    this.addButton('Iniciar Treino', buttonY, () => this.startWorkout())
  },

  startWorkout() {
    // Sem idade nao ha como estimar FCmax_est - manda pra configuracao de
    // idade primeiro e volta automaticamente (ver ageSetup.js: pendingStartAfterAge).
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
