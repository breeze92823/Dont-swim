// The three wall leaderboards. "Fastest" has arrows to switch between difficulties.
import { Raycaster } from 'three'
import { HALL } from '../shared/layout.js'
import { FAST_KEYS } from '../shared/rules.js'
import { label, text } from './labels.js'

const GOLD = '#ffcb2e'
const MEDAL = ['#ffc928', '#d5dbe2', '#e08a4a']
const fastTitle = (key) => {
  const [mode, diff] = key.split('-')
  return `FASTEST ${diff.toUpperCase()}${mode === 'lightsOut' ? ' L.O.' : ''}`
}
export const clock = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}.${String(Math.floor(ms / 10) % 100).padStart(2, '0')}`
const compact = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e4 ? `${(n / 1e3).toFixed(1)}K` : String(n))

function draw(ctx, w, h, v) {
  ctx.fillStyle = '#07070b'
  ctx.fillRect(0, 0, w, h)
  const pad = v.arrows ? 58 : 16
  text(ctx, v.title, w / 2, 40, 40, GOLD, { max: w - pad * 2, line: 0.1 })
  if (v.arrows) {
    text(ctx, '<', 30, 40, 52, '#ffffff', { line: 0.1 })
    text(ctx, '>', w - 30, 40, 52, '#ffffff', { line: 0.1 })
  }
  const rows = v.rows ?? []
  const top = 84
  const step = (h - top - 74) / 10
  if (!rows.length) text(ctx, 'Be the first!', w / 2, h / 2, 34, '#8d8d99', { outline: '' })
  rows.forEach(([name, value, mine], i) => {
    const y = top + step * (i + 0.5)
    if (mine) {
      ctx.fillStyle = 'rgba(255,203,46,0.22)'
      ctx.fillRect(8, y - step / 2 + 2, w - 16, step - 4)
    }
    text(ctx, `#${i + 1}`, 16, y, 25, MEDAL[i] ?? '#ffffff', { align: 'left', outline: '' })
    text(ctx, name, 70, y, 25, MEDAL[i] ?? '#ffffff', { align: 'left', outline: '', max: w - 190 })
    text(ctx, value, w - 14, y, 25, GOLD, { align: 'right', outline: '' })
  })
  ctx.strokeStyle = GOLD
  ctx.lineWidth = 4
  ctx.strokeRect(12, h - 60, w - 24, 48)
  text(ctx, 'YOU', 26, h - 36, 25, GOLD, { align: 'left', outline: '' })
  text(ctx, v.mine, w - 26, h - 36, 25, GOLD, { align: 'right', outline: '' })
}

export function buildBoards(scene) {
  const make = (x, w) => {
    const b = label([w, 8.5], 80, draw, { transparent: false })
    b.position.set(x, 5.4, HALL.maxZ - 0.24)
    b.rotation.y = Math.PI
    scene.add(b)
    return b
  }
  const runs = make(25.2, 4.3)
  const coins = make(18.4, 4.3)
  const fast = make(-23.6, 4.6)
  let data = { boards: {}, mine: {} }
  let at = 0
  const ray = new Raycaster()

  function paint() {
    const list = (key, show) => (data.boards[key] ?? []).map(([n, v, mine]) => [n, show(v), mine])
    const mine = (key, show) => (data.mine[key] ? show(data.mine[key]) : '-')
    runs.set({ title: 'MOST RUNS', rows: list('runs', compact), mine: mine('runs', compact) })
    coins.set({ title: 'TOP COINS', rows: list('coins', compact), mine: mine('coins', compact) })
    const key = FAST_KEYS[at]
    fast.set({ title: fastTitle(key), arrows: true, rows: list(key, clock), mine: mine(key, clock) })
  }
  paint()

  return {
    set(next) {
      data = next
      paint()
    },
    flip(step) {
      at = (at + step + FAST_KEYS.length) % FAST_KEYS.length
      paint()
    },
    // A tap on the Fastest board: left half goes back, right half forward. True when it was hit.
    tap(ndc, camera) {
      ray.setFromCamera(ndc, camera)
      const hit = ray.intersectObject(fast)[0]
      if (!hit) return false
      this.flip(hit.uv.x < 0.5 ? -1 : 1)
      return true
    },
    fastAt: { x: -23.6, z: HALL.maxZ },
    repaint: () => [runs, coins, fast].forEach((b) => b.repaint()),
  }
}
