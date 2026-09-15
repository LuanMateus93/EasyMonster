# EasyMonster

Mini Program para Zepp OS (Amazfit/Mi Band) que recomenda, em tempo real, o
tempo de descanso entre séries de treinamento resistido, adaptando a
recomendação com base na frequência cardíaca captada pelo próprio relógio.

Projeto desenvolvido como parte do TCC de Luan Mateus Cenci Alchieri.

## Como funciona

O app conduz o usuário por um fluxo de série de treino:

1. **Captura da FC de referência** — o usuário fica parado alguns segundos
   enquanto o sensor de frequência cardíaca estabiliza uma leitura base.
2. **Execução da série** — cronômetro em tela e leitura contínua de FC
   durante o exercício.
3. **Registro da série** — exercício, carga, repetições e RPE (percepção de
   esforço) são ajustados por steppers.
4. **Cálculo do descanso** — o app calcula um Índice de Exigência da Série
   (IES) combinando FC relativa, carga relativa (baseada em 1RM estimado por
   Epley) e RPE normalizado, e deriva um tempo-base de descanso.
5. **Monitoramento da recuperação** — durante o descanso, a FC continua
   sendo observada; se a recuperação não atingir o limiar esperado no tempo
   previsto, o descanso é estendido em incrementos, até um teto de 300s.

Se o usuário sair do app durante o descanso, um **App Service** em segundo
plano continua acompanhando a FC e dispara uma notificação do sistema
quando o descanso é concluído. Ao reabrir o app, o estado é sempre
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
