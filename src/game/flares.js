// Every flare in sight: the one in your hand, those lying about, and other players'. The four nearest
// light the hall (air.js); all of them have a stick, a flame and a glow.
import { AdditiveBlending, CylinderGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, Quaternion, Sprite, SpriteMaterial, Vector3 } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { BufferAttribute, Color } from 'three'
import { FLARE, brightness, burnFlare, newFlare, tossFlare } from '../shared/game/flare.js'
import { FLARES, air } from './world/air.js'
import { flames, softDisc } from './world/paint.js'

const MAX = 14
const part = (g, color) => {
  const c = new Color(color)
  const a = new Float32Array(g.attributes.position.count * 3)
  const n = g.attributes.normal
  for (let i = 0; i < a.length / 3; i++) {
    const k = 0.62 + 0.38 * n.getX(i)
    a.set([c.r * k, c.g * k, c.b * k], i * 3)
  }
  g.setAttribute('color', new BufferAttribute(a, 3))
  return g
}
function stick() {
  const g = mergeGeometries([
    part(new CylinderGeometry(0.055, 0.055, 0.5, 9).translate(0, 0.08, 0), '#d8204a'),
    part(new CylinderGeometry(0.062, 0.062, 0.2, 9).translate(0, -0.25, 0), '#e2b48a'),
    part(new CylinderGeometry(0.024, 0.03, 0.09, 7).translate(0, 0.37, 0), '#f2d3c0'),
  ])
  g.deleteAttribute('uv')
  return g
}

