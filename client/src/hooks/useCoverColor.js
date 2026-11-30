import { useEffect, useState } from "react"

const cache = new Map()

const toHsl = (r, g, b) => {
  r /= 255
  g /= 255
  b /= 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  if (max === min) return [0, 0, l]
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  let h
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0)
  else if (max === g) h = (b - r) / d + 2
  else h = (r - g) / d + 4
  return [h * 60, s, l]
}

/**
 * Picks the most "light-like" colour of a cover: the hue that covers the most
 * vivid pixels, ignoring near-black, near-white and grey. Returns an HSL string
 * for CSS ("38 88% 58%"), or null when the cover is greyscale or unreadable.
 */
const extract = (img) => {
  const size = 32
  const canvas = document.createElement("canvas")
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext("2d", { willReadFrequently: true })
  ctx.drawImage(img, 0, 0, size, size)
  const { data } = ctx.getImageData(0, 0, size, size)

  const buckets = new Array(24).fill(null).map(() => ({ weight: 0, h: 0, s: 0, l: 0 }))
  for (let i = 0; i < data.length; i += 4) {
    const [h, s, l] = toHsl(data[i], data[i + 1], data[i + 2])
    if (s < 0.25 || l < 0.12 || l > 0.88) continue
    const weight = s * (1 - Math.abs(l - 0.5))
    const b = buckets[Math.floor(h / 15) % 24]
    b.weight += weight
    b.h += h * weight
    b.s += s * weight
    b.l += l * weight
  }

  const best = buckets.reduce((a, b) => (b.weight > a.weight ? b : a))
  if (best.weight < 4) return null

  const h = Math.round(best.h / best.weight)
  // Clamp so the colour works as light on both dark and light themes
  const s = Math.round(Math.min(Math.max(best.s / best.weight, 0.5), 0.9) * 100)
  const l = Math.round(Math.min(Math.max(best.l / best.weight, 0.5), 0.62) * 100)
  return `${h} ${s}% ${l}%`
}

/** The cover's light colour (HSL string), cached per image URL. */
export const useCoverColor = (src) => {
  const [color, setColor] = useState(() => (src ? cache.get(src) ?? null : null))

  useEffect(() => {
    if (!src) {
      setColor(null)
      return
    }
    if (cache.has(src)) {
      setColor(cache.get(src))
      return
    }
    let cancelled = false
    const img = new Image()
    img.crossOrigin = "anonymous"
    img.onload = () => {
      let value = null
      try {
        value = extract(img)
      } catch {
        value = null // the image host doesn't allow reading pixels
      }
      cache.set(src, value)
      if (!cancelled) setColor(value)
    }
    img.onerror = () => {
      cache.set(src, null)
      if (!cancelled) setColor(null)
    }
    img.src = src
    return () => {
      cancelled = true
    }
  }, [src])

  return color
}
