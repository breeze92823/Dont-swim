// The yellow arrows on the floor from the player to a door.
import { BufferAttribute, BufferGeometry, DynamicDrawUsage, InstancedMesh, MeshBasicMaterial, Object3D } from 'three'

const COUNT = 26
const GAP = 1.55
const o = new Object3D()

// A chunky "<" pointing along +Z, lying flat, black under yellow.
function chevron() {
  const pos = []
  const col = []
  const arm = (w, len, y, c) => {
    for (const s of [-1, 1]) {
      const tip = [0, len]
      const end = [s * len * 0.92, -len * 0.42]
      const dx = end[0] - tip[0]
      const dz = end[1] - tip[1]
      const l = Math.hypot(dx, dz)
      const nx = (-dz / l) * w
      const nz = (dx / l) * w
      const ex = (dx / l) * w * 0.6
      const ez = (dz / l) * w * 0.6
      const A = [tip[0] - ex + nx, tip[1] - ez + nz]
      const B = [tip[0] - ex - nx, tip[1] - ez - nz]
      const C = [end[0] + ex - nx, end[1] + ez - nz]
      const D = [end[0] + ex + nx, end[1] + ez + nz]
      for (const p of [A, B, C, A, C, D]) {
        pos.push(p[0], y, p[1])
        col.push(...c)
      }
    }
  }
  arm(0.17, 0.5, 0, [0.03, 0.03, 0.02])
  arm(0.105, 0.5, 0.012, [0.95, 0.83, 0.02])
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3))
  return g
}

export function createTrail(scene) {
  const mesh = new InstancedMesh(chevron(), new MeshBasicMaterial({ vertexColors: true, side: 2 }), COUNT)
  mesh.instanceMatrix.setUsage(DynamicDrawUsage)
  mesh.frustumCulled = false
  mesh.visible = false
  scene.add(mesh)
  let grow = 0
  return {
    // target: { x, z } or null to hide
    update(dt, time, from, target) {
      grow = Math.max(0, Math.min(1, grow + (target ? dt * 1.6 : -dt * 4)))
      mesh.visible = grow > 0
      if (!mesh.visible || !target) return
      const dx = target.x - from.x
      const dz = target.z - from.z
      const len = Math.hypot(dx, dz)
      const yaw = Math.atan2(dx, dz)
      const flow = (time * 1.5) % GAP
      let n = 0
      for (let i = 0; i < COUNT; i++) {
        const at = 1.1 + i * GAP + flow
        if (at > len - 0.7 || at > len * grow) break
        const fade = Math.min(1, (at - 1.1) / 0.8, (len - 0.7 - at) / 0.8)
        o.position.set(from.x + (dx / len) * at, 0.05, from.z + (dz / len) * at)
        o.rotation.set(0, yaw, 0)
        o.scale.setScalar(Math.max(0.01, fade) * (0.82 + 0.1 * Math.sin(time * 5 - i * 0.7)))
        o.updateMatrix()
        mesh.setMatrixAt(n++, o.matrix)
      }
      mesh.count = n
      mesh.instanceMatrix.needsUpdate = true
    },
  }
}
