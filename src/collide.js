// The hub's collisions: upright boxes and cylinders against one upright player. A hall with a few
// dozen solid things does not need a physics engine (and its 2 MB download).
const boxes = [] // { x0, x1, y0, y1, z0, z1, off }
const poles = [] // { x, z, r, y0, y1, view }

export function addBox(x, z, w, d, y0, y1) {
  const b = { x0: x - w / 2, x1: x + w / 2, y0, y1, z0: z - d / 2, z1: z + d / 2, off: false }
  boxes.push(b)
  return b // set .off to open it (doors)
}
// view: how wide it is for the camera (a tree's branches), 0 = seen past
export function addPole(x, z, r, y0, y1, view = 0) {
  poles.push({ x, z, r, y0, y1, view })
}

const STEP = 0.45 // ledges up to this height are walked onto

// Pushes the circle (p.x, p.z) of radius r out of everything it overlaps between the feet and the head.
export function resolve(p, r, height) {
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i]
      if (b.off || p.y + STEP >= b.y1 || p.y + height <= b.y0) continue
      const cx = p.x < b.x0 ? b.x0 : p.x > b.x1 ? b.x1 : p.x
      const cz = p.z < b.z0 ? b.z0 : p.z > b.z1 ? b.z1 : p.z
      const dx = p.x - cx
      const dz = p.z - cz
      const d2 = dx * dx + dz * dz
      if (d2 >= r * r) continue
      if (d2 > 1e-8) {
        const d = Math.sqrt(d2)
        p.x = cx + (dx / d) * r
        p.z = cz + (dz / d) * r
      } else {
        // Centre inside: leave by the nearest side.
        const l = p.x - b.x0
        const rr = b.x1 - p.x
        const t = p.z - b.z0
        const bb = b.z1 - p.z
        const m = Math.min(l, rr, t, bb)
        if (m === l) p.x = b.x0 - r
        else if (m === rr) p.x = b.x1 + r
        else if (m === t) p.z = b.z0 - r
        else p.z = b.z1 + r
      }
    }
    for (let i = 0; i < poles.length; i++) {
      const c = poles[i]
      if (p.y + STEP >= c.y1 || p.y + height <= c.y0) continue
      const dx = p.x - c.x
      const dz = p.z - c.z
      const min = r + c.r
      const d2 = dx * dx + dz * dz
      if (d2 >= min * min) continue
      const d = Math.sqrt(d2) || 1e-4
      p.x = c.x + (dx / d) * min
      p.z = c.z + (dz / d) * min
    }
  }
}

// Height of the ground under the player's feet (0 = the floor).
export function groundAt(x, y, z, r) {
  let g = 0
  const k = r * 0.7
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i]
    if (b.off || b.y1 > y + STEP || b.y1 <= g) continue
    if (x > b.x0 - k && x < b.x1 + k && z > b.z0 - k && z < b.z1 + k) g = b.y1
  }
  for (let i = 0; i < poles.length; i++) {
    const c = poles[i]
    if (c.y1 > y + STEP || c.y1 <= g) continue
    if ((x - c.x) ** 2 + (z - c.z) ** 2 < (c.r + k) ** 2) g = c.y1
  }
  return g
}

// First box between two points, as a 0..1 fraction of the segment (1 = clear). For the camera.
export function segmentClear(ax, ay, az, bx, by, bz) {
  const dx = bx - ax
  const dy = by - ay
  const dz = bz - az
  let best = 1
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i]
    if (b.noCamera) continue
    let t0 = 0
    let t1 = best
    // Slab test on each axis.
    if (Math.abs(dx) < 1e-6) {
      if (ax < b.x0 || ax > b.x1) continue
    } else {
      const u = (b.x0 - ax) / dx
      const v = (b.x1 - ax) / dx
      t0 = Math.max(t0, Math.min(u, v))
      t1 = Math.min(t1, Math.max(u, v))
      if (t0 > t1) continue
    }
    if (Math.abs(dy) < 1e-6) {
      if (ay < b.y0 || ay > b.y1) continue
    } else {
      const u = (b.y0 - ay) / dy
      const v = (b.y1 - ay) / dy
      t0 = Math.max(t0, Math.min(u, v))
      t1 = Math.min(t1, Math.max(u, v))
      if (t0 > t1) continue
    }
    if (Math.abs(dz) < 1e-6) {
      if (az < b.z0 || az > b.z1) continue
    } else {
      const u = (b.z0 - az) / dz
      const v = (b.z1 - az) / dz
      t0 = Math.max(t0, Math.min(u, v))
      t1 = Math.min(t1, Math.max(u, v))
      if (t0 > t1) continue
    }
    if (t0 > 0 && t0 < best) best = t0
  }
  for (let i = 0; i < poles.length; i++) {
    const c = poles[i]
    if (!c.view) continue
    // Where the segment, seen from above, enters the circle.
    const fx = ax - c.x
    const fz = az - c.z
    const a = dx * dx + dz * dz
    const b = fx * dx + fz * dz
    const q = fx * fx + fz * fz - c.view * c.view
    const disc = b * b - a * q
    if (q <= 0 || b >= 0 || disc <= 0) continue
    const t = (-b - Math.sqrt(disc)) / a
    if (t > 0 && t < best) best = t
  }
  return best
}
