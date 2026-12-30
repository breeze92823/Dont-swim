// Rings on the water, all in one draw call: splashes, swimmers, pebbles, and the worm's wake.
import { DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, Matrix4, PlaneGeometry, ShaderMaterial } from 'three'

import { AIR_GLSL, air } from './air.js'

const MAX = 72
export function createRipples(scene) {
  const g = new PlaneGeometry(2, 2).rotateX(-Math.PI / 2)
  const data = new InstancedBufferAttribute(new Float32Array(MAX * 2), 2) // age 0..1, strength
  data.setUsage(DynamicDrawUsage)
  g.setAttribute('aRing', data)
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { ...air },
    vertexShader: `attribute vec2 aRing; varying vec2 vP; varying vec2 vRing; varying float vD;
      void main() { vP = position.xz; vRing = aRing; vec4 m = modelViewMatrix * instanceMatrix * vec4(position, 1.0); vD = -m.z; gl_Position = projectionMatrix * m; }`,
    fragmentShader: `varying vec2 vP; varying vec2 vRing; varying float vD; ${AIR_GLSL}
      void main() {
        float r = length(vP);
        float w = 0.05 + 0.1 * vRing.x;
        float a = smoothstep(w, 0.0, abs(r - 0.9)) + 0.55 * smoothstep(w, 0.0, abs(r - 0.58));
        a *= vRing.y * (1.0 - vRing.x) * (1.0 - smoothstep(uNear, uFar, vD));
        if (a < 0.01) discard;
        gl_FragColor = vec4(0.72, 0.84, 0.84, a * 0.8);
      }`,
  })
  const mesh = new InstancedMesh(g, material, MAX)
  mesh.frustumCulled = false
  mesh.renderOrder = 3
  scene.add(mesh)
  const ring = Array.from({ length: MAX }, () => ({ x: 0, z: 0, size: 0, life: 0, span: 1, power: 0 }))
  const m = new Matrix4()
  let next = 0
  let amount = 1
  return {
    mesh,
    setAmount: (v) => (amount = v),
    add(x, z, size, span = 1.4, power = 0.5) {
      const r = ring[next]
      next = (next + 1) % MAX
      r.x = x
      r.z = z
      r.size = size
      r.life = r.span = span
      r.power = power
    },
    // Several rings one after another.
    splash(x, z, size) {
      const n = Math.max(1, Math.round(3 * amount))
      for (let i = 0; i < n; i++) this.add(x, z, size * (1 - i * 0.24), 1.1 + i * 0.35, 0.85 - i * 0.2)
    },
    update(dt, level = 0) {
      let live = 0
      for (let i = 0; i < MAX; i++) {
        const r = ring[i]
        if (r.life <= 0) continue
        r.life -= dt
        if (r.life <= 0) continue
        const t = 1 - r.life / r.span
        const s = r.size * (0.18 + 0.82 * Math.sqrt(t))
        m.makeScale(s, 1, s).setPosition(r.x, level + 0.02, r.z)
        mesh.setMatrixAt(live, m)
        data.setXY(live, t, r.power)
        live++
      }
      mesh.count = live
      mesh.visible = live > 0
      if (!live) return
      mesh.instanceMatrix.needsUpdate = true
      data.needsUpdate = true
    },
    dispose() {
      mesh.dispose()
      g.dispose()
      material.dispose()
    },
  }
}
