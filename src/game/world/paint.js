// Textures for the game, painted into canvases at load. Nothing is downloaded.
import { CanvasTexture, LinearMipmapLinearFilter, RepeatWrapping, SRGBColorSpace } from 'three'

export const TILE = 0.55 // m per tile
export const PER = 8 // tiles across one texture

function rng(seed) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
function canvas(w, h = w) {
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h })
  // Painted in ordinary memory: a canvas kept on the graphics chip can come out empty when the chip
  // is short of memory, and the whole hall would be black.
  return [c, c.getContext('2d', { willReadFrequently: true })]
}
function texture(c, repeat = true) {
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  t.minFilter = LinearMipmapLinearFilter
  t.anisotropy = 4
  if (repeat) t.wrapS = t.wrapT = RepeatWrapping
  return t
}
// Soft stains that wrap round the edges, so the pattern repeats without seams.
function blotches(ctx, S, rand, n, color, r0, r1) {
  for (let i = 0; i < n; i++) {
    const x = rand() * S
    const y = rand() * S
    const r = r0 + rand() * (r1 - r0)
    for (const dx of [-S, 0, S]) {
      for (const dy of [-S, 0, S]) {
        if (x + dx + r < 0 || x + dx - r > S || y + dy + r < 0 || y + dy - r > S) continue
        const g = ctx.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r)
        g.addColorStop(0, color)
        g.addColorStop(1, color.replace(/[\d.]+\)$/, '0)'))
        ctx.fillStyle = g
        ctx.fillRect(x + dx - r, y + dy - r, r * 2, r * 2)
      }
    }
  }
}

// Square white tiles, a little uneven, a few of them chipped or cracked.
export function tiles() {
  const S = 1024
  const [c, ctx] = canvas(S)
  const rand = rng(11)
  ctx.fillStyle = '#232b28'
  ctx.fillRect(0, 0, S, S)
  blotches(ctx, S, rand, 60, 'rgba(70,86,76,0.35)', 20, 70)
  const s = S / PER
  for (let j = 0; j < PER; j++) {
    for (let i = 0; i < PER; i++) {
      const v = 212 + rand() * 16
      const w = 2 + rand() * 1.4
      const x = i * s + w
      const y = j * s + w
      const z = s - w * 2
      ctx.fillStyle = `rgb(${v - 12 + rand() * 5},${v},${v - 5 + rand() * 4})`
      ctx.beginPath()
      ctx.roundRect(x, y, z, z, 5)
      ctx.fill()
      // Light along the top edge, shade along the bottom: a slight pillow.
      ctx.fillStyle = 'rgba(255,255,255,0.35)'
      ctx.fillRect(x + 5, y + 2, z - 10, 2.5)
      ctx.fillStyle = 'rgba(40,58,52,0.22)'
      ctx.fillRect(x + 5, y + z - 5, z - 10, 3)
      if (rand() < 0.09) {
        // A crack
        ctx.strokeStyle = 'rgba(38,48,44,0.6)'
        ctx.lineWidth = 1.5
        ctx.beginPath()
        let px = x + rand() * z
        let py = y
        ctx.moveTo(px, py)
        while (py < y + z) {
          px = Math.min(x + z, Math.max(x, px + (rand() - 0.5) * 34))
          py += 12 + rand() * 20
          ctx.lineTo(px, Math.min(py, y + z))
        }
        ctx.stroke()
      } else if (rand() < 0.05) {
        // A chipped corner
        ctx.fillStyle = 'rgba(58,66,60,0.85)'
        ctx.beginPath()
        ctx.moveTo(x, y)
        ctx.lineTo(x + 16 + rand() * 24, y)
        ctx.lineTo(x + 8, y + 12)
        ctx.lineTo(x, y + 14 + rand() * 22)
        ctx.fill()
      }
    }
  }
  blotches(ctx, S, rand, 34, 'rgba(96,112,102,0.12)', 40, 160)
  return texture(c)
}

// Large stains laid over the tiles at another scale, so the pattern never looks repeated.
export function grime() {
  const S = 256
  const [c, ctx] = canvas(S)
  const rand = rng(5)
  ctx.fillStyle = '#f4f6f4'
  ctx.fillRect(0, 0, S, S)
  blotches(ctx, S, rand, 26, 'rgba(120,136,126,0.42)', 18, 80)
  blotches(ctx, S, rand, 16, 'rgba(84,88,72,0.34)', 8, 34)
  blotches(ctx, S, rand, 14, 'rgba(255,255,255,0.7)', 16, 60)
  for (let i = 0; i < 26; i++) {
    // Runs, as water leaves them
    const x = rand() * S
    const y = rand() * S
    const l = 30 + rand() * 90
    const g = ctx.createLinearGradient(0, y, 0, y + l)
    g.addColorStop(0, 'rgba(94,98,78,0.3)')
    g.addColorStop(1, 'rgba(94,98,78,0)')
    ctx.fillStyle = g
    ctx.fillRect(x, y, 1.5 + rand() * 4, l)
  }
  const t = texture(c)
  t.colorSpace = ''
  return t
}

