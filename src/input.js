// Keyboard and mouse. Everything (touch.js too) ends up in `inputState`, so game code never asks
// where it came from. Mouse: hold any button on the world and drag to look, a plain click taps
// (onTap), the wheel zooms. A click also captures the mouse (pointer.js) until Esc.
export const inputState = {
  move: { x: 0, z: 0 }, // x = strafe (+ right), z = forward
  look: { dx: 0, dy: 0 }, // pixels since the camera last read them
  zoom: 0, // wheel notches since the camera last read them (+ = away)
  sprint: false,
  jump: false, // cleared by player.js
}

const NOTCH_PER_DELTA = [1 / 100, 1 / 3, 1] // per WheelEvent.deltaMode
export const TAP_SLOP = 8 // px a press may wander and still be a tap
export const TAP_MS = 350

const held = new Set()
const keyActions = new Map()
const tapListeners = new Set()
const touch = { x: 0, z: 0, sprint: false }

export const onKey = (code, fn) => keyActions.set(code, fn)
export function onTap(fn) {
  tapListeners.add(fn)
  return () => tapListeners.delete(fn)
}
export function tap(x, y) {
  for (const fn of tapListeners) fn(x, y)
}

function recompute() {
  const k = (...codes) => (codes.some((c) => held.has(c)) ? 1 : 0)
  inputState.move.x = Math.max(-1, Math.min(1, k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft') + touch.x))
  inputState.move.z = Math.max(-1, Math.min(1, k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown') + touch.z))
  inputState.sprint = !!k('ShiftLeft', 'ShiftRight') || touch.sprint
}
export function setTouchMove(x, z) {
  touch.x = x
  touch.z = z
  recompute()
}
export function releaseAll() {
  held.clear()
  inputState.jump = false
  recompute()
}

export function install(canvas) {
  window.addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement && e.target.type !== 'range' && e.target.type !== 'checkbox') return
    if (e.ctrlKey || e.metaKey || e.altKey) return
    // Space must not press a focused button as well, nor arrows scroll the page.
    if (e.code === 'Space' || (e.code.startsWith('Arrow') && !(e.target instanceof HTMLInputElement))) e.preventDefault()
    if (e.repeat) return
    held.add(e.code)
    if (e.code === 'Space') inputState.jump = true
    keyActions.get(e.code)?.()
    recompute()
  })
  window.addEventListener('keyup', (e) => {
    if (e.code === 'Space') e.preventDefault()
    held.delete(e.code)
    recompute()
  })

  let drag = null
  canvas.addEventListener('pointerdown', (e) => {
    // A captured mouse (pointer.js) has no cursor to drag or to tap with.
    if (e.pointerType !== 'mouse' || drag || document.pointerLockElement) return
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, at: e.timeStamp, moved: false, button: e.button }
    canvas.setPointerCapture?.(e.pointerId)
  })
  canvas.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return
    if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < TAP_SLOP) return
    if (drag.moved) {
      inputState.look.dx += e.movementX || 0
      inputState.look.dy += e.movementY || 0
    }
    drag.moved = true
    canvas.style.cursor = 'grabbing'
  })
  const end = (e) => {
    if (!drag || e.pointerId !== drag.id) return
    if (e.type === 'pointerup' && !drag.moved && drag.button === 0 && e.timeStamp - drag.at < TAP_MS) tap(e.clientX, e.clientY)
    drag = null
    canvas.style.cursor = ''
  }
  canvas.addEventListener('pointerup', end)
  canvas.addEventListener('pointercancel', end)
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault()
    inputState.zoom += e.deltaY * (NOTCH_PER_DELTA[e.deltaMode] ?? NOTCH_PER_DELTA[0])
  }, { passive: false })
  window.addEventListener('contextmenu', (e) => e.preventDefault())
  window.addEventListener('blur', releaseAll)
  document.addEventListener('visibilitychange', releaseAll)
  // iOS Safari ignores user-scalable=no: stop its pinch and double-tap zoom.
  document.addEventListener('gesturestart', (e) => e.preventDefault())
  document.addEventListener('dblclick', (e) => e.preventDefault())
}
