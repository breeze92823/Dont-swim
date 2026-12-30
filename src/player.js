import { inputState } from './input.js'
import { getYaw, syncYawToPlayer } from './camera.js'
import { groundAt, resolve } from './collide.js'
import { PHYSICS, PLAYER_DIMS } from './config.js'
import { SPAWN } from './shared/layout.js'

// The local player: our own small character controller (gravity, coyote time, jump buffer) over
// collide.js. Mutated in place, once per frame.
export const player = {
  position: { x: SPAWN.x, y: 0, z: SPAWN.z }, // feet
  velocity: { x: 0, y: 0, z: 0 },
  grounded: true,
  landed: 0, // speed of a landing this frame, else 0
  jumped: false, // true on the frame a jump starts
  facing: SPAWN.yaw,
  dims: { ...PLAYER_DIMS },
  frozen: false, // windows and transitions stop the player
}

// Live event values (Boxity knobs) multiply these.
const mult = { speed: 1, jump: 1, gravity: 1 }
export function setMovement({ moveSpeed = 1, jumpPower = 1, gravity = 1 }) {
  mult.speed = moveSpeed
  mult.jump = jumpPower
  mult.gravity = gravity
}

let sinceGrounded = 0
let jumpQueued = 0

export function placePlayer(x, z, facing = player.facing, turnCamera = false) {
  player.position.x = x
  player.position.y = 0
  player.position.z = z
  player.velocity.x = player.velocity.y = player.velocity.z = 0
  player.grounded = true
  player.facing = facing
  if (turnCamera) syncYawToPlayer()
}
export const respawn = () => placePlayer(SPAWN.x, SPAWN.z, SPAWN.yaw, true)

const TAU = Math.PI * 2
export function rotateTowards(from, to, maxDelta) {
  const diff = Math.atan2(Math.sin(to - from), Math.cos(to - from))
  if (Math.abs(diff) <= maxDelta) return to
  return (from + Math.sign(diff) * maxDelta) % TAU
}

export function updatePlayer(dt) {
  player.landed = 0
  player.jumped = false
  // Long frames are cut up so nobody tunnels through a wall.
  for (let left = dt; left > 1e-5; left -= 1 / 60) step(Math.min(left, 1 / 60))
}

function step(dt) {
  const v = player.velocity
  const p = player.position
  const yaw = getYaw()
  const sin = Math.sin(yaw)
  const cos = Math.cos(yaw)
  const mx = player.frozen ? 0 : inputState.move.x
  const mz = player.frozen ? 0 : inputState.move.z
  const len = Math.hypot(mx, mz)
  const scale = len > 1 ? 1 / len : 1
  const wishX = (-sin * mz + cos * mx) * scale
  const wishZ = (-cos * mz - sin * mx) * scale
  const speed = (inputState.sprint ? PHYSICS.sprintSpeed : PHYSICS.walkSpeed) * mult.speed

  const rate = (!player.grounded ? PHYSICS.airAccel : len > 0.01 ? PHYSICS.accel : PHYSICS.decel) * dt
  const dx = wishX * speed - v.x
  const dz = wishZ * speed - v.z
  const d = Math.hypot(dx, dz)
  if (d <= rate) {
    v.x += dx
    v.z += dz
  } else {
    v.x += (dx / d) * rate
    v.z += (dz / d) * rate
  }

  if (inputState.jump) {
    if (!player.frozen) jumpQueued = PHYSICS.jumpBuffer
    inputState.jump = false
  }
  sinceGrounded = player.grounded ? 0 : sinceGrounded + dt
  if (jumpQueued > 0 && sinceGrounded <= PHYSICS.coyoteTime) {
    v.y = PHYSICS.jumpSpeed * mult.jump
    jumpQueued = 0
    sinceGrounded = 1
    player.grounded = false
    player.jumped = true
  }
  jumpQueued = Math.max(0, jumpQueued - dt)

  p.x += v.x * dt
  p.z += v.z * dt
  const wantX = p.x
  const wantZ = p.z
  resolve(p, PLAYER_DIMS.radius, PLAYER_DIMS.height)
  // Running into a wall takes the speed out of that direction.
  if (dt > 0 && (p.x !== wantX || p.z !== wantZ)) {
    v.x += (p.x - wantX) / dt
    v.z += (p.z - wantZ) / dt
    const now = Math.hypot(v.x, v.z)
    if (now > speed) {
      v.x *= speed / now
      v.z *= speed / now
    }
  }

  const ground = groundAt(p.x, p.y, p.z, PLAYER_DIMS.radius)
  if (player.grounded && p.y - ground < PHYSICS.snapToGround) {
    p.y = ground
    v.y = 0
  } else {
    player.grounded = false
    v.y += PHYSICS.gravity * mult.gravity * dt
    p.y += v.y * dt
    if (p.y <= ground && v.y <= 0) {
      p.y = ground
      player.landed = -v.y
      v.y = 0
      player.grounded = true
    }
  }

  if (Math.hypot(wishX, wishZ) > 0.05) player.facing = rotateTowards(player.facing, Math.atan2(wishX, wishZ), PHYSICS.turnSpeed * dt)
}
