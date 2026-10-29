# EasyMonster

Mini Program para Zepp OS (relógios Amazfit de tela redonda com API 4.0) que
recomenda, em tempo real, o tempo de descanso entre séries de treinamento
resistido, adaptando a recomendação com base na frequência cardíaca captada
pelo próprio relógio.

Projeto desenvolvido como parte do TCC de Luan Mateus Cenci Alchieri.

## Como funciona

O app conduz o usuário por um fluxo de série de treino:

1. **Captura da FC de referência** — o usuário fica parado e confirma a
   leitura de FC exibida, que passa a ser a FC de referência do treino.
2. **Execução da série** — cronômetro em tela e leitura contínua de FC
   durante o exercício.
3. **Registro da série** — exercício, carga, repetições e RPE (percepção de
   esforço) são ajustados por steppers.
4. **Cálculo do descanso** — o app calcula um Índice de Exigência da Série
   (IES) combinando FC relativa, carga relativa (baseada em 1RM estimado por
   Epley) e RPE normalizado, e deriva um tempo-base de descanso.
5. **Monitoramento da recuperação** — durante o descanso, a FC continua
   sendo observada; se a recuperação não atingir o limiar esperado no tempo
   previsto, ou se a leitura da FC estiver inadequada na hora da checagem, o
   descanso é estendido em incrementos, até um teto de 300s.

Com o app aberto, o sensor de FC fica ligado da captura da FC de referência até
o fim do treino. Desligar e religar o sensor a cada tela fazia ele medir do
zero, e a FC ficava parada no início de cada série e de cada descanso.

Se o usuário sair do app durante a série ou o descanso, um **App Service** em
segundo plano continua acompanhando a FC: na série e no descanso, ele guarda
a última leitura válida, usada como FC final (sem leitura válida na série,
vale a última do descanso anterior); no descanso, também avalia a recuperação
e encerra o descanso, com a mesma regra da tela (`utils/algorithm.js`). Ao reabrir
o app, o estado é sempre
reconstruído a partir do relógio de parede (não de um timer em memória),
garantindo continuidade mesmo após o app ser destruído pelo sistema.

## Desenvolvimento

```bash
npm install
npx zeus login     # autentica com a conta Zepp
npx zeus preview    # gera o QR Code, testa no relógio durante o desenvolvimento
npx zeus build      # gera o pacote .zab final em dist/, quando terminar
```

Consulte a [documentação oficial do Zepp OS](https://docs.zepp.com/) para
detalhes sobre simulador, dispositivos suportados e publicação.

## Testes automatizados

Os testes usam [Vitest](https://vitest.dev/) e rodam no Node, sem relógio
nem simulador:

```bash
npm test               # executa todos os testes
npm run test:watch     # reexecuta a cada alteração
npm run test:coverage  # mostra a cobertura dos testes no terminal
```

Os testes cobrem apenas a lógica de cálculo do app, não a interface. As APIs
do Zepp OS (`@zos/*`) não existem fora do relógio, então cada arquivo de
teste simula (`vi.mock`) as funções que realmente executa — por exemplo,
`@zos/fs` como arquivos em memória. Os demais módulos que o código do app
importa são simulados vazios, só para o import funcionar. Nos testes da tela,
as leituras de FC em geral são entregues direto às funções que o sensor
chamaria (`onRestReading`, `onSetReading`); os testes do sensor ligado o
treino inteiro e o do App Service usam um sensor simulado.

- `tests/algorithm.test.mjs` — equações do algoritmo (FCmax, FC relativa,
  1RM, carga relativa, RPE, IES, tempo-base, recuperação), parâmetros do
  IES, validação da leitura de FC e regra de monitoramento do descanso.
- `tests/restTime.test.mjs` — tempo de descanso gerado pelo app após a
  série e seu ajuste pela recuperação da FC (término no tempo-base,
  extensão de 30s, leitura inadequada na checagem e teto de 300s), a FC do
  descanso levada para a próxima série e o sensor de FC ligado o treino
  inteiro.
- `tests/restService.test.mjs` — o mesmo ajuste do descanso feito pelo App
  Service com o app fechado, que também guarda a última FC válida e o
  resultado do descanso na série.
- `tests/history.test.mjs` — valores gravados de cada série, resultado do
  descanso (tempo final, prorrogações, motivo e leituras de FC, inclusive com
  "Pular Descanso") e registro do treino finalizado no histórico.
- `tests/state.test.mjs` — persistência do perfil (idade) e da sessão em
  andamento, leitura de arquivos vazios/corrompidos e falha na gravação.

### Erro "Cannot find module 'zeppos-app-utils'"

O `@zeppos/zeus-cli` usa `module-alias` internamente para resolver seu
módulo privado `zeppos-app-utils` a partir do próprio `package.json` do
`zeus-cli`. A auto-detecção do `module-alias` assume que ele está instalado
dentro de `node_modules/@zeppos/zeus-cli/node_modules`, e não no nível
raiz. A estratégia padrão `hoisted` do npm junta todas as cópias iguais de
`module-alias` numa única pasta no topo, o que quebra essa suposição e
causa esse erro ao rodar qualquer comando `zeus` (`login`/`preview`/`build`).

Se você encontrar esse erro, crie um `.npmrc` na raiz do projeto com:

```
install-strategy=nested
```

e rode `npm install` novamente. Isso mantém cada dependência aninhada
dentro de quem a pediu (como no npm 2/3), evitando o conflito.
