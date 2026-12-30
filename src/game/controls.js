// What the player wants, whatever they hold. Moving, looking and jumping come from the hub's
// input.js and touch.js; the game adds its own keys and buttons and takes them away again.
import { inputState, onTap, setTouchMove } from '../input.js'
import { COARSE_POINTER } from '../config.js'
import { h } from '../ui/dom.js'
import { FLARE_ICON } from './ui/hud.js'

const SVG = {
  dive: '<svg viewBox="0 0 24 24"><path d="M10.5 3h3v7H17l-5 6-5-6h3.5z"/><path d="M3 19c2 0 2-1.4 4.5-1.4S10 19 12 19s2-1.4 4.5-1.4S19 19 21 19" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/></svg>',
  sprint: '<svg viewBox="0 0 24 24"><path d="M4 5l7 7-7 7zM12 5l7 7-7 7z"/></svg>',
  view: '<svg viewBox="0 0 24 24"><path d="M12 5C6.5 5 3 12 3 12s3.500 7 9 7 9-7 9-7-3.500-7-9-7z"/><circle cx="12" cy="12" r="3.200" fill="#1a5fa5"/></svg>',
}

const PEBBLE = '<svg viewBox="0 0 32 24"><path d="M3 15 8 6l9-3 9 4 3 8-5 6-13 1z" fill="#d6e0dd" stroke="#10131c" stroke-width="2.4" stroke-linejoin="round"/></svg><b></b>'
SVG.throw = PEBBLE
SVG.push = '<svg viewBox="0 0 24 24"><path d="M7 11V5.500a1.500 1.500 0 0 1 3 0V10V3.500a1.500 1.500 0 0 1 3 0V10V4.500a1.500 1.500 0 0 1 3 0V11V7a1.500 1.500 0 0 1 3 0v8c0 4-2.500 6.500-6 6.500S7.600 20 6 17l-2.500-4.500c-1-2 1.500-3 2.500-1.500z"/></svg>'
SVG.flare = `${FLARE_ICON}<b></b>`

export function createControls(canvas, root, on) {
  const off = []
  const listen = (target, type, fn, opts) => {
    target.addEventListener(type, fn, opts)
    off.push(() => target.removeEventListener(type, fn, opts))
  }
  let diveKey = false
  let diveTouch = false
  let sprintTouch = false
  let jumpHeld = false
  // A quick press pushes; held for a moment it is a Power Push.
  let holding = 0
  const pushDown = () => {
    clearTimeout(holding)
    holding = setTimeout(() => {
      holding = 0
      on.push(true)
    }, 380)
  }
  const pushUp = () => {
    if (!holding) return
    clearTimeout(holding)
    holding = 0
    on.push(false)
  }

  listen(window, 'keydown', (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
    if (e.code === 'KeyC') diveKey = true
    else if (e.code === 'KeyV') on.view()
    else if (e.code === 'KeyF') on.use()
    else if (e.code === 'Digit1') on.throw('pebble')
    else if (e.code === 'Digit2') on.throw('flare')
    else if (e.code === 'Digit3') on.item('heal')
    else if (e.code === 'Digit4') on.item('drink')
    else if (e.code === 'Digit5') on.item('gadget')
    else if (e.code === 'KeyE') on.bag()
    else if (e.code === 'KeyG') on.shop()
    else if (e.code === 'KeyQ') pushDown()
    else if (e.code === 'Space') jumpHeld = true
    else if (e.code === 'Backquote') on.stats()
  })
  listen(window, 'keyup', (e) => {
    if (e.code === 'KeyC') diveKey = false
    else if (e.code === 'Space') jumpHeld = false
    else if (e.code === 'KeyQ') pushUp()
  })
  listen(window, 'blur', () => (diveKey = jumpHeld = false))
  // The jump button belongs to touch.js; held down it also feeds the jetpack.
  const jumpButton = document.querySelector('.touch-jump, .btn-jump, #jump')
  if (jumpButton) {
    listen(jumpButton, 'pointerdown', () => (jumpHeld = true))
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) listen(jumpButton, t, () => (jumpHeld = false))
  }

  // Mouse: a click takes the pointer, so looking round needs no button. Esc gives it back.
  let refused = false
  const locked = () => document.pointerLockElement === canvas
  listen(canvas, 'pointerdown', (e) => {
    if (e.pointerType !== 'mouse') return
    if (locked()) return e.button === 0 && on.throw()
    try {
      canvas.requestPointerLock?.()?.catch?.(() => (refused = true)) // dragging still looks round
    } catch {
      refused = true
    }
  })
  // Without a captured mouse, a plain click throws and a drag looks round.
  let mouse = false
  let known = false // refused before this click, not by it
  listen(window, 'pointerdown', (e) => ((mouse = e.pointerType === 'mouse'), (known = refused)), true)
  off.push(onTap(() => known && mouse && on.throw()))
  listen(document, 'mousemove', (e) => {
    if (!locked()) return
    inputState.look.dx += e.movementX
    inputState.look.dy += e.movementY
  })

  const button = (name, label, press) => {
    const b = h(`button.g-btn.${name}`, { ariaLabel: label, html: SVG[name] })
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault()
      press(b)
    })
    root.append(b)
    return b
  }
  const dive = button('dive', 'Dive', (b) => b.classList.toggle('on', (diveTouch = !diveTouch)))
  const sprint = button('sprint', 'Sprint', (b) => b.classList.toggle('on', (sprintTouch = !sprintTouch)))
  button('view', 'Change view', () => on.view())
  const pebble = button('throw', 'Throw a pebble', () => on.throw('pebble'))
  button('flare', 'Throw your flare', () => on.throw('flare'))
  const push = button('push', 'Push', pushDown)
  for (const t of ['pointerup', 'pointercancel', 'pointerleave']) push.addEventListener(t, pushUp)

  return {
    touch: COARSE_POINTER,
    setPush: (can) => push.classList.toggle('can', can),
    setPebbles: (n) => (pebble.lastChild.textContent = n),
    // Fills `input` for move(): directions turned from the camera's into the world's.
    read(input, yaw, body) {
      const { x, z } = inputState.move
      const s = Math.sin(yaw)
      const c = Math.cos(yaw)
      input.x = -s * z + c * x
      input.z = -c * z - s * x
      input.jump = inputState.jump
      inputState.jump = false
      input.hold = jumpHeld
      input.sprint = inputState.sprint || sprintTouch
      if (body.mode !== 'swim' && diveTouch) dive.classList.toggle('on', (diveTouch = false))
      input.dive = diveKey || diveTouch
      dive.classList.toggle('off', body.mode !== 'swim')
    },
    takeLook() {
      const l = inputState.look
      const out = [l.dx, l.dy, Math.sign(inputState.zoom)]
      l.dx = l.dy = inputState.zoom = 0
      return out
    },
    dispose() {
      for (const f of off.splice(0)) f()
      if (locked()) document.exitPointerLock()
      setTouchMove(0, 0)
      sprint.remove()
    },
  }
}
