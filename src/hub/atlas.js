// Every texture in the hub, painted into canvases at load: one atlas for all props, one repeating
// tile for walls and floor, one for the grass. No image downloads.
import { CanvasTexture, LinearMipmapLinearFilter, RepeatWrapping, SRGBColorSpace } from 'three'
import { mulberry32 } from '../textures.js'

const CELLS = ['plain', 'wood', 'rust', 'locker', 'shutter', 'stone', 'gold', 'redwood', 'panel', 'cloth', 'leaf', 'crate', 'redcrate', 'grate', 'poster', 'soft']
const N = 4
const S = 256
const PAD = 5

export function cellUV(g, name) {
  const i = CELLS.indexOf(name)
  if (i < 0) throw new Error(`no atlas cell ${name}`)
  const uv = g.attributes.uv
  const size = 1 / N
  const inset = PAD / (N * S)
  const u0 = (i % N) * size + inset
  const v0 = 1 - (Math.floor(i / N) + 1) * size + inset
  const k = size - inset * 2
  for (let j = 0; j < uv.count; j++) uv.setXY(j, u0 + clamp01(uv.getX(j)) * k, v0 + clamp01(uv.getY(j)) * k)
}
const clamp01 = (v) => Math.min(1, Math.max(0, v))

const canvas = (w, h = w) => Object.assign(document.createElement('canvas'), { width: w, height: h })
const grey = (v, a = 1) => `rgba(${v},${v},${v},${a})`

function speckle(ctx, rand, count, min, max, alpha, size = 2) {
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = grey(Math.floor(min + rand() * (max - min)), alpha)
    const r = 0.5 + rand() * size
    ctx.fillRect(rand() * S, rand() * S, r, r)
  }
}
function planks(ctx, rand, base, count, gap = '#00000088') {
  const h = S / count
  for (let i = 0; i < count; i++) {
    const l = 0.82 + rand() * 0.24
    ctx.fillStyle = `rgb(${base.map((v) => Math.min(255, v * l)).join()})`
    ctx.fillRect(0, i * h, S, h)
    ctx.lineWidth = 1.4
    for (let j = 0; j < 7; j++) {
      ctx.strokeStyle = `rgba(30,12,0,${0.1 + rand() * 0.16})`
      const y = i * h + rand() * h
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.bezierCurveTo(S * 0.3, y + rand() * 8 - 4, S * 0.6, y + rand() * 8 - 4, S, y)
      ctx.stroke()
    }
    ctx.fillStyle = 'rgba(255,255,255,0.12)'
    ctx.fillRect(0, i * h + 1, S, 3)
    ctx.fillStyle = gap
    ctx.fillRect(0, (i + 1) * h - 4, S, 4)
  }
}

