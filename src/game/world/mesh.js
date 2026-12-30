// Collects flat panels and simple shapes into one mesh, with the light worked out once and stored
// in the vertices. A whole hall becomes a handful of draw calls and needs no lights.
import { BufferAttribute, BufferGeometry, Color, Mesh } from 'three'

const c = new Color()
const rgb = [0, 0, 0]

export class Panels {
  // light(x, y, z, nx, ny, nz, out) fills out[0..2]; scale = texture repeats per metre.
  constructor(light, scale) {
    this.light = light
    this.scale = scale
    this.pos = []
    this.uv = []
    this.col = []
    this.idx = []
  }
  get count() {
    return this.pos.length / 3
  }
  vertex(x, y, z, nx, ny, nz, u, v, color) {
    c.set(color)
    this.light(x, y, z, nx, ny, nz, rgb)
    this.pos.push(x, y, z)
    this.uv.push(u, v)
    this.col.push(c.r * rgb[0], c.g * rgb[1], c.b * rgb[2])
  }
  // Textures line up across neighbouring panels because they follow the world, not the panel.
  auto(x, y, z, nx, ny, nz, color) {
    const s = this.scale
    if (Math.abs(ny) > 0.5) this.vertex(x, y, z, nx, ny, nz, x * s, z * s, color)
    else if (Math.abs(nx) > 0.5) this.vertex(x, y, z, nx, ny, nz, z * s, y * s, color)
    else this.vertex(x, y, z, nx, ny, nz, x * s, y * s, color)
  }

  // Corner o, sides u*w and v*h (unit vectors), facing n, cut into cells for the light.
  panel(o, u, v, n, w, h, color = '#ffffff', cell = 2) {
    const a = Math.max(1, Math.round(w / cell))
    const b = Math.max(1, Math.round(h / cell))
    const at = this.count
    for (let j = 0; j <= b; j++) {
      for (let i = 0; i <= a; i++) {
        const p = (w * i) / a
        const q = (h * j) / b
        this.auto(o[0] + u[0] * p + v[0] * q, o[1] + u[1] * p + v[1] * q, o[2] + u[2] * p + v[2] * q, n[0], n[1], n[2], color)
      }
    }
    // Wound so that it faces n.
    const cross = (u[1] * v[2] - u[2] * v[1]) * n[0] + (u[2] * v[0] - u[0] * v[2]) * n[1] + (u[0] * v[1] - u[1] * v[0]) * n[2]
    for (let j = 0; j < b; j++) {
      for (let i = 0; i < a; i++) {
        const k = at + j * (a + 1) + i
        const q = [k, k + 1, k + a + 1, k + 1, k + a + 2, k + a + 1]
        if (cross < 0) this.idx.push(q[0], q[2], q[1], q[3], q[5], q[4])
        else this.idx.push(...q)
      }
    }
    return this
  }

  // sides: which faces to make, out of 'x X y Y z Z' (small = the lower side).
  box(x0, x1, y0, y1, z0, z1, color = '#ffffff', sides = 'xXYzZ', cell = 2) {
    const [w, h, d] = [x1 - x0, y1 - y0, z1 - z0]
    const X = [1, 0, 0]
    const Y = [0, 1, 0]
    const Z = [0, 0, 1]
    if (sides.includes('Y')) this.panel([x0, y1, z0], X, Z, [0, 1, 0], w, d, color, cell)
    if (sides.includes('y')) this.panel([x0, y0, z0], X, Z, [0, -1, 0], w, d, color, cell)
    if (sides.includes('x')) this.panel([x0, y0, z0], Z, Y, [-1, 0, 0], d, h, color, cell)
    if (sides.includes('X')) this.panel([x1, y0, z0], Z, Y, [1, 0, 0], d, h, color, cell)
    if (sides.includes('z')) this.panel([x0, y0, z0], X, Y, [0, 0, -1], w, h, color, cell)
    if (sides.includes('Z')) this.panel([x0, y0, z1], X, Y, [0, 0, 1], w, h, color, cell)
    return this
  }

