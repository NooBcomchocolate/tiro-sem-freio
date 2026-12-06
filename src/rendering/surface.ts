import * as T from 'three'
import type { Finish } from '../world/arenas/contracts'
export function random(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}
export function texture(
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  w = 256,
  h = w,
) {
  const el = document.createElement('canvas')
  el.width = w
  el.height = h
  const c = el.getContext('2d')!
  draw(c, w, h)
  const tex = new T.CanvasTexture(el)
  tex.colorSpace = T.SRGBColorSpace
  return tex
}
export const tones: Record<Finish, string> = {
  concrete: '#b3a58c',
  chalk: '#dfcba6',
  rust: '#995b3c',
  metal: '#454d4b',
  orange: '#e96832',
  asphalt: '#867d6f',
  sand: '#c1af90',
}
export function makeSurface() {
  const rand = random(851)
  const map = texture((ctx, w, h) => {
    ctx.fillStyle = '#e9e7e2'
    ctx.fillRect(0, 0, w, h)
    for (let i = 0; i < 18000; i++) {
      const s = rand()
      ctx.fillStyle = s > 0.87 ? 'rgba(28,23,20,0.17)' : 'rgba(104,90,72,0.055)'
      ctx.fillRect(
        rand() * w,
        rand() * h,
        0.6 + rand() * 1.8,
        0.5 + rand() * 1.8,
      )
    }
    for (let i = 0; i < 110; i++) {
      ctx.fillStyle = 'rgba(96,80,65,0.04)'
      ctx.fillRect(rand() * w, rand() * h, 1 + rand() * 2, 2 + rand() * 39)
    }
  })
  map.wrapS = map.wrapT = T.RepeatWrapping
  return map
}
export function mark(text: string, color = '#292e2d', background?: string) {
  return texture(
    (c, w, h) => {
      if (background) {
        c.fillStyle = background
        c.fillRect(0, 0, w, h)
      }
      c.fillStyle = color
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.font = '900 160px "Arial",sans-serif'
      c.fillText(text, w / 2, h * 0.53, w * 0.96)
    },
    512,
    192,
  )
}
