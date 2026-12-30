// Everything written or drawn on the walls of the rooms, in one picture (one draw call).
import { PlaneGeometry, CylinderGeometry } from 'three'
import { FONT } from '../../config.js'
import { board } from './paint.js'

const S = 1024
// name -> [x, y, w, h] in the picture
const AT = {
  quests: [0, 0, 640, 110],
  grand: [0, 112, 640, 136],
  drum: [0, 250, 640, 136],
  valve: [644, 0, 380, 190],
  mark: [644, 192, 190, 190],
  fan: [836, 192, 188, 190],
  shop: [0, 390, 1024, 420],
  hatch: [0, 812, 300, 210],
}

function paint(ctx) {
  const type = (text, x, y, size, color, o = {}) => {
    ctx.font = `800 ${size}px ${FONT}`
    ctx.textAlign = o.align ?? 'center'
    ctx.textBaseline = 'middle'
    if (o.line) {
      ctx.lineJoin = 'round'
      ctx.lineWidth = o.line
      ctx.strokeStyle = o.edge ?? '#1b1512'
      ctx.strokeText(text, x, y)
    }
    ctx.fillStyle = color
    ctx.fillText(text, x, y)
  }
  let r = 3
  const rand = () => ((r = (r * 16807) % 2147483647) / 2147483647)
  const wear = ([x, y, w, h], n, color) => {
    ctx.save()
    ctx.beginPath()
    ctx.rect(x, y, w, h)
    ctx.clip()
    for (let i = 0; i < n; i++) {
      ctx.strokeStyle = color.replace('A', (0.05 + rand() * 0.18).toFixed(2))
      ctx.lineWidth = 1 + rand() * 3
      ctx.beginPath()
      const px = x + rand() * w
      const py = y + rand() * h
      ctx.moveTo(px, py)
      ctx.lineTo(px + (rand() - 0.5) * 60, py + (rand() - 0.5) * 24)
      ctx.stroke()
    }
    ctx.restore()
  }
  // The quest board: a title, and one drum of each kind.
  type('Daily Quests', 320, 58, 84, '#e9d3a4', { line: 14 })
  for (const [k, a, b, edge] of [['grand', '#8d7420', '#c5a63a', '#3d3210'], ['drum', '#7f8a90', '#aab4b8', '#2a3034']]) {
    const [x, y, w, h] = AT[k]
    const g = ctx.createLinearGradient(0, y, 0, y + h)
    g.addColorStop(0, a)
    g.addColorStop(0.5, b)
    g.addColorStop(1, a)
    ctx.fillStyle = g
    ctx.fillRect(x, y, w, h)
    wear(AT[k], 90, 'rgba(20,20,16,A)')
    if (k === 'grand') {
      type('GRAND PRIZE', 390, y + 42, 38, '#fff0a8', { line: 8, edge })
      type('?  ?  ?', 390, y + 94, 50, '#ffffff', { line: 9, edge })
      // Something hidden under a cloth
      const l = ctx.createRadialGradient(120, y + 68, 4, 120, y + 68, 66)
      l.addColorStop(0, 'rgba(255,246,190,0.95)')
      l.addColorStop(1, 'rgba(255,246,190,0)')
      ctx.fillStyle = l
      ctx.fillRect(40, y, 160, h)
      ctx.fillStyle = '#17150f'
      ctx.beginPath()
      ctx.moveTo(76, y + 104)
      ctx.quadraticCurveTo(84, y + 30, 122, y + 28)
      ctx.quadraticCurveTo(160, y + 34, 166, y + 104)
      ctx.quadraticCurveTo(120, y + 92, 76, y + 104)
      ctx.fill()
    } else type('?   ?   ?', 320, y + 70, 74, '#ffffff', { line: 11, edge })
  }
  // The wall shop: chalk on a blackboard. Its goods are written in when it opens.
  {
    const [x, y, w, h] = AT.shop
    ctx.fillStyle = '#15181a'
    ctx.fillRect(x, y, w, h)
    wear(AT.shop, 260, 'rgba(210,220,220,A)')
    ctx.fillStyle = 'rgba(21,24,26,0.72)'
    ctx.fillRect(x, y, w, h)
    type('SHOP', 512, y + 52, 64, '#eef1ee')
    ctx.strokeStyle = 'rgba(232,238,234,0.85)'
    ctx.lineWidth = 5
    for (const [cx, name] of [[262, 'Lifebuoy'], [762, 'Power Push x5']]) {
      ctx.beginPath()
      ctx.roundRect(cx - 218, y + 100, 436, 284, 26)
      ctx.stroke()
      type(name, cx, y + 146, 42, '#eef1ee')
    }
    // A lifebuoy
    ctx.lineWidth = 30
    ctx.strokeStyle = '#e2562f'
    ctx.beginPath()
    ctx.arc(262, y + 268, 62, 0, 7)
    ctx.stroke()
    ctx.strokeStyle = '#f3f1ea'
    for (let i = 0; i < 4; i++) {
      ctx.beginPath()
      ctx.arc(262, y + 268, 62, i * 1.571 + 0.6, i * 1.571 + 0.95)
      ctx.stroke()
    }
    // A shove: two flat hands and the air they move
    ctx.fillStyle = '#e9c46a'
    for (const dy of [-44, 40]) {
      ctx.beginPath()
      ctx.roundRect(690, y + 246 + dy, 74, 46, 12)
      ctx.fill()
      for (let i = 0; i < 3; i++) {
        ctx.beginPath()
        ctx.roundRect(758, y + 247 + dy + i * 15, 34, 12, 6)
        ctx.fill()
      }
    }
    ctx.strokeStyle = '#dfe9e6'
    ctx.lineWidth = 7
    ctx.lineCap = 'round'
    for (const [dx, l] of [[0, 52], [26, 74], [52, 52]]) {
      ctx.beginPath()
      ctx.arc(806 + dx * 0.9, y + 268, l, -0.7, 0.7)
      ctx.stroke()
    }
  }
  // The Stage Valve's plate
  {
    const [x, y, w, h] = AT.valve
    ctx.fillStyle = '#2c3a3d'
    ctx.fillRect(x, y, w, h)
    wear(AT.valve, 80, 'rgba(170,110,70,A)')
    ctx.strokeStyle = '#c9b172'
    ctx.lineWidth = 8
    ctx.strokeRect(x + 10, y + 10, w - 20, h - 20)
    type('STAGE VALVE', x + w / 2, y + 62, 46, '#f0dca4')
    type('1', x + w / 2, y + 128, 78, '#ffffff', { line: 10 })
  }
  type('?', AT.mark[0] + 95, AT.mark[1] + 100, 170, '#f2dfa0', { line: 18, edge: '#2a2013' })
  // Fan blades behind a grille
  {
    const [x, y, w, h] = AT.fan
    ctx.fillStyle = '#23282b'
    ctx.fillRect(x, y, w, h)
    const cx = x + w / 2
    const cy = y + h / 2
    ctx.fillStyle = '#0c0f10'
    ctx.beginPath()
    ctx.arc(cx, cy, 80, 0, 7)
    ctx.fill()
    ctx.fillStyle = '#4c565b'
    for (let i = 0; i < 5; i++) {
      ctx.beginPath()
      ctx.moveTo(cx, cy)
      ctx.arc(cx, cy, 74, i * 1.257, i * 1.257 + 0.62)
      ctx.fill()
    }
    ctx.strokeStyle = '#7d878c'
    ctx.lineWidth = 4
    for (const q of [20, 40, 60, 80]) {
      ctx.beginPath()
      ctx.arc(cx, cy, q, 0, 7)
      ctx.stroke()
    }
  }
  {
    const [x, y, w, h] = AT.hatch
    ctx.fillStyle = '#6d777c'
    ctx.fillRect(x, y, w, h)
    wear(AT.hatch, 70, 'rgba(120,70,44,A)')
    ctx.strokeStyle = '#3d464a'
    ctx.lineWidth = 9
    ctx.strokeRect(x + 14, y + 14, w - 28, h - 28)
    ctx.fillStyle = '#343c40'
    ctx.fillRect(x + w - 70, y + h / 2 - 8, 40, 16)
  }
}

