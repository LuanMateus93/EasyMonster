// Cores e formatacao compartilhadas por todas as telas.

export const COLOR = {
  text: 0xffffff,
  dim: 0x9a9a9a,
  primary: 0x2ecc71,
  primaryPress: 0x27ae60,
  neutral: 0x3a3a3a,
  neutralPress: 0x555555,
  danger: 0xe74c3c,
  dangerPress: 0xc0392b
}

export function mmss(totalSeconds) {
  const s = Math.max(0, Math.round(totalSeconds))
  const m = Math.floor(s / 60)
  const r = s % 60
  return `${m}:${r < 10 ? '0' : ''}${r}`
}

export function formatDateTime(timestamp) {
  const d = new Date(timestamp)
  const pad = (n) => (n < 10 ? '0' + n : String(n))
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}