// Old hammered concrete: thousands of short soft strokes, no hard spots.
export function concrete() {
  const S = 512
  const [c, ctx] = canvas(S)
  const rand = rng(23)
  ctx.fillStyle = '#b3babd'
  ctx.fillRect(0, 0, S, S)
  blotches(ctx, S, rand, 46, 'rgba(96,106,112,0.22)', 40, 130)
  blotches(ctx, S, rand, 40, 'rgba(214,220,222,0.22)', 30, 110)
  ctx.lineCap = 'round'
  for (let i = 0; i < 5200; i++) {
    const x = rand() * S
    const y = rand() * S
    const l = 5 + rand() * 22
    const a = -0.42 + (rand() - 0.5) * 0.5
    ctx.strokeStyle = rand() < 0.5 ? `rgba(74,82,88,${0.05 + rand() * 0.13})` : `rgba(232,238,240,${0.05 + rand() * 0.13})`
    ctx.lineWidth = 1 + rand() * 3
    for (const dx of [0, x + l > S ? -S : S]) {
      ctx.beginPath()
      ctx.moveTo(x + dx, y)
      ctx.lineTo(x + dx + Math.cos(a) * l, y + Math.sin(a) * l)
      ctx.stroke()
    }
  }
  blotches(ctx, S, rand, 26, 'rgba(60,68,74,0.3)', 2, 7)
  return texture(c)
}

// Grey paint flaking off rust.
export function rust() {
  const S = 512
  const [c, ctx] = canvas(S)
  const rand = rng(41)
  ctx.fillStyle = '#9d9a97'
  ctx.fillRect(0, 0, S, S)
  const flake = (n, colors, r0, r1) => {
    for (let i = 0; i < n; i++) {
      const x = rand() * S
      const y = rand() * S
      const r = r0 + rand() * (r1 - r0)
      ctx.fillStyle = colors[(rand() * colors.length) | 0]
      for (const dx of [-S, 0, S]) {
        for (const dy of [-S, 0, S]) {
          if (x + dx + r * 1.5 < 0 || x + dx - r * 1.5 > S || y + dy + r * 1.5 < 0 || y + dy - r * 1.5 > S) continue
          ctx.beginPath()
          for (let k = 0; k < 11; k++) {
            const a = (k / 11) * 6.283
            const q = r * (0.65 + 0.35 * Math.sin(k * 2.3 + i) + 0.2 * Math.cos(k * 4.1 + i * 2))
            ctx.lineTo(x + dx + Math.cos(a) * q * 1.3, y + dy + Math.sin(a) * q)
          }
          ctx.fill()
        }
      }
    }
  }
  flake(90, ['#8a5b41', '#7a4c36', '#93674b'], 16, 58)
  flake(170, ['#a06a45', '#6b4130', '#b0774d', '#5b3a2d'], 5, 24)
  flake(120, ['#aaa8a4', '#8f8d8b', '#b8b6b1'], 4, 22)
  flake(420, ['#4c3026', '#b98257', '#7c5140'], 1, 4)
  return texture(c)
}

export function planks() {
  const S = 256
  const [c, ctx] = canvas(S)
  const rand = rng(31)
  for (let i = 0; i < 4; i++) {
    const v = 150 + rand() * 30
    ctx.fillStyle = `rgb(${v},${v * 0.72},${v * 0.48})`
    ctx.fillRect(0, i * 64, S, 64)
    for (let k = 0; k < 26; k++) {
      ctx.fillStyle = `rgba(60,34,16,${0.06 + rand() * 0.14})`
      ctx.fillRect(0, i * 64 + rand() * 62, S, 1 + rand() * 2)
    }
    ctx.fillStyle = 'rgba(22,12,6,0.8)'
    ctx.fillRect(0, i * 64, S, 3)
  }
  return texture(c)
}

