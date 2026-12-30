// The captured mouse, for the hub and every game: a click on the world takes it, so looking round
// needs no button; Esc gives it back. That Esc must not also open Boxity's menu (the next one does):
// see escFreedPointer(). Touch never captures anything.
import { inputState } from './input.js'

const ESC_GRACE = 250 // ms: some browsers pass the releasing Esc on to the page just after

const wantFree = new Set() // () => true while something on screen needs the cursor
let target = null
let lostAt = -Infinity
let taken = false // the mouse has been captured at least once
let refused = false // this page is not allowed to: dragging still looks round

export const pointerLocked = () => !!target && document.pointerLockElement === target
export const pointerRefused = () => refused
export const freePointer = () => pointerLocked() && document.exitPointerLock()
const blocked = () => [...wantFree].some((f) => f())

// Returns a function that takes the condition away again.
export function keepPointerFree(when) {
  wantFree.add(when)
  return () => wantFree.delete(when)
}

// For the Esc handler: true when this press was only about the mouse.
export function escFreedPointer() {
  if (!pointerLocked()) return performance.now() - lostAt < ESC_GRACE
  freePointer()
  return true
}

// Asking again straight after Esc is turned down by the browser; only a page that never got the
// mouse counts as refused.
const failed = () => (refused = !taken)

export function installPointer(canvas) {
  if (target === canvas) return
  target = canvas
  let mouse = false
  canvas.addEventListener('pointerdown', (e) => (mouse = e.pointerType === 'mouse'))
  // On 'click', after the tap: a window that the tap opened keeps the cursor.
  canvas.addEventListener('click', () => {
    if (!mouse || pointerLocked() || blocked()) return
    try {
      canvas.requestPointerLock?.()?.catch?.(failed)
    } catch {
      failed()
    }
  })
  let was = false
  document.addEventListener('pointerlockchange', () => {
    const now = pointerLocked()
    if (was && !now) lostAt = performance.now()
    was = now
    if (!now) return
    taken = true
    refused = false
    if (blocked()) freePointer() // a window opened while the browser was still granting it
  })
  document.addEventListener('mousemove', (e) => {
    if (!pointerLocked()) return
    inputState.look.dx += e.movementX
    inputState.look.dy += e.movementY
  })
}
