// Pebbles in the air, and the pile they are picked up from.
import { DodecahedronGeometry, InstancedMesh, Matrix4, MeshLambertMaterial, Quaternion, Vector3 } from 'three'
import { inAir } from './world/air.js'
import { DECK } from '../shared/game/tuning.js'
import { PEBBLE, fly, toss } from '../shared/game/throw.js'

const MAX = 10
const HEAP = 7
export function createPebbles(scene, at) {
  const g = new DodecahedronGeometry(0.13, 0)
  g.scale(1.2, 0.8, 1)
  const material = inAir(new MeshLambertMaterial({ color: '#8d9a98' }), { shade: 0.6 })
  const mesh = new InstancedMesh(g, material, MAX + HEAP)
  mesh.frustumCulled = false
  scene.add(mesh)
  const flying = []
  const m = new Matrix4()
  const q = new Quaternion()
  const p = new Vector3()
  const s = new Vector3()
  const axis = new Vector3(0.5, 0.7, 0.3).normalize()
  const heap = Array.from({ length: HEAP }, (_, i) => {
    const a = i * 2.4
    const r = i ? 0.2 + (i % 3) * 0.09 : 0
    return [Math.cos(a) * r, DECK + (i ? 0.1 : 0.28), Math.sin(a) * r, 1.3 + (i % 3) * 0.3]
  })
  return {
    at,
    ready: true,
    throw(x, y, z, yaw, pitch) {
      if (flying.length >= MAX) flying.shift()
      flying.push(toss(x, y, z, yaw, pitch, { hits: 0 }))
    },
    clear: () => (flying.length = 0),
    // on(kind, x, z): 'water' or 'solid'
    update(dt, solids, on) {
      for (let i = flying.length - 1; i >= 0; i--) {
        const f = flying[i]
        const hit = fly(f, solids, dt)
        if (hit) on(hit, f.x, f.z, f.hits++)
        if (hit === 'water' || f.age > 3.5) flying.splice(i, 1)
      }
      let n = 0
      for (const f of flying) mesh.setMatrixAt(n++, m.compose(p.set(f.x, f.y, f.z), q.setFromAxisAngle(axis, f.age * 13), s.setScalar(1)))
      if (this.ready) for (const [x, y, z, k] of heap) mesh.setMatrixAt(n++, m.compose(p.set(at.x + x, y, at.z + z), q.setFromAxisAngle(axis, x * 20), s.setScalar(k)))
      mesh.count = n
      mesh.visible = n > 0
      mesh.instanceMatrix.needsUpdate = true
    },
    dispose() {
      mesh.dispose()
      g.dispose()
      material.dispose()
    },
  }
}
export { PEBBLE }