// Two rough brush arrows side by side: solid (left half) and dashed (right half), pointing up.
export function arrows(ink = '6,7,7') {
  const [c, ctx] = canvas(512, 256)
  const rand = rng(7)
  ctx.lineCap = 'round'
  const stroke = (x0, y0, x1, y1, w) => {
    for (let i = 0; i < 26; i++) {
      const o = (rand() - 0.5) * w
      const p = (rand() - 0.5) * w * 0.5
      const nx = -(y1 - y0)
      const ny = x1 - x0
      const l = Math.hypot(nx, ny)
      ctx.strokeStyle = `rgba(${ink},${0.55 + rand() * 0.45})`
      ctx.lineWidth = w * (0.14 + rand() * 0.2)
      ctx.beginPath()
      ctx.moveTo(x0 + (nx / l) * o, y0 + (ny / l) * o + p)
      ctx.lineTo(x1 + (nx / l) * o * 0.9, y1 + (ny / l) * o * 0.9 - p)
      ctx.stroke()
    }
  }
  stroke(128, 236, 128, 34, 26)
  stroke(128, 28, 66, 108, 24)
  stroke(128, 28, 190, 108, 24)
  stroke(384, 238, 384, 196, 24)
  stroke(384, 162, 384, 124, 24)
  stroke(384, 92, 384, 40, 24)
  stroke(384, 28, 326, 104, 22)
  stroke(384, 28, 442, 104, 22)
  return texture(c, false)
}

export function noSwimming() {
  const [c, ctx] = canvas(256)
  ctx.beginPath()
  ctx.arc(128, 128, 122, 0, 7)
  ctx.fillStyle = '#e8ece9'
  ctx.fill()
  // A head over waves.
  ctx.fillStyle = '#14181a'
  ctx.beginPath()
  ctx.arc(160, 100, 19, 0, 7)
  ctx.fill()
  ctx.strokeStyle = '#14181a'
  ctx.lineCap = 'round'
  ctx.lineWidth = 17
  ctx.beginPath()
  ctx.moveTo(66, 134)
  ctx.lineTo(108, 104)
  ctx.lineTo(142, 134)
  ctx.stroke()
  ctx.lineWidth = 10
  for (const y of [160, 184]) {
    ctx.beginPath()
    for (let x = 48; x <= 208; x += 4) ctx.lineTo(x, y + Math.sin((x - 48) / 12.7) * 6)
    ctx.stroke()
  }
  ctx.strokeStyle = '#a81c22'
  ctx.lineWidth = 20
  ctx.beginPath()
  ctx.arc(128, 128, 112, 0, 7)
  ctx.moveTo(49, 49)
  ctx.lineTo(207, 207)
  ctx.stroke()
  return texture(c, false)
}

// Four licks of flame side by side: white at the root, orange, then red tips.
export function flames() {
  const [c, ctx] = canvas(512, 256)
  const rand = rng(77)
  for (let f = 0; f < 4; f++) {
    ctx.save()
    ctx.beginPath()
    ctx.rect(f * 128, 0, 128, 256)
    ctx.clip()
    for (const [n, color, w, h, spread] of [[26, '255,52,18', 26, 150, 34], [24, '255,130,30', 21, 118, 25], [20, '255,214,120', 15, 84, 16], [14, '255,250,226', 11, 48, 10]]) {
      for (let i = 0; i < n; i++) {
        const k = rand()
        const y = 236 - k * h
        const r = w * (1 - k * 0.72) * (0.7 + rand() * 0.5)
        const x = f * 128 + 64 + (rand() - 0.5) * spread * (1 - k * 0.4) + Math.sin(k * 5 + f * 1.7) * 13 * k
        const g = ctx.createRadialGradient(x, y, 0, x, y, r)
        g.addColorStop(0, `rgba(${color},0.34)`)
        g.addColorStop(1, `rgba(${color},0)`)
        ctx.fillStyle = g
        ctx.fillRect(x - r, y - r, r * 2, r * 2)
      }
    }
    ctx.restore()
  }
  return texture(c, false)
}

export function softDisc() {
  const [c, ctx] = canvas(128)
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  g.addColorStop(0, 'rgba(255,255,255,1)')
  g.addColorStop(0.55, 'rgba(255,255,255,0.85)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 128)
  return texture(c, false)
}

// Chalk on a black wall panel. draw(ctx, w, h) paints it; the result is one picture.
export function board(w, h, draw) {
  const [c, ctx] = canvas(w, h)
  draw(ctx, w, h)
  const t = texture(c, false)
  t.userData = { redraw: () => (ctx.clearRect(0, 0, w, h), draw(ctx, w, h), (t.needsUpdate = true)) }
  return t
}
