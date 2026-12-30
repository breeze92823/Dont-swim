// The worm's head: a tall bald skull that splits along a crooked grin, a jaw that really opens, and
// two mismatched eyes that look where they like. About 3 m tall, facing +Z, centred on the origin.
import { BufferAttribute, Color, ConeGeometry, DoubleSide, Group, Mesh, MeshPhongMaterial, SphereGeometry } from 'three'
import { inAir } from '../world/air.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

const SKIN = new Color('#b98fa0')
const PALE = new Color('#d3b3bd')
const BRUISE = new Color('#6d4b62')
const RING = new Color('#120c14')
const LIP = new Color('#5a2f66')
const EYES = [
  { x: -0.4, y: 0.34, r: 0.33 },
  { x: 0.43, y: 0.4, r: 0.4 },
]
const HINGE = { y: -0.12, z: -0.35 }
const c = new Color()
const smooth = (a, b, v) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const mouthY = (x) => -0.52 + 0.62 * x * x + 0.05 * x
// Unit sphere -> skull: tall and wide on top, pinched cheeks, long chin.
function shape(x, y, z) {
  const top = Math.max(0, y)
  const low = Math.max(0, -y)
  const lump = 1 + 0.035 * Math.sin(x * 5 + 1) * Math.cos(z * 4 + y * 3)
  return [x * (1.02 + top * 0.1 - low * 0.32) * lump, y * (y > 0 ? 1.52 : 1.42) * lump, z * (1 + top * 0.08 - low * 0.1) + low * 0.14]
}
const surface = (x, y) => shape(x, y, Math.sqrt(Math.max(0, 1 - x * x - y * y)))

// `cut` >= 0 is drawn: the skull keeps what is above the mouth, the jaw what is below.
function finish(g, color, cut) {
  const a = g.attributes.position
  const col = new Float32Array(a.count * 3)
  const k = new Float32Array(a.count)
  for (let i = 0; i < a.count; i++) {
    c.set(typeof color === 'function' ? color(i) : color).toArray(col, i * 3)
    k[i] = typeof cut === 'function' ? cut(i) : cut
  }
  g.setAttribute('color', new BufferAttribute(col, 3))
  g.setAttribute('aCut', new BufferAttribute(k, 1))
  g.deleteAttribute('uv')
  return g.index ? g.toNonIndexed() : g
}

function skin(jaw) {
  const g = new SphereGeometry(1, 48, 40, Math.PI / 2)
  const a = g.attributes.position
  const at = []
  for (let i = 0; i < a.count; i++) {
    const p = [a.getX(i), a.getY(i), a.getZ(i)]
    at.push(p)
    a.setXYZ(i, ...shape(...p))
  }
  g.computeVertexNormals()
  const side = ([x, y, z]) => Math.max(y - mouthY(x), (0.12 - z) * 2)
  return finish(
    g,
    (i) => {
      const [x, y, z] = at[i]
      c.copy(SKIN).lerp(PALE, smooth(0.2, 0.95, y) * 0.6)
      c.lerp(BRUISE, 0.35 * smooth(0.1, 1, Math.sin(x * 7 + y * 4) * Math.cos(y * 6 - z * 5)))
      if (z > 0) {
        for (const e of EYES) c.lerp(RING, 0.95 * smooth(e.r + 0.17, e.r + 0.02, Math.hypot(x - e.x, y - e.y)))
        c.lerp(LIP, 0.9 * smooth(0.13, 0.03, Math.abs(y - mouthY(x))) * smooth(0.9, 0.7, Math.abs(x)))
      } else c.lerp(BRUISE, 0.5 * smooth(0.4, 0.9, Math.sin(y * 11)))
      return c
    },
    (i) => (jaw ? -side(at[i]) : side(at[i])),
  )
}

function teeth(jaw) {
  const out = []
  const n = jaw ? 11 : 14
  for (let i = 0; i < n; i++) {
    const t = ((i + 0.5) / n) * 2 - 1
    const x = t * 0.63
    const y = mouthY(x)
    const [px, py, pz] = surface(x, y)
    const odd = Math.sin(i * 12.9 + (jaw ? 5 : 0))
    const len = 0.17 + 0.07 * odd
    const g = new ConeGeometry(0.052 + 0.014 * Math.cos(i * 7), len, 5)
    if (!jaw) g.rotateX(Math.PI)
    g.rotateZ(t * 0.35 + odd * 0.14)
    g.translate(px * 0.95, py + (jaw ? len * 0.32 : -len * 0.32), pz * 0.94)
    out.push(finish(g, i % 4 === 1 ? '#c9bf94' : '#eee6cf', 1))
  }
  return out
}

