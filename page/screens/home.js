// Tela inicial: logo + botao "Iniciar Treino".

import { widget } from '@zos/ui'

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
    const [logoY, titleY, labelY, buttonY] = this.layoutStack([
      { h: logoH, gap: 16 },
      { h: 56, gap: 20 },
      { h: 38, gap: 48 },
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
    this.addButton('Iniciar Treino', buttonY, () => this.startWorkout())
  },

  startWorkout() {
    this.session = this.createInitialSession()
    this.ensureAge()
    this.session.phase = 'capturing_ref'
    this.lastKnownHr = null
    this.persist()
    this.startHrListener((hr) => this.onRefReading(hr))
    this.render()
  }
}
