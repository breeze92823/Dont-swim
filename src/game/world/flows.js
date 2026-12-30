// Moving water you can see: foam drawn along a current, and the spiral of a whirlpool. One mesh with
// one shader for a whole hall, lying on the water.
import { BufferAttribute, PlaneGeometry, ShaderMaterial, Mesh } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { AIR_GLSL, LIGHT_GLSL, air } from './air.js'

export function createFlows(course) {
  if (!course.zones?.length) return null
  const parts = course.zones.map((o) => {
    const w = o.r ? o.r * 2 : o.x1 - o.x0
    const d = o.r ? o.r * 2 : o.z1 - o.z0
    const g = new PlaneGeometry(w, d).rotateX(-Math.PI / 2)
    g.deleteAttribute('normal')
    const x = o.r ? o.x : (o.x0 + o.x1) / 2
    const z = o.r ? o.z : (o.z0 + o.z1) / 2
    g.translate(x, 0, z)
    const n = g.attributes.position.count
    const at = new Float32Array(n * 4) // whirl: middle, radius, spin; current: size, speed x, speed z
    const how = new Float32Array(n * 3) // whirl?, period, phase
    for (let i = 0; i < n; i++) {
      at.set(o.r ? [x, z, o.r, Math.sign(o.spin)] : [w, d, o.vx, o.vz], i * 4)
      how.set([o.r ? 1 : 0, o.period ?? 0, o.phase ?? 0], i * 3)
    }
    g.setAttribute('aAt', new BufferAttribute(at, 4))
    g.setAttribute('aHow', new BufferAttribute(how, 3))
    return g
  })
  const geometry = parts.length > 1 ? mergeGeometries(parts) : parts[0]
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { ...air, uTime: { value: 0 }, uClock: { value: 0 } },
    vertexShader: `attribute vec4 aAt; attribute vec3 aHow; varying vec4 vAt; varying vec3 vHow; varying vec3 vL; varying vec3 vW; varying vec2 vUv; varying float vD;
      void main() { vAt = aAt; vHow = aHow; vL = position; vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 m = viewMatrix * w; vD = -m.z; gl_Position = projectionMatrix * m; }`,
    fragmentShader: `varying vec4 vAt; varying vec3 vHow; varying vec3 vL; varying vec3 vW; varying vec2 vUv; varying float vD; uniform float uTime, uClock; ${AIR_GLSL} ${LIGHT_GLSL}
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        float a = 0.0;
        if (vHow.x > 0.5) {
          vec2 p = vL.xz - vAt.xy; float d = length(p) / vAt.z;
          if (d > 1.0) discard;
          float ang = atan(p.y, p.x) * vAt.w;
          float arm = sin(ang * 3.0 + log(d + 0.06) * 7.0 - uTime * (2.4 + 1.6 * (1.0 - d)));
          a = smoothstep(0.25, 1.0, arm) * (0.35 + 0.65 * noise(p * 1.7 + uTime * 0.4)) * smoothstep(1.0, 0.72, d) * 0.62;
          a += smoothstep(0.17, 0.05, d) * 0.55;
        } else {
          float v = length(vAt.zw); vec2 dir = vAt.zw / v; vec2 side = vec2(-dir.y, dir.x);
          float push = vHow.y > 0.0 ? max(0.0, sin((uClock / vHow.y + vHow.z) * 6.2831853)) : 1.0;
          vec2 q = vec2(dot(vL.xz, dir) - uTime * v * 1.5, dot(vL.xz, side));
          float s = noise(vec2(q.x * 0.35, q.y * 2.6)) * 0.65 + noise(vec2(q.x * 0.9 + 4.0, q.y * 5.0)) * 0.35;
          vec2 e = min(vUv, 1.0 - vUv);
          a = smoothstep(0.6, 0.86, s) * smoothstep(0.0, 0.13, min(e.x, e.y)) * 0.6 * push;
        }
        if (a < 0.01) discard;
        vec3 col = vec3(0.8, 0.9, 0.9) * min(1.4, hallLight(vW)) + flareLight(vW, vec3(0.0, 1.0, 0.0)) * 0.7;
        gl_FragColor = vec4(inAir(col, vW, vD, 0.6), a);
      }`,
  })
  const mesh = new Mesh(geometry, material)
  mesh.name = 'currents'
  mesh.renderOrder = 3
  return {
    mesh,
    update(time, level) {
      mesh.position.y = level + 0.07
      material.uniforms.uTime.value = time % 3600
      // The rhythm of a current that comes and goes is counted in server time; keep it exact.
      material.uniforms.uClock.value = time % 55440
    },
    dispose: () => (geometry.dispose(), material.dispose()),
  }
}

// Jets of steam across the way: three cards each, thick while they blow.
export function createJets(course) {
  const list = (course.walls ?? []).filter((w) => w.blink)
  if (!list.length) return null
  const parts = []
  list.forEach((w, k) => {
    for (const [dx, turn] of [[-0.25, 0], [0.25, 0], [0, 1]]) {
      const g = new PlaneGeometry(turn ? 2.2 : w.d + 0.8, w.y1 - w.y0)
      if (!turn) g.rotateY(Math.PI / 2)
      g.translate(w.x + dx, (w.y0 + w.y1) / 2, w.z)
      g.deleteAttribute('normal')
      g.setAttribute('aJet', new BufferAttribute(new Float32Array(4).fill(k), 1))
      parts.push(g)
    }
  })
  const geometry = mergeGeometries(parts)
  const on = new Float32Array(16)
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false, side: 2,
    uniforms: { ...air, uTime: { value: 0 }, uOn: { value: on } },
    vertexShader: `attribute float aJet; uniform float uOn[16]; varying float vOn; varying vec2 vUv; varying vec3 vW; varying float vD; varying float vJ;
      void main() { vOn = uOn[int(aJet)]; vJ = aJet; vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 m = viewMatrix * w; vD = -m.z; gl_Position = projectionMatrix * m; }`,
    fragmentShader: `varying float vOn; varying vec2 vUv; varying vec3 vW; varying float vD; varying float vJ; uniform float uTime; ${AIR_GLSL} ${LIGHT_GLSL}
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        vec2 p = vec2(vUv.x * 5.0 + vJ * 7.0, vUv.y * 4.0 - uTime * 7.0);
        float s = noise(p) * 0.6 + noise(p * 2.3) * 0.4;
        float a = vOn * smoothstep(0.15, 0.75, s + 0.35 * (1.0 - vUv.y)) * smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.88, vUv.x) * smoothstep(1.0, 0.55, vUv.y) * 0.75 * smoothstep(0.2, 3.0, vD);
        if (a < 0.01) discard;
        gl_FragColor = vec4(inAir(vec3(0.86, 0.9, 0.9) * min(1.2, hallLight(vW) + 0.1), vW, vD, 0.3), a);
      }`,
  })
  const mesh = new Mesh(geometry, material)
  mesh.name = 'steam'
  mesh.renderOrder = 6
  return {
    mesh,
    list,
    update(dt, time, solids) {
      material.uniforms.uTime.value = time % 3600
      list.forEach((w, k) => {
        if (k > 15) return
        const want = solids && !solids.byId[w.id].off ? 1 : 0
        on[k] += (want - on[k]) * (1 - Math.exp(-(want ? 16 : 6) * dt))
      })
    },
    dispose: () => (geometry.dispose(), material.dispose()),
  }
}
