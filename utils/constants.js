// Parametros do sistema.

export const SESSION_FILE = 'session.json'

// Grupos musculares, na ordem em que aparecem em EXERCISES.
export const EXERCISE_GROUPS = [
  'Peito', 'Triceps', 'Biceps', 'Ombro', 'Trapezio',
  'Costas', 'Antebraco', 'Abdomen', 'Pernas', 'Panturrilha', 'Gluteos'
]

// Lista de exercicios pre-cadastrados, agrupados por musculo (Figura 1: "exercicio (pre-cadastrados)")
export const EXERCISES = [
  // Peito
  { name: 'Supino Reto', group: 'Peito' },
  { name: 'Supino Inclinado', group: 'Peito' },
  { name: 'Supino Declinado', group: 'Peito' },
  { name: 'Supino Maquina', group: 'Peito' },
  { name: 'Crucifixo', group: 'Peito' },
  { name: 'Crossover', group: 'Peito' },
  { name: 'Voador', group: 'Peito' },
  { name: 'Pullover', group: 'Peito' },
  { name: 'Flexao de Braco', group: 'Peito' },

  // Triceps
  { name: 'Triceps Pulley', group: 'Triceps' },
  { name: 'Triceps Testa', group: 'Triceps' },
  { name: 'Triceps Coice', group: 'Triceps' },
  { name: 'Triceps Corda', group: 'Triceps' },
  { name: 'Triceps Frances', group: 'Triceps' },
  { name: 'Triceps no Banco', group: 'Triceps' },
  { name: 'Supino Fechado', group: 'Triceps' },
  { name: 'Flexao Diamante', group: 'Triceps' },
  { name: 'Paralelas', group: 'Triceps' },

  // Biceps
  { name: 'Rosca Direta', group: 'Biceps' },
  { name: 'Rosca Martelo', group: 'Biceps' },
  { name: 'Rosca Scott', group: 'Biceps' },
  { name: 'Rosca Alternada', group: 'Biceps' },
  { name: 'Rosca Concentrada', group: 'Biceps' },
  { name: 'Rosca Inclinada', group: 'Biceps' },
  { name: 'Rosca Spider', group: 'Biceps' },
  { name: 'Rosca Zottman', group: 'Biceps' },
  { name: 'Rosca na Polia', group: 'Biceps' },

  // Ombro
  { name: 'Desenvolvimento', group: 'Ombro' },
  { name: 'Desenvolvimento Arnold', group: 'Ombro' },
  { name: 'Elevacao Lateral', group: 'Ombro' },
  { name: 'Elevacao Frontal', group: 'Ombro' },
  { name: 'Face Pull', group: 'Ombro' },
  { name: 'Crucifixo Invertido', group: 'Ombro' },

  // Trapezio
  { name: 'Encolhimento de Ombros', group: 'Trapezio' },
  { name: 'Remada Alta', group: 'Trapezio' },

  // Costas
  { name: 'Remada Curvada', group: 'Costas' },
  { name: 'Remada Baixa', group: 'Costas' },
  { name: 'Remada Serrote', group: 'Costas' },
  { name: 'Remada Cavalinho', group: 'Costas' },
  { name: 'Puxada Frontal', group: 'Costas' },
  { name: 'Puxada Triangulo', group: 'Costas' },
  { name: 'Barra Fixa', group: 'Costas' },
  { name: 'Barra Fixa Supinada', group: 'Costas' },
  { name: 'Levantamento Terra', group: 'Costas' },

  // Antebraco
  { name: 'Rosca de Punho', group: 'Antebraco' },
  { name: 'Rosca de Punho Invertida', group: 'Antebraco' },
  { name: 'Suspensao na Barra', group: 'Antebraco' },
  { name: 'Rolo de Punho', group: 'Antebraco' },

  // Abdomen
  { name: 'Abdominal', group: 'Abdomen' },
  { name: 'Abdominal Infra', group: 'Abdomen' },
  { name: 'Abdominal na Polia', group: 'Abdomen' },
  { name: 'Abdominal Remador', group: 'Abdomen' },
  { name: 'Abdominal Cruzado', group: 'Abdomen' },
  { name: 'Abdominal Declinado', group: 'Abdomen' },
  { name: 'Roda Abdominal', group: 'Abdomen' },
  { name: 'Elevacao de Pernas', group: 'Abdomen' },
  { name: 'Prancha', group: 'Abdomen' },

  // Pernas
  { name: 'Agachamento', group: 'Pernas' },
  { name: 'Agachamento Frontal', group: 'Pernas' },
  { name: 'Agachamento Bulgaro', group: 'Pernas' },
  { name: 'Agachamento Hack', group: 'Pernas' },
  { name: 'Agachamento Sumo', group: 'Pernas' },
  { name: 'Agachamento Goblet', group: 'Pernas' },
  { name: 'Leg Press', group: 'Pernas' },
  { name: 'Stiff', group: 'Pernas' },
  { name: 'Levantamento Terra Romeno', group: 'Pernas' },
  { name: 'Levantamento Terra Sumo', group: 'Pernas' },
  { name: 'Afundo', group: 'Pernas' },
  { name: 'Cadeira Extensora', group: 'Pernas' },
  { name: 'Cadeira Flexora', group: 'Pernas' },
  { name: 'Cadeira Adutora', group: 'Pernas' },
  { name: 'Cadeira Abdutora', group: 'Pernas' },
  { name: 'Good Morning', group: 'Pernas' },

  // Panturrilha
  { name: 'Elevacao de Panturrilha', group: 'Panturrilha' },
  { name: 'Panturrilha Sentado', group: 'Panturrilha' },
  { name: 'Panturrilha no Leg Press', group: 'Panturrilha' },

  // Gluteos
  { name: 'Elevacao Pelvica', group: 'Gluteos' },
  { name: 'Ponte com Barra', group: 'Gluteos' },
  { name: 'Gluteo na Polia', group: 'Gluteos' },
  { name: 'Passada', group: 'Gluteos' }
]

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