// Lista de exercicios pre-cadastrados (Figura 1: "exercicio (pre-cadastrados)")

export const EXERCISES = [
  { name: 'Supino Reto' },
  { name: 'Agachamento' },
  { name: 'Levantamento Terra' },
  { name: 'Desenvolvimento' },
  { name: 'Remada Curvada' },
  { name: 'Puxada Frontal' },
  { name: 'Rosca Direta' },
  { name: 'Triceps Pulley' },
  { name: 'Leg Press' },
  { name: 'Cadeira Extensora' }
]

export function getExerciseByIndex(index) {
  const safeIndex = ((index % EXERCISES.length) + EXERCISES.length) % EXERCISES.length
  return EXERCISES[safeIndex]
}
