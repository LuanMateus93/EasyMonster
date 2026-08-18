// Lista de exercicios pre-cadastrados (Figura 1: "exercicio (pre-cadastrados)").
// Mantida simples e fixa na v1; nao depende de historico nem de backend.

export const EXERCISES = [
  { id: 'supino-reto', name: 'Supino Reto' },
  { id: 'agachamento', name: 'Agachamento' },
  { id: 'levantamento-terra', name: 'Levantamento Terra' },
  { id: 'desenvolvimento', name: 'Desenvolvimento' },
  { id: 'remada-curvada', name: 'Remada Curvada' },
  { id: 'puxada-frontal', name: 'Puxada Frontal' },
  { id: 'rosca-direta', name: 'Rosca Direta' },
  { id: 'triceps-pulley', name: 'Triceps Pulley' },
  { id: 'leg-press', name: 'Leg Press' },
  { id: 'cadeira-extensora', name: 'Cadeira Extensora' }
]

export function getExerciseByIndex(index) {
  const safeIndex = ((index % EXERCISES.length) + EXERCISES.length) % EXERCISES.length
  return EXERCISES[safeIndex]
}
