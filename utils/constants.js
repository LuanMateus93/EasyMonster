// Parametros do sistema.

export const SESSION_FILE = 'session.json'

// Equacao 3.5 - pesos do Indice de Exigencia da Serie (IES).
export const IES_WEIGHTS = {
  fc: 0.5,
  carga: 0.3,
  rpe: 0.2
}

// Quadro 2 - faixas iniciais do IES e tempo-base de descanso.
export const IES_RANGES = [
  { max: 0.45, tBase: 60 },
  { max: 0.65, tBase: 90 },
  { max: 0.8, tBase: 120 },
  { max: 1, tBase: 180 }
]

// Secao 3.6.4 - monitoramento da recuperacao e calculo do tempo final.
export const RECOVERY_THRESHOLD_PERCENT = 50
export const REST_INCREMENT_SECONDS = 30
export const REST_MAX_SECONDS = 300

// RNF06 - faixa de leitura de FC considerada fisiologicamente plausivel. Fora dessa faixa a leitura e tratada como inconsistente (nao usada no calculo, aciona a regra de contingencia de +30s).
export const HR_MIN_PLAUSIBLE = 30
export const HR_MAX_PLAUSIBLE = 250

// Idade e sempre informada manualmente (screens/ageSetup.js). DEFAULT_AGE e so o valor inicial mostrado no stepper na primeira vez.
export const DEFAULT_AGE = 30
export const AGE_MIN = 18
export const AGE_MAX = 100

// Perfil do usuario (idade) - persiste entre treinos, ao contrario de session.json (que e limpo a cada treino finalizado).
export const PROFILE_FILE = 'profile.json'

// Historico de treinos concluidos (append-only, um registro por treino finalizado - nunca por treino cancelado), cada um com sua lista de series. schemaVersion identifica o formato do registro
export const HISTORY_FILE = 'history.json'
export const HISTORY_SCHEMA_VERSION = 2

export const REST_SERVICE_FILE = 'app-service/rest-service'