// Text in the world: canvases on planes or billboards, repainted only when their words change.
import { CanvasTexture, LinearFilter, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace, Sprite, SpriteMaterial } from 'three'
import { FONT } from '../config.js'

const plane = new PlaneGeometry(1, 1)

export function text(ctx, str, x, y, size, color = '#fff', { outline = '#15151b', line = 0.2, align = 'center', weight = 800, max } = {}) {
  ctx.font = `${weight} ${size}px ${FONT}`
  if (max) {
    const w = ctx.measureText(str).width
    if (w > max) ctx.font = `${weight} ${Math.floor((size * max) / w)}px ${FONT}`
  }
  ctx.textAlign = align
  ctx.textBaseline = 'middle'
  if (outline) {
    ctx.lineJoin = 'round'
    ctx.lineWidth = size * line
    ctx.strokeStyle = outline
    ctx.strokeText(str, x, y)
  }
  ctx.fillStyle = color
  ctx.fillText(str, x, y)
}

// draw(ctx, w, h, value) paints; set(value) repaints when the value's text differs.
// size = [w, h] in metres; px = canvas pixels per metre.
export function label(size, px, draw, { billboard = false, transparent = true, depthTest = true } = {}) {
  const c = Object.assign(document.createElement('canvas'), { width: Math.round(size[0] * px), height: Math.round(size[1] * px) })
  const ctx = c.getContext('2d')
  const map = new CanvasTexture(c)
  map.colorSpace = SRGBColorSpace
  map.minFilter = LinearFilter
  map.generateMipmaps = false
  let object
  if (billboard) {
    object = new Sprite(new SpriteMaterial({ map, transparent, depthTest, alphaTest: 0.02 }))
    object.scale.set(size[0], size[1], 1)
  } else {
    object = new Mesh(plane, new MeshBasicMaterial({ map, transparent, alphaTest: transparent ? 0.02 : 0 }))
    object.scale.set(size[0], size[1], 1)
  }
  let shown
  object.set = (value) => {
    const key = JSON.stringify(value)
    if (key === shown) return
    shown = key
    ctx.clearRect(0, 0, c.width, c.height)
    draw(ctx, c.width, c.height, value)
    map.needsUpdate = true
  }
  object.repaint = () => {
    const v = shown === undefined ? undefined : JSON.parse(shown)
    shown = undefined
    object.set(v)
  }
  return object
}
