// Small things of the course being played: floating Coins, rings on the ceiling and the rope to one,
// bubbles from the launcher. All instanced: a draw call each.
import { BoxGeometry, BufferAttribute, Color, CylinderGeometry, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, Quaternion, SphereGeometry, TorusGeometry, Vector3 } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { findIn } from '../../shared/game/daily.js'
import { pickupsOf } from '../../shared/game/pickups.js'
import { inAir } from './air.js'

const MAX = 40
const painted = (g, color) => {
  const c = new Color(color)
  const n = g.attributes.normal
  const a = new Float32Array(n.count * 3)
  for (let i = 0; i < n.count; i++) {
    const k = 0.72 + 0.28 * n.getY(i) + 0.1 * n.getZ(i)
    a.set([c.r * k, c.g * k, c.b * k], i * 3)
  }
  g.setAttribute('color', new BufferAttribute(a, 3))
  g.deleteAttribute('uv')
  return g
}
export function createThings(scene) {
  const H = Math.PI / 2
  const coin = mergeGeometries([painted(new CylinderGeometry(0.34, 0.34, 0.09, 18).rotateX(H), '#ffc52e'), painted(new TorusGeometry(0.33, 0.055, 6, 18), '#e08f12'), painted(new CylinderGeometry(0.15, 0.15, 0.13, 5).rotateX(H), '#fff0a8')])
  const gold = inAir(new MeshBasicMaterial({ vertexColors: true }), { shade: 0.3, glow: true })
  const coins = new InstancedMesh(coin, gold, MAX)
  const ring = mergeGeometries([painted(new TorusGeometry(0.42, 0.07, 8, 20), '#ffb02e'), painted(new CylinderGeometry(0.05, 0.05, 1.2, 6).translate(0, 1.0, 0), '#6b767b')])
  const rings = new InstancedMesh(ring, gold, 12)
  const rope = new Mesh(new CylinderGeometry(0.025, 0.025, 1, 5).translate(0, 0.5, 0), new MeshBasicMaterial({ color: '#b98a52' }))
  const foam = new InstancedMesh(new SphereGeometry(1, 10, 8), new MeshLambertMaterial({ color: '#d5f6ff', transparent: true, opacity: 0.45 }), 26)
  // What was left down here: a small brass box that glows a little.
  const relic = new Mesh(mergeGeometries([painted(new BoxGeometry(0.52, 0.34, 0.36), '#d9a441'), painted(new BoxGeometry(0.56, 0.08, 0.4).translate(0, 0.12, 0), '#ffe08a'), painted(new SphereGeometry(0.08, 8, 6).translate(0, 0.02, 0.19), '#8ff5e2')]), gold)
  relic.visible = false
  scene.add(relic)
  let lost = null
  for (const m of [coins, rings, foam]) m.frustumCulled = false
  rope.visible = foam.visible = false
  scene.add(coins, rings, rope, foam)
  const m = new Matrix4()
  const q = new Quaternion()
  const p = new Vector3()
  const s = new Vector3(1, 1, 1)
  const up = new Vector3(0, 1, 0)
  let lie = null
  let taken = new Set()
  const bubbles = []
  return {
    get hooks() {
      return lie?.hooks ?? []
    },
    get lost() {
      return lost
    },
    found: () => (lost = null),
    // found: whether this stage's hidden thing is already in the journal
    set(course, found) {
      lost = found ? null : findIn(course)
      lie = pickupsOf(course)
      taken = new Set()
      bubbles.length = 0
    },
    take(i) {
      taken.add(i)
      return lie.coins[i]
    },
    again: () => taken.clear(),
    // A cloud of bubbles from `from` along yaw, or round the worm it hit.
    bubble(from, yaw, foe) {
      for (let i = 0; i < 13; i++) {
        if (bubbles.length >= 26) bubbles.shift()
        const a = Math.random() * 6.28
        bubbles.push({ x: from.x, y: from.y, z: from.z, vx: -Math.sin(yaw) * (13 + Math.random() * 5) + Math.cos(a), vy: 1 + Math.random() * 2, vz: -Math.cos(yaw) * (13 + Math.random() * 5) + Math.sin(a), r: 0.12 + Math.random() * 0.3, age: 0, foe, a, up: Math.random() * 2.6 })
      }
    },
    // hooks: whether rings are of any use to the player; from: where a rope hangs from the player, or null
    update(dt, time, hooks, player, swinging) {
      relic.visible = !!lost
      if (lost) {
        relic.position.set(lost.x, lost.y + Math.sin(time * 1.6) * 0.07, lost.z)
        relic.rotation.y = time * 0.8
      }
      let n = 0
      if (lie) {
        for (let i = 0; i < lie.coins.length; i++) {
          if (taken.has(i)) continue
          const c = lie.coins[i]
          coins.setMatrixAt(n++, m.compose(p.set(c.x, c.y + Math.sin(time * 2 + i) * 0.08, c.z), q.setFromAxisAngle(up, time * 2.4 + i * 0.5), s.setScalar(1)))
        }
      }
      coins.count = n
      coins.visible = n > 0
      coins.instanceMatrix.needsUpdate = true
      rings.visible = hooks && !!lie?.hooks.length
      if (rings.visible) {
        lie.hooks.forEach((r, i) => rings.setMatrixAt(i, m.compose(p.set(r.x, r.y, r.z), q.setFromAxisAngle(up, Math.sin(time * 0.5 + i) * 0.3), s.setScalar(1))))
        rings.count = lie.hooks.length
        rings.instanceMatrix.needsUpdate = true
      }
      rope.visible = !!swinging
      if (swinging) {
        rope.position.set(player.x, player.y + 1.5, player.z)
        p.set(swinging.x - player.x, swinging.y - player.y - 1.5, swinging.z - player.z)
        rope.scale.set(1, p.length(), 1)
        rope.quaternion.setFromUnitVectors(up, p.normalize())
      }
      for (let i = bubbles.length - 1; i >= 0; i--) {
        const b = bubbles[i]
        b.age += dt
        if (b.age > (b.foe ? 4.5 : 1.6)) {
          bubbles.splice(i, 1)
          continue
        }
        const foe = b.foe?.view.now
        if (foe && b.age > 0.6) {
          const k = 1 - Math.exp(-8 * dt)
          b.x += (foe.x + Math.cos(b.a + b.age * 2) * 1.5 - b.x) * k
          b.y += (Math.max(foe.y, 0) - 1 + b.up - b.y) * k
          b.z += (foe.z + Math.sin(b.a + b.age * 2) * 1.5 - b.z) * k
        } else {
          b.x += b.vx * dt
          b.y += (b.vy - b.age * 2) * dt
          b.z += b.vz * dt
        }
      }
      foam.visible = bubbles.length > 0
      foam.count = bubbles.length
      bubbles.forEach((b, i) => foam.setMatrixAt(i, m.compose(p.set(b.x, b.y, b.z), q.identity(), s.setScalar(b.r * Math.min(1, b.age * 6)))))
      foam.instanceMatrix.needsUpdate = true
      s.setScalar(1)
    },
    dispose() {
      for (const x of [coins, rings, rope, foam, relic]) {
        x.removeFromParent()
        x.geometry.dispose()
        x.material.dispose()
        x.dispose?.()
      }
    },
  }
}