function eye(r) {
  const ball = finish(new SphereGeometry(r, 22, 16), '#d9e0dc', 1)
  const iris = new SphereGeometry(r * 0.42, 14, 10)
  iris.scale(1, 1, 0.3)
  iris.translate(0, 0, r * 0.93)
  const pupil = new SphereGeometry(r * 0.17, 12, 8)
  pupil.scale(1, 1, 0.5)
  pupil.translate(0, 0, r * 1.02)
  const glint = new SphereGeometry(r * 0.07, 6, 5)
  glint.translate(-r * 0.16, r * 0.2, r * 1.02)
  return mergeGeometries([ball, finish(iris, '#8fa3a6', 1), finish(pupil, '#040406', 1), finish(glint, '#ffffff', 1)])
}

export function wormMaterial(shine = false) {
  const m = new MeshPhongMaterial({ vertexColors: true, shininess: 60, specular: '#46525a', side: DoubleSide })
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aCut;\nvarying float vCut;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCut = aCut;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vCut;').replace('void main() {', 'void main() {\nif (vCut < 0.0) discard;')
  }
  return inAir(m, { shade: 0.45, shine })
}

export function createHead() {
  const material = wormMaterial()
  const throat = new SphereGeometry(0.9, 20, 16)
  const a = throat.attributes.position
  for (let i = 0; i < a.count; i++) a.setXYZ(i, ...shape(a.getX(i), a.getY(i) * 0.98, a.getZ(i)))
  throat.computeVertexNormals()
  const nostrils = [-0.1, 0.09].map((x) => {
    const g = new SphereGeometry(0.05, 8, 6)
    g.scale(0.7, 1.5, 0.6)
    g.translate(x, -0.12, 1.02)
    return finish(g, '#3a2233', 1)
  })
  const skull = new Mesh(mergeGeometries([skin(false), finish(throat, '#19060d', 1), ...nostrils, ...teeth(false)]), material)
  const jawShape = mergeGeometries([skin(true), ...teeth(true)])
  jawShape.translate(0, -HINGE.y, -HINGE.z)
  const jaw = new Mesh(jawShape, material)
  jaw.position.set(0, HINGE.y, HINGE.z)
  const bright = wormMaterial(true) // its eyes can be seen in the dark
  const eyes = EYES.map((e) => {
    const m = new Mesh(eye(e.r), bright)
    const [x, y, z] = surface(e.x, e.y)
    m.position.set(x, y, z - e.r * 0.5)
    m.userData = { yaw: 0, pitch: 0, wait: 0, driftX: 0, driftY: 0 }
    return m
  })
  const group = new Group()
  group.add(skull, jaw, ...eyes)
  return {
    group, material,
    // mouth 0..1; look: where the target is, seen from the head { yaw, pitch } or null.
    pose(dt, mouth, look, time) {
      jaw.rotation.x = 0.04 + mouth * 0.4
      jaw.position.y = HINGE.y - mouth * 0.3
      jaw.position.z = HINGE.z + mouth * 0.12
      for (let i = 0; i < eyes.length; i++) {
        const u = eyes[i].userData
        // Each eye wanders a little on its own, and one is slower to find you than the other.
        u.wait -= dt
        if (u.wait < 0) {
          u.wait = 0.5 + Math.random() * 2.2
          u.driftX = (Math.random() - 0.5) * (look ? 0.16 : 1)
          u.driftY = (Math.random() - 0.5) * (look ? 0.1 : 0.6)
        }
        const yaw = Math.max(-0.7, Math.min(0.7, (look ? look.yaw : 0) + u.driftX))
        const pitch = Math.max(-0.6, Math.min(0.6, (look ? look.pitch : 0) + u.driftY))
        const k = 1 - Math.exp(-(i ? 5 : 11) * dt)
        u.yaw += (yaw - u.yaw) * k
        u.pitch += (pitch - u.pitch) * k
        eyes[i].rotation.set(-u.pitch, u.yaw, 0)
      }
      group.rotation.x += Math.sin(time * 1.3) * 0.015
    },
    dispose() {
      for (const m of [skull, jaw, ...eyes]) m.geometry.dispose()
      material.dispose()
      bright.dispose()
    },
  }
}
