import { inputState } from './input.js'
import { player } from './player.js'
import { segmentClear } from './collide.js'
import { CAMERA } from './config.js'
import { SPAWN } from './shared/layout.js'

// Third-person camera: owns its yaw/pitch, one smoothing stage on the point it follows, eased zoom,
// and a ray that pulls it in front of walls.
const state = { yaw: SPAWN.yaw + Math.PI, pitch: CAMERA.startPitch }
const followed = { x: SPAWN.x, y: 0, z: SPAWN.z }
let sensitivity = 1
let zoomTarget = CAMERA.distance
let zoom = CAMERA.distance
let nudge = 1 // 0.7 while in a party: a gentle move closer
let nudged = 1
let clearance = 1
let shake = 0
let shakeAllowed = true
let time = 0

export const setCameraSensitivity = (v) => (sensitivity = v)
export const getYaw = () => state.yaw
export const syncYawToPlayer = () => (state.yaw = player.facing + Math.PI)
// Eases the view round to a yaw (joining and leaving a party); any drag takes over again.
let turnTo = null
export const turnCamera = (yaw) => (turnTo = yaw)
export const setZoom = (metres) => (zoomTarget = metres)
export const setZoomNudge = (v) => (nudge = v)
export const setShakeAllowed = (on) => (shakeAllowed = on)
export const addShake = (amount) => shakeAllowed && (shake = Math.min(1, shake + amount))

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v)

export function updateCamera(camera, dt) {
  if (inputState.look.dx || inputState.look.dy) turnTo = null
  if (turnTo !== null) {
    const d = Math.atan2(Math.sin(turnTo - state.yaw), Math.cos(turnTo - state.yaw))
    state.yaw += d * (1 - Math.exp(-5 * dt))
    if (Math.abs(d) < 0.01) turnTo = null
  }
  state.yaw -= inputState.look.dx * CAMERA.lookSensitivity * sensitivity
  state.pitch = clamp(state.pitch + inputState.look.dy * CAMERA.lookSensitivity * sensitivity, CAMERA.minPitch, CAMERA.maxPitch)
  inputState.look.dx = inputState.look.dy = 0
  if (inputState.zoom) zoomTarget = clamp(zoomTarget + inputState.zoom * CAMERA.zoomStep, CAMERA.minDistance, CAMERA.maxDistance)
  inputState.zoom = 0

  const p = player.position
  if (Math.hypot(p.x - followed.x, p.z - followed.z) > 9) {
    followed.x = p.x // a teleport: cut, don't sweep
    followed.y = p.y
    followed.z = p.z
    clearance = 1
  }
  const t = 1 - Math.exp(-CAMERA.followLerp * dt)
  followed.x += (p.x - followed.x) * t
  followed.y += (p.y - followed.y) * t * 0.7
  followed.z += (p.z - followed.z) * t
  zoom += (zoomTarget - zoom) * (1 - Math.exp(-CAMERA.zoomEase * dt))
  nudged += (nudge - nudged) * (1 - Math.exp(-2.5 * dt))

  // Upright phones see a narrow slice: stand further back.
  const distance = zoom * nudged * (camera.aspect < 0.8 ? 1.25 : 1)
  const lx = followed.x
  const ly = followed.y + player.dims.height * 0.95
  const lz = followed.z
  const cp = Math.cos(state.pitch)
  const px = Math.sin(state.yaw) * cp * distance
  const py = Math.sin(state.pitch) * distance
  const pz = Math.cos(state.yaw) * cp * distance
  const hit = segmentClear(lx, ly, lz, lx + px, ly + py, lz + pz)
  const want = hit < 1 ? Math.max(0.12, hit - 0.05) : 1
  clearance = want < clearance ? want : clearance + (want - clearance) * (1 - Math.exp(-CAMERA.clearEase * dt))

  camera.position.set(lx + px * clearance, Math.max(0.25, ly + py * clearance), lz + pz * clearance)
  camera.lookAt(lx, ly, lz)
  if (shake > 0.001) {
    time += dt * 34
    const s = shake * shake * 0.05
    camera.rotation.x += Math.sin(time * 1.3) * s
    camera.rotation.y += Math.sin(time * 1.7 + 2) * s
    shake = Math.max(0, shake - dt * 1.8)
  }
}
