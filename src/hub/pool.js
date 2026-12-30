// The pool's water, and the worm living in it.
import { Color, Mesh, PlaneGeometry, ShaderMaterial } from 'three'
import { HALL } from '../shared/layout.js'
import { POOL } from './room.js'
import { monsterGeometry, monsterMaterial } from './worm.js'

export function buildPool(scene) {
  const w = POOL.x1 - POOL.x0 - 1.2
  const d = HALL.maxZ - POOL.z0 - 0.5
  const water = new ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uRipples: { value: 1 }, uDeep: { value: new Color('#0c5a68') }, uLight: { value: new Color('#2fb5bd') } },
    vertexShader: 'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 vP; uniform float uTime; uniform float uRipples; uniform vec3 uDeep; uniform vec3 uLight;
      void main() {
        float glow = smoothstep(17.0, 1.0, length(vP * vec2(1.0, 1.6)));
        float c = 0.35;
        if (uRipples > 0.5) {
          // Two drifting nets of light, multiplied: cheap caustics.
          vec2 p = vP * 0.9;
          p += 0.45 * vec2(sin(p.y * 1.3 + uTime * 0.7), cos(p.x * 1.1 - uTime * 0.6));
          float a = abs(sin(p.x * 1.7 + uTime * 0.5) + sin(p.y * 1.9 - uTime * 0.4));
          float b = abs(sin((p.x + p.y) * 1.3 - uTime * 0.6) + sin((p.x - p.y) * 1.5 + uTime * 0.3));
          c = pow(1.0 - min(1.0, min(a, b)), 3.0);
        }
        // Rings spreading from where the monster stands.
        float r = length(vP - vec2(0.0, 0.0));
        c += 0.35 * uRipples * max(0.0, sin(r * 3.2 - uTime * 2.6)) * smoothstep(5.5, 1.4, r);
        gl_FragColor = vec4(mix(uDeep, uLight, glow * 0.65 + c * 0.55), 1.0);
        #include <colorspace_fragment>
      }`,
  })
  const surface = new Mesh(new PlaneGeometry(w, d).rotateX(-Math.PI / 2), water)
  surface.position.set((POOL.x0 + POOL.x1) / 2, POOL.water, (POOL.z0 + HALL.maxZ) / 2 + 0.1)
  scene.add(surface)

  const { mat, time, look } = monsterMaterial()
  const monster = new Mesh(monsterGeometry(), mat)
  monster.position.set((POOL.x0 + POOL.x1) / 2, POOL.water - 0.1, HALL.maxZ - 4)
  monster.rotation.y = Math.PI // looking into the hall
  monster.geometry.boundingSphere.radius += 2
  scene.add(monster)
  return {
    monster: { x: monster.position.x, z: monster.position.z },
    setRipples: (on) => (water.uniforms.uRipples.value = on ? 1 : 0),
    update(dt, t, px, pz) {
      water.uniforms.uTime.value = time.value = t
      // Follows the player with its head, slowly and a bit too intently.
      const yaw = Math.atan2(px - monster.position.x, monster.position.z - pz)
      const want = Math.max(-0.95, Math.min(0.95, -yaw))
      look.value += (want - look.value) * (1 - Math.exp(-1.6 * dt))
    },
  }
}
