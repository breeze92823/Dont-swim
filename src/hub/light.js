// The hub's lighting, worked out once: every static vertex stores how bright it is, so the GPU has
// no lights or shadows to compute. Characters sample the same function where they stand.
import { DOORS, HALL } from '../shared/layout.js'

const lamps = [] // { x, y, z, r, g, b, radius, box }
const lamp = (x, y, z, color, power, radius, box = null) => lamps.push({ x, y, z, r: color[0] * power, g: color[1] * power, b: color[2] * power, radius, box })

const WHITE = [1, 0.97, 0.9]
const COLD = [0.8, 0.88, 1]
const RED = [1, 0.12, 0.1]

for (const d of DOORS) {
  const lo = d.mode === 'lightsOut'
  // A pool of light over the door: bright on the normal wall, barely there on the Lights Out wall.
  lamp(d.x + d.nx * 3, 5.6, d.z + d.nz * 3, lo ? COLD : WHITE, lo ? 0.3 : 1.1, lo ? 9.5 : 11.5)
  // The lamp inside the little room, seen only from inside it.
  lamp(d.x - d.nx * 3, 4.7, d.z - d.nz * 3, lo ? RED : WHITE, lo ? 1.15 : 0.95, 9.5, roomBox(d))
}
lamp(-4, 11, 4, WHITE, 0.72, 20) // over the central circle
lamp(-22, 8, -5, [1, 0.8, 0.5], 0.42, 14) // crates
lamp(-2, 6, 24, [0.4, 0.95, 1], 0.55, 17) // the pool's own glow
lamp(10, 6, -2, [1, 0.85, 0.5], 0.3, 12) // medic
lamp(-17, 6, 11, [0.8, 0.55, 1], 0.34, 12) // equipment
lamp(26, 6, 22, COLD, 0.34, 13) // boards

function roomBox(d) {
  const deep = 7
  const half = 3.4
  return d.nz
    ? { x0: d.x - half, x1: d.x + half, z0: d.z - deep, z1: d.z + 0.02 }
    : { x0: d.x - 0.02, x1: d.x + deep, z0: d.z - half, z1: d.z + half }
}

const outside = (x, z) => x > HALL.maxX + 0.05 || z < HALL.minZ - 0.05
const AMBIENT = [0.1, 0.11, 0.135]

// Light arriving at a point with normal n (all zero = no particular side), added into out[0..2].
export function lightAt(x, y, z, nx, ny, nz, out) {
  const inRoom = outside(x, z)
  const flat = nx === 0 && ny === 0 && nz === 0
  const sky = flat ? 1 : 0.8 + 0.2 * ny
  const amb = inRoom ? 0.35 : 1 - Math.min(0.7, Math.max(0, y - 6) * 0.055) // darker toward the ceiling
  out[0] = AMBIENT[0] * sky * amb
  out[1] = AMBIENT[1] * sky * amb
  out[2] = AMBIENT[2] * sky * amb
  for (const l of lamps) {
    if (inRoom) {
      const b = l.box
      if (!b || x < b.x0 || x > b.x1 || z < b.z0 || z > b.z1) continue
    } else if (l.box) {
      // A little spills out of the doorway onto the floor in front.
      const dx = x - l.x
      const dz = z - l.z
      if (dx * dx + dz * dz > 60) continue
    }
    const dx = l.x - x
    const dy = l.y - y
    const dz = l.z - z
    const d2 = dx * dx + dy * dy + dz * dz
    const r2 = l.radius * l.radius
    if (d2 >= r2) continue
    const fall = (1 - d2 / r2) ** 2
    const d = Math.sqrt(d2) || 1
    const facing = flat ? 0.8 : Math.max(0, (dx * nx + dy * ny + dz * nz) / d) * 0.72 + 0.28
    const k = fall * facing * (l.box && !inRoom ? 0.3 : 1) * 1.25
    out[0] += l.r * k
    out[1] += l.g * k
    out[2] += l.b * k
  }
  return out
}
