// Parametros do algoritmo de recomendacao (TCC, secao 3.6).
// Cada valor esta ligado ao trecho do documento que o define, para
// facilitar auditoria academica do codigo em relacao ao texto.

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
  { max: Infinity, tBase: 180 }
]

// Secao 3.6.4 - monitoramento da recuperacao e calculo do tempo final.
export const RECOVERY_THRESHOLD_PERCENT = 50
export const REST_INCREMENT_SECONDS = 30
export const REST_MAX_SECONDS = 300

// RNF06 - faixa de leitura de FC considerada fisiologicamente plausivel.
// Fora dessa faixa a leitura e tratada como inconsistente (nao usada
// no calculo, aciona a regra de contingencia de +30s).
export const HR_MIN_PLAUSIBLE = 30
export const HR_MAX_PLAUSIBLE = 230

// Fallback quando o usuario nao autoriza data:user.info (idade).
// Usado apenas para nao travar o calculo de FCmax_est.
export const DEFAULT_AGE = 30

export const REST_SERVICE_FILE = 'app-service/rest-service'
