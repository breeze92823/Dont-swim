// What hangs in the air of a hall: shafts of light under the lamps, and mist lying on the water.
import { AdditiveBlending, BufferAttribute, BufferGeometry, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, PlaneGeometry, ShaderMaterial } from 'three'
import { AIR_GLSL, air } from './air.js'

export function createShafts(stage) {
  const pos = []
  const side = []
  const n = 20
  for (const l of stage.lamps) {
    const top = stage.hall.height - 0.1
    for (const [r0, r1, k] of [[l.r * 0.42, l.r * 0.95, 1], [l.r * 0.2, l.r * 0.5, 0.8]]) {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2
        const b = ((i + 1) / n) * Math.PI * 2
        const P = (t, r, y) => [l.x + Math.cos(t) * r, y, l.z + Math.sin(t) * r * 0.8]
        const q = [[P(a, r0, top), 1], [P(b, r0, top), 1], [P(b, r1, 0), 0], [P(a, r0, top), 1], [P(b, r1, 0), 0], [P(a, r1, 0), 0]]
        for (const [p, v] of q) {
          pos.push(...p)
          side.push(v, k, l.x, l.z)
        }
      }
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('aSide', new BufferAttribute(new Float32Array(side), 4))
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: 2,
    blending: AdditiveBlending,
    uniforms: { ...air, uTime: { value: 0 }, uPower: { value: 0.07 } },
    vertexShader: 'attribute vec4 aSide; varying vec4 vS; varying vec3 vW; varying float vD; void main() { vS = aSide; vW = (modelMatrix * vec4(position, 1.0)).xyz; vS.zw += modelMatrix[3].xz; vec4 m = viewMatrix * vec4(vW, 1.0); vD = -m.z; gl_Position = projectionMatrix * m; }',
    fragmentShader: `varying vec4 vS; varying vec3 vW; varying float vD; uniform float uTime, uPower; ${AIR_GLSL}
      void main() {
        // Thin where the cone is seen edge-on, so it has no outline.
        vec3 out1 = normalize(vec3(vW.x - vS.z, 0.0, (vW.z - vS.w) * 1.4));
        float edge = pow(abs(dot(out1, normalize(vec3(cameraPosition.x - vW.x, 0.0, cameraPosition.z - vW.z)))), 1.6);
        float a = atan(vW.z - vS.w, vW.x - vS.z);
        float rays = 0.7 + 0.3 * sin(a * 5.0 + uTime * 0.11) * sin(a * 9.0 - uTime * 0.07);
        float k = uPower * vS.y * edge * rays * pow(vS.x, 1.5) * smoothstep(0.0, 9.0, vD) * (1.0 - 0.75 * smoothstep(uNear, uFar, vD));
        gl_FragColor = vec4(vec3(0.86, 0.95, 0.93) * k, 1.0);
      }`,
  })
  const mesh = new Mesh(g, material)
  mesh.name = 'light shafts'
  mesh.renderOrder = 4
  mesh.matrixAutoUpdate = false
  return { mesh, update: (t) => (material.uniforms.uTime.value = t % 5000), dispose: () => (g.dispose(), material.dispose()) }
}

const MAX = 34
export function createMist(stage, rand = Math.random) {
  const g = new PlaneGeometry(1, 1)
  const seed = new Float32Array(MAX * 4)
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { ...air, uTime: { value: 0 } },
    // Upright cards that turn toward the eye, fading where they are close, low or at their rim.
    vertexShader: `attribute vec4 aSeed; varying vec2 vUv; varying float vD; varying vec3 vW; varying float vK; uniform float uTime;
      void main() {
        vUv = uv;
        vec3 c = (modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xyz + vec3(sin(uTime * 0.05 + aSeed.x) * 3.5, 0.0, cos(uTime * 0.04 + aSeed.y) * 3.0);
        vec3 to = cameraPosition - c; to.y = 0.0;
        vec3 r = normalize(cross(vec3(0.0, 1.0, 0.0), to));
        vW = c + r * position.x * aSeed.z + vec3(0.0, (position.y + 0.42) * aSeed.w, 0.0);
        vK = 0.75 + 0.25 * sin(uTime * 0.13 + aSeed.x * 3.0);
        vec4 m = viewMatrix * vec4(vW, 1.0); vD = -m.z; gl_Position = projectionMatrix * m;
      }`,
    fragmentShader: `varying vec2 vUv; varying float vD; varying vec3 vW; varying float vK; ${AIR_GLSL}
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float a = smoothstep(1.0, 0.1, length(p * vec2(1.0, 1.05)));
        a *= vK * 0.26 * smoothstep(4.0, 15.0, vD) * smoothstep(-0.02, 0.35, vW.y);
        if (a < 0.004) discard;
        gl_FragColor = vec4(airColor(normalize(vW - cameraPosition)) * 1.03, a);
      }`,
  })
  const mesh = new InstancedMesh(g, material, MAX)
  const m = new Matrix4()
  const { half, length } = stage.hall
  for (let i = 0; i < MAX; i++) {
    m.setPosition((rand() * 2 - 1) * (half - 5), 0, -8 - rand() * (length - 14))
    mesh.setMatrixAt(i, m)
    seed.set([rand() * 6.3, rand() * 6.3, 13 + rand() * 15, 1.7 + rand() * 1.9], i * 4)
  }
  g.setAttribute('aSeed', new InstancedBufferAttribute(seed, 4))
  mesh.name = 'mist'
  mesh.frustumCulled = false
  mesh.renderOrder = 5
  return {
    mesh,
    setAmount: (v) => (mesh.count = Math.round(MAX * v)),
    update: (t) => (material.uniforms.uTime.value = t % 5000),
    dispose: () => (mesh.dispose(), g.dispose(), material.dispose()),
  }
}