  // A round post whose radius follows rings [[y, r], ...] from the bottom up.
  post(x, z, rings, sides = 20, color = '#ffffff') {
    const at = this.count
    const wide = rings.reduce((m, r) => Math.max(m, r[1]), 0)
    const around = Math.max(1, Math.round(Math.PI * 2 * wide * this.scale)) // whole repeats: no seam
    for (let j = 0; j < rings.length; j++) {
      const [y, r] = rings[j]
      const [y0, r0] = rings[Math.max(0, j - 1)]
      const [y1, r1] = rings[Math.min(rings.length - 1, j + 1)]
      const slope = (r0 - r1) / Math.max(0.01, y1 - y0)
      const l = Math.hypot(1, slope)
      for (let i = 0; i <= sides; i++) {
        const a = (i / sides) * Math.PI * 2
        this.vertex(x + Math.sin(a) * r, y, z + Math.cos(a) * r, Math.sin(a) / l, slope / l, Math.cos(a) / l, (i / sides) * around, y * this.scale, color)
      }
    }
    const n = sides + 1
    for (let j = 0; j < rings.length - 1; j++) {
      for (let i = 0; i < sides; i++) {
        const k = at + j * n + i
        this.idx.push(k, k + 1, k + n, k + 1, k + n + 1, k + n)
      }
    }
    return this
  }

  // The same, with bends instead of corners, and a collar at every joint.
  bentPipe(points, r, color, { bend = r * 3, sides = 9, collar = true } = {}) {
    const path = [points[0]]
    for (let i = 1; i < points.length - 1; i++) {
      const [a, b, c] = [points[i - 1], points[i], points[i + 1]]
      const to = (p, d) => {
        const v = [p[0] - b[0], p[1] - b[1], p[2] - b[2]]
        const l = Math.hypot(...v)
        const k = Math.min(d, l * 0.48) / l
        return [b[0] + v[0] * k, b[1] + v[1] * k, b[2] + v[2] * k]
      }
      const s = to(a, bend)
      const e = to(c, bend)
      for (let j = 0; j <= 4; j++) {
        const t = j / 4
        path.push([0, 1, 2].map((k) => (1 - t) ** 2 * s[k] + 2 * t * (1 - t) * b[k] + t * t * e[k]))
      }
      if (collar) for (const [p, q] of [[s, a], [e, c]]) this.pipe([p, along(p, q, r * 0.9)], r * 1.28, color, sides)
    }
    path.push(points[points.length - 1])
    return this.pipe(path, r, color, sides)
  }

  // A pipe through points [[x, y, z], ...] made of straight pieces and round joints.
  pipe(points, r, color, sides = 7) {
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i]
      const b = points[i + 1]
      const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
      const len = Math.hypot(...d)
      const t = d.map((v) => v / len)
      const s = Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]
      const u = norm(cross(s, t))
      const v = cross(t, u)
      const at = this.count
      const over = r * 0.7
      for (const [k, q] of [[-over, 0], [len + over, 1]]) {
        for (let j = 0; j <= sides; j++) {
          const g = (j / sides) * Math.PI * 2
          const n = [0, 1, 2].map((m) => u[m] * Math.cos(g) + v[m] * Math.sin(g))
          this.vertex(a[0] + t[0] * k + n[0] * r, a[1] + t[1] * k + n[1] * r, a[2] + t[2] * k + n[2] * r, n[0], n[1], n[2], (j / sides) * Math.max(1, Math.round(6.28 * r * this.scale * 2)) * 0.5, (q * len + a[0] + a[2]) * this.scale, color)
        }
      }
      for (let j = 0; j < sides; j++) {
        const k = at + j
        this.idx.push(k, k + 1, k + sides + 1, k + 1, k + sides + 2, k + sides + 1)
      }
    }
    return this
  }

  // Any three.js geometry, coloured and lit like the rest.
  shape(g, at, color, { rot = null, size = 1, uv = false } = {}) {
    if (Array.isArray(size)) g.scale(...size)
    else if (size !== 1) g.scale(size, size, size)
    if (rot) g.rotateX(rot[0]).rotateZ(rot[2]).rotateY(rot[1])
    g.translate(...at)
    const p = g.attributes.position
    const n = g.attributes.normal
    const t = g.attributes.uv
    const from = this.count
    for (let i = 0; i < p.count; i++) {
      if (uv) this.vertex(p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i), t.getX(i), t.getY(i), color)
      else this.auto(p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i), color)
    }
    if (g.index) for (const k of g.index.array) this.idx.push(from + k)
    else for (let i = 0; i < p.count; i++) this.idx.push(from + i)
    g.dispose()
    return this
  }

  geometry() {
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3))
    g.setAttribute('uv', new BufferAttribute(new Float32Array(this.uv), 2))
    g.setAttribute('color', new BufferAttribute(new Float32Array(this.col), 3))
    g.setIndex(this.idx)
    g.computeBoundingSphere()
    return g
  }
  mesh(material, name) {
    const m = new Mesh(this.geometry(), material)
    m.name = name
    m.matrixAutoUpdate = false
    return m
  }
}

const along = (p, q, d) => {
  const l = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) || 1
  return p.map((v, k) => v + ((q[k] - v) / l) * d)
}
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const norm = (a) => {
  const l = Math.hypot(...a)
  return a.map((v) => v / l)
}