export const signsTexture = () => board(S, S, paint)
// The plate over the Stage Valve: which stage it leads to.
export function drawValve(texture, number) {
  const ctx = texture.image.getContext('2d')
  const [x, y, w] = AT.valve
  ctx.fillStyle = '#2c3a3d'
  ctx.fillRect(x + 60, y + 88, w - 120, 84)
  ctx.font = `800 78px ${FONT}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  ctx.lineWidth = 10
  ctx.strokeStyle = '#1b1512'
  ctx.strokeText(number, x + w / 2, y + 132)
  ctx.fillStyle = '#ffffff'
  ctx.fillText(number, x + w / 2, y + 132)
  texture.needsUpdate = true
}

// What is on the quest board's three drums.
export function drawDrums(texture, text) {
  const ctx = texture.image.getContext('2d')
  const [x, y, w, h] = AT.drum
  const g = ctx.createLinearGradient(0, y, 0, y + h)
  g.addColorStop(0, '#7f8a90')
  g.addColorStop(0.5, '#aab4b8')
  g.addColorStop(1, '#7f8a90')
  ctx.fillStyle = g
  ctx.fillRect(x, y, w, h)
  ctx.font = `800 62px ${FONT}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  ctx.lineWidth = 11
  ctx.strokeStyle = '#2a3034'
  ctx.strokeText(text, x + w / 2, y + h / 2 + 2)
  ctx.fillStyle = '#ffffff'
  ctx.fillText(text, x + w / 2, y + h / 2 + 2)
  texture.needsUpdate = true
}

// Points a geometry's 0..1 uv at one drawing.
export function draw(g, name) {
  const [x, y, w, h] = AT[name]
  const uv = g.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (x + 1 + uv.getX(i) * (w - 2)) / S, 1 - (y + 1 + (1 - uv.getY(i)) * (h - 2)) / S)
  return g
}
export const plate = (name, w, h) => draw(new PlaneGeometry(w, h), name)
// A drum lying on its side with the drawing round its front.
export function drum(name, length, r) {
  const g = new CylinderGeometry(r, r, length, 20, 1, true, 0, Math.PI)
  const uv = g.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setXY(i, 1 - uv.getY(i), uv.getX(i))
  draw(g, name)
  return g.rotateZ(Math.PI / 2).rotateX(Math.PI / 2)
}