export function createFlares(scene, camera, fx, sound, happen) {
  const geometry = stick()
  const material = new MeshBasicMaterial({ vertexColors: true, fog: false })
  const mesh = new InstancedMesh(geometry, material, MAX)
  mesh.frustumCulled = false
  const map = softDisc()
  const glows = Array.from({ length: MAX }, () => {
    const s = new Sprite(new SpriteMaterial({ map, color: '#ff5a30', blending: AdditiveBlending, transparent: true, depthWrite: false, fog: false }))
    s.visible = false
    scene.add(s)
    return s
  })
  const fire = flames()
  fire.repeat.set(0.25, 1)
  // The one in your own hand, in first person
  const hand = new Group()
  const held = new Mesh(geometry, material)
  held.scale.setScalar(1.15)
  held.rotation.set(-0.12, 0, -0.1)
  const flame = new Sprite(new SpriteMaterial({ map: fire, blending: AdditiveBlending, transparent: true, depthWrite: false, depthTest: false, fog: false }))
  flame.center.set(0.5, 0.08)
  hand.add(held, flame)
  hand.visible = false
  camera.add(hand)
  scene.add(camera, mesh)

  const lying = [] // thrown ones, mine and others'
  const lights = []
  const m = new Matrix4()
  const q = new Quaternion()
  const p = new Vector3()
  const one = new Vector3(1, 1, 1)
  const axis = new Vector3(0.8, 0.1, 0.6).normalize()
  const tip = new Vector3()
  let sway = 0
  let spit = 0

  return {
    lying,
    // n: its number in the room, unknown until the server has answered
    throw(from, yaw, pitch, left, n = 0) {
      const f = tossFlare(newFlare(), from.x, from.y, from.z, yaw, pitch)
      f.left = left
      f.n = n
      lying.push(f)
      if (lying.length > MAX - 2) lying.shift()
      return f
    },
    // The nearest one that can be picked up again.
    near(x, y, z) {
      return lying.find((f) => !f.flying && !f.wet && f.age > 0.6 && f.left > 1 && Math.hypot(f.x - x, f.y - y - 0.3, f.z - z) < FLARE.reach)
    },
    // My own throw got its number.
    known(n) {
      const f = lying.find((x) => !x.n)
      if (f) f.n = n
    },
    take(n) {
      const i = lying.findIndex((f) => f.n === n)
      if (i >= 0) lying.splice(i, 1)
    },
    // rows: what the room says is lying about
    set(rows) {
      lying.length = 0
      for (const [n, x, y, z, vx, vy, vz, left, flying] of rows) lying.push(Object.assign(newFlare(), { n, x, y, z, vx, vy, vz, left, flying: !!flying, age: 1 }))
    },
    clear: () => (lying.length = 0),
    shift(x, z) {
      for (const f of lying) {
        f.x -= x
        f.z -= z
      }
    },
    // mine: { x, y, z, yaw, left, first } or null; others: [{ x, y, z, left }]; returns how loud they burn
    update(dt, time, solids, mine, others, level) {
      let n = 0
      lights.length = 0
      spit += dt
      const sparks = spit > 0.05
      if (sparks) spit = 0
      const show = (x, y, z, k, turn, size) => {
        if (n >= MAX) return
        mesh.setMatrixAt(n, m.compose(p.set(x, y, z), q.setFromAxisAngle(axis, turn), one))
        tip.set(0, 0.42, 0).applyQuaternion(q)
        const s = glows[n]
        s.visible = k > 0.02
        s.position.set(x + tip.x, y + tip.y, z + tip.z)
        s.scale.setScalar(size * (0.75 + 0.35 * k) * (0.92 + Math.random() * 0.16))
        s.material.opacity = Math.min(1, k * 0.95)
        lights.push({ x: x + tip.x, y: y + tip.y + 0.35, z: z + tip.z, k })
        if (sparks && k > 0.1) fx.spark(x + tip.x, y + tip.y, z + tip.z, k)
        n++
      }
      for (let i = lying.length - 1; i >= 0; i--) {
        const f = lying[i]
        f.age += f.flying ? 0 : dt
        const hit = burnFlare(f, solids, dt)
        if (hit) happen(hit, f)
        if (f.left <= 0) {
          lying.splice(i, 1)
          continue
        }
        show(f.x, f.y + 0.09, f.z, brightness(f.left, time) * (f.wet ? 0.6 : 1), f.flying ? f.age * 10 + time * 9 : 1.45, 1.1)
      }
      for (const o of others) show(o.x, o.y, o.z, brightness(o.left, time + o.x), 0.12, 1.1)
      hand.visible = false
      if (mine) {
        const k = brightness(mine.left, time)
        if (mine.first) {
          hand.visible = true
          sway += dt
          const narrow = camera.aspect < 0.8
          hand.position.set(narrow ? 0.24 : 0.48, -0.42 + Math.sin(sway * 1.7) * 0.012, -0.95)
          flame.scale.set(0.34, 0.72 + Math.random() * 0.1, 1).multiplyScalar(0.5 + 0.5 * k)
          flame.position.set(0.045, 0.45, 0.05)
          fire.offset.x = (Math.floor(sway * 14) % 4) * 0.25
          flame.material.opacity = 0.35 + 0.6 * k
          const c = Math.cos(mine.yaw)
          const s = Math.sin(mine.yaw)
          lights.push({ x: mine.x + c * 0.5 - s * 0.7, y: mine.y + 1.6, z: mine.z - s * 0.5 - c * 0.7, k })
          if (sparks && k > 0.1 && Math.random() < 0.5) fx.spark(mine.x + c * 0.55 - s * 1, mine.y + 1.95, mine.z - s * 0.55 - c * 1, k * 0.6)
        } else show(mine.x + Math.cos(mine.yaw) * 0.55, mine.y + 1.2, mine.z - Math.sin(mine.yaw) * 0.55, k, 0.15, 1.1)
      }
      for (let i = n; i < MAX; i++) glows[i].visible = false
      mesh.count = n
      mesh.visible = n > 0
      mesh.instanceMatrix.needsUpdate = true
      const e = camera.position
      lights.sort((a, b) => Math.hypot(a.x - e.x, a.z - e.z) - Math.hypot(b.x - e.x, b.z - e.z))
      let loud = 0
      for (let i = 0; i < FLARES; i++) {
        const l = lights[i]
        air.uFlare.value[i].set(l?.x ?? 0, l?.y ?? 0, l?.z ?? 0, l?.k ?? 0)
        if (l) loud = Math.max(loud, l.k * Math.max(0, 1 - Math.hypot(l.x - e.x, l.z - e.z) / 12))
      }
      return loud
    },
    dispose() {
      for (const f of air.uFlare.value) f.set(0, 0, 0, 0)
      geometry.dispose()
      material.dispose()
      mesh.dispose()
      map.dispose()
      fire.dispose()
      flame.material.dispose()
      for (const g of glows) {
        g.removeFromParent()
        g.material.dispose()
      }
      hand.removeFromParent()
    },
  }
}