const PAINT = {
  plain(ctx, rand) {
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, S, S)
    speckle(ctx, rand, 900, 205, 245, 0.5, 3)
  },
  soft(ctx) {
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, S, S)
  },
  wood: (ctx, rand) => planks(ctx, rand, [186, 122, 66], 1),
  redwood: (ctx, rand) => planks(ctx, rand, [150, 78, 44], 3),
  crate(ctx, rand) {
    planks(ctx, rand, [205, 142, 70], 3)
    frame(ctx, '#8a5423', '#f0be78')
  },
  redcrate(ctx, rand) {
    planks(ctx, rand, [176, 52, 36], 3)
    frame(ctx, '#6e1a12', '#e8735c')
  },
  rust(ctx, rand) {
    ctx.fillStyle = '#a98670'
    ctx.fillRect(0, 0, S, S)
    for (let i = 0; i < 260; i++) {
      const c = ['#7a4a30', '#c9b3a0', '#8f5a3b', '#d8c9ba', '#643823'][Math.floor(rand() * 5)]
      ctx.globalAlpha = 0.25 + rand() * 0.35
      ctx.fillStyle = c
      ctx.beginPath()
      ctx.ellipse(rand() * S, rand() * S, 3 + rand() * 20, 2 + rand() * 12, rand() * 3, 0, 7)
      ctx.fill()
    }
    ctx.globalAlpha = 1
  },
  locker(ctx, rand) {
    ctx.fillStyle = '#2a63b8'
    ctx.fillRect(0, 0, S, S)
    for (let i = 0; i < 2; i++) {
      const x = i * 128
      ctx.fillStyle = '#12305f'
      ctx.fillRect(x, 0, 128, S)
      ctx.fillStyle = '#2f6fcb'
      ctx.fillRect(x + 6, 6, 116, 244)
      ctx.fillStyle = '#4b8be4'
      ctx.fillRect(x + 6, 6, 116, 5)
      ctx.fillRect(x + 6, 6, 5, 244)
      ctx.fillStyle = '#143a76'
      for (const y of [28, 40, 52, 64]) ctx.fillRect(x + 34, y, 60, 5)
      for (const y of [204, 216, 228]) ctx.fillRect(x + 34, y, 60, 5)
      ctx.fillStyle = '#dfe6ee'
      ctx.fillRect(x + 98, 112, 9, 34)
      ctx.fillStyle = '#7f8b99'
      ctx.fillRect(x + 105, 112, 3, 34)
    }
    speckle(ctx, rand, 260, 20, 60, 0.18, 5)
  },
  shutter(ctx, rand) {
    for (let y = 0; y < S; y += 32) {
      const g = ctx.createLinearGradient(0, y, 0, y + 32)
      g.addColorStop(0, '#f2efe6')
      g.addColorStop(0.55, '#c6c2b6')
      g.addColorStop(0.9, '#8d8a80')
      g.addColorStop(1, '#5d5a52')
      ctx.fillStyle = g
      ctx.fillRect(0, y, S, 32)
    }
    speckle(ctx, rand, 300, 90, 130, 0.25, 6)
  },
  stone(ctx, rand) {
    ctx.fillStyle = '#c3c9cc'
    ctx.fillRect(0, 0, S, S)
    speckle(ctx, rand, 3200, 120, 235, 0.55, 3)
  },
  gold(ctx) {
    const g = ctx.createLinearGradient(0, 0, 0, S)
    g.addColorStop(0, '#fff6b0')
    g.addColorStop(0.35, '#ffd93b')
    g.addColorStop(0.75, '#f0b013')
    g.addColorStop(1, '#c98506')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, S, S)
    ctx.fillStyle = 'rgba(255,255,255,0.35)'
    ctx.beginPath()
    ctx.moveTo(40, 0)
    ctx.lineTo(90, 0)
    ctx.lineTo(30, S)
    ctx.lineTo(-20, S)
    ctx.fill()
  },
  panel(ctx, rand) {
    ctx.fillStyle = '#0d0d10'
    ctx.fillRect(0, 0, S, S)
    for (let i = 0; i < 240; i++) {
      ctx.strokeStyle = `rgba(${40 + rand() * 30},${40 + rand() * 26},${44 + rand() * 30},0.35)`
      ctx.beginPath()
      const x = rand() * S
      const y = rand() * S
      ctx.moveTo(x, y)
      ctx.quadraticCurveTo(x + rand() * 40 - 20, y + rand() * 30, x + rand() * 60 - 30, y + rand() * 60 - 30)
      ctx.stroke()
    }
  },
  cloth(ctx) {
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, S, S)
    const g = ctx.createLinearGradient(0, 0, 0, S)
    g.addColorStop(0, 'rgba(255,255,255,0)')
    g.addColorStop(1, 'rgba(40,20,60,0.28)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, S, S)
  },
  leaf(ctx, rand) {
    ctx.fillStyle = '#e9ffe9'
    ctx.fillRect(0, 0, S, S)
    for (let i = 0; i < 900; i++) {
      ctx.strokeStyle = grey(rand() < 0.5 ? 110 : 255, 0.35)
      ctx.lineWidth = 2
      const x = rand() * S
      const y = rand() * S
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x + rand() * 10 - 5, y + 8 + rand() * 12)
      ctx.stroke()
    }
  },
  grate(ctx) {
    ctx.fillStyle = '#5a5f63'
    ctx.fillRect(0, 0, S, S)
    ctx.fillStyle = '#2b2e31'
    for (let y = 12; y < S; y += 26) ctx.fillRect(18, y, S - 36, 13)
  },
  poster(ctx) {
    ctx.fillStyle = '#e9e2cf'
    ctx.fillRect(0, 0, S, S)
    ctx.fillStyle = '#2f2f38'
    ctx.font = '800 92px Grandstander, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('? ? ?', 128, 92)
    ctx.fillText('? ?', 128, 176)
  },
}
function frame(ctx, dark, light) {
  ctx.lineWidth = 26
  ctx.strokeStyle = dark
  ctx.strokeRect(13, 13, S - 26, S - 26)
  ctx.lineWidth = 3
  ctx.strokeStyle = light
  ctx.strokeRect(3, 3, S - 6, S - 6)
}

