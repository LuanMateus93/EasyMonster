App({
  globalData: {},

  onCreate(options) {
    console.log('EasyMonster iniciado', JSON.stringify(options))
  },

  onDestroy() {
    console.log('EasyMonster encerrado')
  }
})
