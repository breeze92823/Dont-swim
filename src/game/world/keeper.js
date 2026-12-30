// The keeper of the tunnel's counter: somebody in a very old brass diving suit who has never been
// seen without the helmet. Two soft lights move behind the glass.
import { BoxGeometry, CapsuleGeometry, CylinderGeometry, Group, Mesh, SphereGeometry, TorusGeometry } from 'three'
import { DESK, TUNNEL as T } from '../../shared/game/place.js'
import { Panels } from './mesh.js'

const H = Math.PI / 2
export const KEEPER = { x: T.half + 1.15, z: (DESK.z0 + DESK.z1) / 2 }
const day = (x, y, z, nx, ny, nz, out) => {
  const k = 0.42 + 0.3 * ny - 0.2 * nx + 0.08 * nz
  out[0] = k
  out[1] = k
  out[2] = k
}
const bright = (x, y, z, nx, ny, nz, out) => (out[0] = out[1] = out[2] = 1)

export function createKeeper(scene, material) {
  const body = new Panels(day, 1)
  const canvas = '#8f8161'
  const brass = '#d0a24a'
  const dark = '#7d5f2a'
  body.shape(new CapsuleGeometry(0.44, 0.55, 5, 14), [0, 0.35, 0], canvas)
  body.shape(new CylinderGeometry(0.42, 0.5, 0.2, 16), [0, 0.92, 0], brass)
  for (let i = 0; i < 8; i++) body.shape(new SphereGeometry(0.035, 6, 5), [Math.sin(i * 0.785) * 0.46, 0.96, Math.cos(i * 0.785) * 0.46], dark)
  for (const s of [-1, 1]) {
    // Arms resting on the counter
    body.shape(new CapsuleGeometry(0.15, 0.4, 4, 10), [s * 0.52, 0.5, 0.12], canvas, { rot: [0.5, 0, s * 0.2] })
    body.shape(new CapsuleGeometry(0.13, 0.34, 4, 10), [s * 0.44, 0.24, 0.52], canvas, { rot: [H, s * -0.25, 0] })
    body.shape(new BoxGeometry(0.24, 0.16, 0.26), [s * 0.36, 0.22, 0.84], '#4d4436', { rot: [0, s * -0.25, 0] })
  }
  body.shape(new BoxGeometry(0.5, 0.34, 0.1), [0, 0.42, 0.42], brass) // the chest weight
  const head = new Panels(day, 1)
  head.shape(new SphereGeometry(0.44, 24, 18), [0, 0, 0], brass)
  head.shape(new CylinderGeometry(0.07, 0.1, 0.16, 10), [0, 0.46, 0], dark)
  const port = (a, r) => {
    const x = Math.sin(a) * 0.38
    const z = Math.cos(a) * 0.38
    head.shape(new CylinderGeometry(r, r, 0.12, 18), [x, 0.03, z], '#0b1214', { rot: [H, a, 0] })
    head.shape(new TorusGeometry(r, 0.035, 8, 20), [x * 1.17, 0.03, z * 1.17], '#e4bd66', { rot: [0, a, 0] })
  }
  port(0, 0.235)
  port(1.35, 0.13)
  port(-1.35, 0.13)
  for (const dx of [-0.08, 0, 0.08]) head.shape(new CylinderGeometry(0.012, 0.012, 0.42, 5), [dx, 0.03, 0.475], '#c79c48')
  const eyes = new Panels(bright, 1)
  for (const x of [-0.085, 0.085]) eyes.shape(new SphereGeometry(0.042, 8, 6), [x, 0.05, 0.436], '#9dfff0')
  const group = new Group()
  const top = new Group()
  const meshes = [body.mesh(material, 'keeper'), head.mesh(material, 'keeper head'), eyes.mesh(material, 'keeper eyes')]
  for (const m of meshes) m.matrixAutoUpdate = true
  top.add(meshes[1], meshes[2])
  top.position.y = 1.34
  group.add(meshes[0], top)
  group.position.set(KEEPER.x, DESK.y0 - 0.12, KEEPER.z)
  group.rotation.y = -H
  group.scale.setScalar(0.82)
  scene.add(group)
  let yaw = 0
  const at = { x: 0, z: 0 }
  let blink = 2
  return {
    group,
    update(dt, time, who, origin = at) {
      const dx = who.x - KEEPER.x - origin.x
      const dz = who.z - KEEPER.z - origin.z
      group.visible = dx * dx + dz * dz < 2500
      if (!group.visible) return
      const near = dx * dx + dz * dz < 120
      const want = near ? Math.max(-1.1, Math.min(1.1, Math.atan2(dx, dz) + H)) : Math.sin(time * 0.35) * 0.5
      yaw += (Math.atan2(Math.sin(want - yaw), Math.cos(want - yaw))) * (1 - Math.exp(-3 * dt))
      top.rotation.set(Math.sin(time * 0.9) * 0.03, yaw, Math.sin(time * 0.6) * 0.04)
      group.position.x = KEEPER.x + origin.x
      group.position.z = KEEPER.z + origin.z
      group.position.y = DESK.y0 - 0.12 + Math.sin(time * 1.4) * 0.012
      blink -= dt
      if (blink < -0.12) blink = 1.5 + Math.random() * 4
      meshes[2].scale.y = blink < 0 ? 0.1 : 1
    },
    dispose: () => meshes.forEach((m) => m.geometry.dispose()),
  }
}
