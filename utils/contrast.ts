/**
 * Readable text colour on top of a brand colour.
 * Uses WCAG relative luminance: white when it reaches 4.5:1 on the colour,
 * otherwise whichever of black / white contrasts more.
 */
function channel(c: number) {
  const s = c / 255
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
}

export function relativeLuminance(hex: string) {
  const h = hex.replace('#', '')
  const full = h.length === 3 ? h.split('').map(c => c + c).join('') : h
  const n = Number.parseInt(full.slice(0, 6), 16)
  if (Number.isNaN(n)) return 0
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255)
}

export function readableTextOn(hex: string): '#000000' | '#ffffff' {
  const l = relativeLuminance(hex)
  const onWhite = 1.05 / (l + 0.05)
  const onBlack = (l + 0.05) / 0.05
  if (onWhite >= 4.5) return '#ffffff'
  return onBlack >= onWhite ? '#000000' : '#ffffff'
}
