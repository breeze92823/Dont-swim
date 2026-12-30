// Touch controls: a floating joystick under the left thumb, look by dragging anywhere else (two
// fingers pinch to zoom), a jump button, and a short tap that interacts. Every finger is tracked on
// its own, so moving, looking and jumping work together. Shown once a finger is used.
import './touch.css'
import { COARSE_POINTER, TOUCH } from './config.js'
import { inputState, setTouchMove, tap, TAP_MS, TAP_SLOP } from './input.js'

const div = (className) => Object.assign(document.createElement('div'), { className })
const isFinger = (e) => e.pointerType === 'touch' || e.pointerType === 'pen'
const capture = (el, id) => {
  try {
    el.setPointerCapture(id)
  } catch {
    // The finger is already gone.
  }
}

// Calls tap() when a finger comes and goes without moving.
function watchTap(zone) {
  const down = new Map()
  zone.addEventListener('pointerdown', (e) => down.set(e.pointerId, { x: e.clientX, y: e.clientY, at: e.timeStamp }))
  zone.addEventListener('pointerup', (e) => {
    const d = down.get(e.pointerId)
    down.delete(e.pointerId)
    if (d && e.timeStamp - d.at < TAP_MS && Math.hypot(e.clientX - d.x, e.clientY - d.y) < TAP_SLOP * 1.5) tap(e.clientX, e.clientY)
  })
  zone.addEventListener('pointercancel', (e) => down.delete(e.pointerId))
}

function joystick(zone) {
  const base = div('joy-base')
  const knob = div('joy-knob')
  base.append(knob)
  zone.append(base)
  let id = null
  let cx = 0
  let cy = 0
  let radius = 1
  const release = (e) => {
    if (e && e.pointerId !== id) return
    id = null
    base.classList.remove('active')
    base.style.left = base.style.top = knob.style.transform = ''
    setTouchMove(0, 0)
  }
  zone.addEventListener('pointerdown', (e) => {
    if (id !== null || !isFinger(e)) return
    e.preventDefault()
    id = e.pointerId
    capture(zone, id)
    const r = zone.getBoundingClientRect()
    radius = base.offsetWidth / 2
    // Keep the whole stick on screen.
    cx = Math.max(r.left + radius, Math.min(r.right - radius, e.clientX))
    cy = Math.max(r.top + radius, Math.min(r.bottom - radius, e.clientY))
    base.style.left = `${cx - r.left}px`
    base.style.top = `${cy - r.top}px`
    base.classList.add('active')
  })
  zone.addEventListener('pointermove', (e) => {
    if (e.pointerId !== id) return
    let dx = e.clientX - cx
    let dy = e.clientY - cy
    const len = Math.hypot(dx, dy) || 1
    const reach = Math.min(len, radius)
    dx /= len
    dy /= len
    knob.style.transform = `translate(${dx * reach}px, ${dy * reach}px)`
    const live = Math.max(0, (reach / radius - TOUCH.deadZone) / (1 - TOUCH.deadZone))
    setTouchMove(dx * live, -dy * live)
  })
  zone.addEventListener('pointerup', release)
  zone.addEventListener('pointercancel', release)
  document.addEventListener('visibilitychange', () => release())
}

function lookPad(zone) {
  const fingers = new Map()
  let pinch = 0
  const spread = () => {
    const [a, b] = fingers.values()
    return Math.hypot(a.x - b.x, a.y - b.y)
  }
  const lift = (e) => {
    fingers.delete(e.pointerId)
    pinch = fingers.size >= 2 ? spread() : 0
  }
  zone.addEventListener('pointerdown', (e) => {
    if (!isFinger(e)) return
    e.preventDefault()
    capture(zone, e.pointerId)
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (fingers.size >= 2) pinch = spread()
  })
  zone.addEventListener('pointermove', (e) => {
    const f = fingers.get(e.pointerId)
    if (!f) return
    const dx = e.clientX - f.x
    const dy = e.clientY - f.y
    f.x = e.clientX
    f.y = e.clientY
    if (fingers.size === 1) {
      inputState.look.dx += dx * TOUCH.lookScale
      inputState.look.dy += dy * TOUCH.lookScale
    } else {
      const now = spread()
      inputState.zoom -= (now - pinch) / TOUCH.pinchPixelsPerNotch
      pinch = now
    }
  })
  zone.addEventListener('pointerup', lift)
  zone.addEventListener('pointercancel', lift)
}

export function installTouch() {
  const root = div('touch-root')
  const right = div('touch-zone touch-right')
  const left = div('touch-zone touch-left')
  joystick(left)
  lookPad(right)
  watchTap(left)
  watchTap(right)
  const jump = Object.assign(document.createElement('button'), { className: 'touch-jump', type: 'button', ariaLabel: 'Jump' })
  jump.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 4 4.5 12H9v7h6v-7h4.5z"/></svg>'
  jump.addEventListener('pointerdown', (e) => {
    e.preventDefault()
    inputState.jump = true
    jump.classList.add('down')
  })
  for (const type of ['pointerup', 'pointercancel', 'pointerleave']) jump.addEventListener(type, () => jump.classList.remove('down'))
  root.append(right, left, jump)
  document.body.append(root)

  const show = (on) => {
    document.body.classList.toggle('touch-ui', on)
    if (!on) setTouchMove(0, 0)
  }
  show(COARSE_POINTER)
  // Hybrids get whichever they last used.
  window.addEventListener('pointerdown', (e) => show(isFinger(e)), { capture: true })
}
