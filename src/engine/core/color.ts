/** 把 #rgb / #rrggbb / rgb() 解析为 0..1 的 RGB 分量。解析失败时返回白色。 */
export function parseColor(input: string): [number, number, number] {
  const value = input.trim().toLowerCase()

  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/.exec(value)
  if (hex) {
    const digits = hex[1]
    if (digits.length === 3) {
      return [
        parseInt(digits[0] + digits[0], 16) / 255,
        parseInt(digits[1] + digits[1], 16) / 255,
        parseInt(digits[2] + digits[2], 16) / 255,
      ]
    }
    return [
      parseInt(digits.slice(0, 2), 16) / 255,
      parseInt(digits.slice(2, 4), 16) / 255,
      parseInt(digits.slice(4, 6), 16) / 255,
    ]
  }

  const rgb = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/.exec(value)
  if (rgb) {
    const clamp = (channel: string) => Math.min(1, Math.max(0, Number(channel) / 255))
    return [clamp(rgb[1]), clamp(rgb[2]), clamp(rgb[3])]
  }

  return [1, 1, 1]
}