function finish(c, repeat) {
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  t.minFilter = LinearMipmapLinearFilter
  t.anisotropy = 4
  if (repeat) t.wrapS = t.wrapT = RepeatWrapping
  return t
}

export function propAtlas() {
  const c = canvas(N * S)
  const ctx = c.getContext('2d')
  CELLS.forEach((name, i) => {
    ctx.save()
    ctx.translate((i % N) * S, Math.floor(i / N) * S)
    ctx.beginPath()
    ctx.rect(0, 0, S, S)
    ctx.clip()
    PAINT[name](ctx, mulberry32(100 + i))
    ctx.restore()
  })
  return finish(c)
}

// Worn white wall tiles: TILES x TILES of them per repeat.
export const TILES = 8
export function tileTexture() {
  const size = 512
  const c = canvas(size)
  const ctx = c.getContext('2d')
  const rand = mulberry32(77)
  const t = size / TILES
  for (let y = 0; y < TILES; y++) {
    for (let x = 0; x < TILES; x++) {
      const v = 226 + Math.floor(rand() * 26)
      ctx.fillStyle = `rgb(${v},${v},${v - 5})`
      ctx.fillRect(x * t, y * t, t, t)
    }
  }
  // Grime, wrapped round the edges so it repeats without a seam.
  for (let i = 0; i < 70; i++) {
    const x = rand() * size
    const y = rand() * size
    const r = 20 + rand() * 70
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        const g = ctx.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r)
        g.addColorStop(0, `rgba(120,112,96,${i % 3 ? 0.035 : 0.07})`)
        g.addColorStop(1, 'rgba(120,112,96,0)')
        ctx.fillStyle = g
        ctx.fillRect(0, 0, size, size)
      }
    }
  }
  ctx.fillStyle = 'rgba(38,40,46,0.82)'
  for (let i = 0; i < TILES; i++) {
    ctx.fillRect(i * t - 1.5, 0, 3, size)
    ctx.fillRect(0, i * t - 1.5, size, 3)
  }
  ctx.fillRect(size - 1.5, 0, 3, size)
  ctx.fillRect(0, size - 1.5, size, 3)
  return finish(c, true)
}

export function grassTexture() {
  const size = 256
  const c = canvas(size)
  const ctx = c.getContext('2d')
  const rand = mulberry32(9)
  ctx.fillStyle = '#1c8a3c'
  ctx.fillRect(0, 0, size, size)
  for (let i = 0; i < 9000; i++) {
    const l = rand()
    ctx.fillStyle = l < 0.5 ? `rgba(8,70,28,${0.2 + rand() * 0.35})` : `rgba(70,190,96,${0.14 + rand() * 0.3})`
    ctx.fillRect(rand() * size, rand() * size, 1 + rand() * 2.5, 1 + rand() * 2.5)
  }
  return finish(c, true)
}

// Which part of the floor is grass (red channel) and how dark it is under the props (green).
// draw(ctx) works in metres.
export function floorMask(hall, drawGrass, drawShade) {
  const w = hall.maxX - hall.minX
  const h = hall.maxZ - hall.minZ
  const c = canvas(1024, Math.round((1024 * h) / w))
  const ctx = c.getContext('2d')
  const k = 1024 / w
  ctx.fillStyle = 'rgb(0,255,0)'
  ctx.fillRect(0, 0, c.width, c.height)
  ctx.setTransform(k, 0, 0, k, -hall.minX * k, -hall.minZ * k)
  ctx.fillStyle = 'rgb(255,255,0)'
  drawGrass(ctx)
  // Multiply only darkens green, leaving the grass mask alone.
  ctx.globalCompositeOperation = 'multiply'
  drawShade((x, z, rx, rz, dark = 0.55) => {
    ctx.save()
    ctx.translate(x, z)
    ctx.scale(rx, rz)
    const g = ctx.createRadialGradient(0, 0, 0.35, 0, 0, 1)
    g.addColorStop(0, `rgb(255,${Math.round(255 * (1 - dark))},255)`)
    g.addColorStop(1, 'rgb(255,255,255)')
    ctx.fillStyle = g
    ctx.fillRect(-1, -1, 2, 2)
    ctx.restore()
  })
  const t = new CanvasTexture(c)
  t.flipY = false
  t.anisotropy = 4
  return t
}
