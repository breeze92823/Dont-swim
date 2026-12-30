// The water: dark, slow and a little oily. Nearly flat views show the pale fog and the ceiling lamps
// lying on it, steep ones the depth. On High it also mirrors the hall for real.
import { Mesh, PlaneGeometry, Color, ShaderMaterial, SRGBColorSpace, UniformsUtils, UnsignedByteType, Vector3 } from 'three'
import { Reflector } from 'three/examples/jsm/objects/Reflector.js'
import { AIR_GLSL, LIGHT_GLSL, air } from './air.js'

const vertexShader = `
  uniform mat4 textureMatrix; varying vec4 vMirror; varying vec3 vP; varying float vD;
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    vP = w.xyz;
    vec4 m = viewMatrix * w;
    vD = -m.z;
    vMirror = textureMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * m;
  }`
const LAMPS = 8
const fragment = (mirror) => `
  varying vec4 vMirror; varying vec3 vP; varying float vD;
  uniform float uTime, uRipples; uniform vec3 uDeep, uShallow; uniform sampler2D tDiffuse;
  ${AIR_GLSL}
  ${LIGHT_GLSL}
  uniform vec2 uOrigin; uniform vec3 uLamps[${LAMPS}]; uniform float uTop;
  // Slow waves from a few directions; returns their slope, and their height through h.
  vec2 swell(vec2 p, out float h) {
    vec2 s = vec2(0.0); h = 0.0;
    vec2 q = p + 0.8 * vec2(sin(p.y * 0.21 + uTime * 0.1), cos(p.x * 0.17 - uTime * 0.08));
    float a;
    a = dot(q, vec2(0.62, 0.38)) + uTime * 0.55; h += sin(a); s += vec2(0.62, 0.38) * cos(a);
    a = dot(q, vec2(-0.45, 0.94)) + uTime * 0.73; h += 0.7 * sin(a); s += 0.7 * vec2(-0.45, 0.94) * cos(a);
    a = dot(q, vec2(1.37, -0.81)) - uTime * 0.9; h += 0.35 * sin(a); s += 0.35 * vec2(1.37, -0.81) * cos(a);
    if (uRipples > 0.5) {
      a = dot(q, vec2(-2.3, -1.9)) + uTime * 1.3; h += 0.14 * sin(a); s += 0.14 * vec2(-2.3, -1.9) * cos(a);
      a = dot(q, vec2(2.1, 3.4)) - uTime * 1.6; h += 0.1 * sin(a); s += 0.1 * vec2(2.1, 3.4) * cos(a);
    }
    return s;
  }
  void main() {
    float h;
    vec2 slope = swell(vP.xz, h) * 0.034 * smoothstep(60.0, 3.0, vD);
    vec3 n = normalize(vec3(-slope.x, 1.0, -slope.y));
    vec3 ray = normalize(vP - cameraPosition);
    bool below = ray.y > 0.0;
    if (below) n = -n;
    float facing = clamp(dot(-ray, n), 0.0, 1.0);
    float rim = 0.03 + 0.97 * pow(1.0 - facing, 5.0);
    vec3 r = reflect(ray, n);
    // What it mirrors: the air, and the lamps where the reflected ray meets the ceiling.
    vec3 sky = airColor(vec3(r.x, abs(r.y), r.z)) * 0.92;
    ${mirror ? 'if (!below) { vec2 m = vMirror.xy / vMirror.w + slope * vec2(0.05, 0.09) * min(1.0, 9.0 / vD); sky = texture2D(tDiffuse, m).rgb; }' : `if (r.y > 0.02 && uAmbient > 0.1) { vec2 c = vP.xz - uOrigin + r.xz * (uTop / r.y); float l = 0.0; for (int i = 0; i < ${LAMPS}; i++) { if (uLamps[i].z <= 0.0) break; vec2 q = (c - uLamps[i].xy) / uLamps[i].z; l += exp(-dot(q, q)); } sky += vec3(0.42, 0.46, 0.45) * l * uAmbient; }`}
    vec3 body = mix(uDeep, uShallow, 0.35 + 0.07 * h + 0.25 * smoothstep(30.0, 2.0, vD));
    body *= 0.12 + 0.88 * hallLight(vec3(vP.x, vP.y, vP.z));
    // Flares on the water: a red sheen near them, and their own image drawn out toward the eye.
    vec3 red = flareLight(vP, vec3(0.0, 1.0, 0.0));
    float spark = 0.0;
    for (int i = 0; i < 4; i++) if (uFlare[i].w > 0.0) { vec3 d = uFlare[i].xyz - vP; float l = length(d); spark += uFlare[i].w * pow(max(dot(r, d / l), 0.0), 60.0) * smoothstep(40.0, 2.0, l); }
    body += red * 0.24; sky += vec3(1.0, 0.36, 0.2) * spark;
    vec3 col = mix(body, sky, below ? 0.12 + 0.5 * rim : clamp(rim * 1.05, 0.0, 0.94));
    float f = smoothstep(uNear, uFar, vD);
    col = mix(col, airColor(ray), f);
    float a = below ? 0.75 : mix(0.8, 1.0, clamp(rim * 1.4 + f, 0.0, 1.0));
    gl_FragColor = vec4(col, a);
  }`

export function createWater(stage) {
  const hall = stage.hall
  const own = { uTime: { value: 0 }, uRipples: { value: 1 }, uDeep: { value: new Color().setRGB(0.035, 0.16, 0.18) }, uShallow: { value: new Color().setRGB(0.12, 0.35, 0.36) } }
  const settings = { transparent: true, side: 2, depthWrite: false }
  const place = (mesh, name) => {
    mesh.rotation.x = -Math.PI / 2
    mesh.position.set(0, 0, -hall.length / 2)
    mesh.name = name
    mesh.renderOrder = 2
    return mesh
  }
  const origin = { value: { x: 0, y: 0 } }
  own.uOrigin = origin
  own.uTop = { value: hall.height }
  own.uLamps = { value: Array.from({ length: LAMPS }, (_, i) => new Vector3(stage.lamps[i]?.x ?? 0, stage.lamps[i]?.z ?? 0, (stage.lamps[i]?.r ?? 0) * 1.1)) }
  const geometry = new PlaneGeometry(hall.half * 2, hall.length)
  const plain = place(new Mesh(geometry, new ShaderMaterial({ ...settings, vertexShader, fragmentShader: fragment(false), uniforms: { ...own, ...air, tDiffuse: { value: null }, textureMatrix: { value: null } } })), 'water')
  plain.material.vertexShader = vertexShader.replace('uniform mat4 textureMatrix; ', '').replace('textureMatrix * vec4(position, 1.0)', 'vec4(0.0)')
  let mirror = null
  const group = [plain]

  return {
    meshes: group,
    // On High and Ultra: a second look at the scene from below, half as sharp.
    // hide: things drawn on the surface itself.
    setMirror(scene, on, hide = []) {
      if (on && !mirror) {
        const shader = { name: 'water mirror', uniforms: UniformsUtils.clone({ color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null } }), vertexShader, fragmentShader: fragment(true) }
        mirror = place(new Reflector(geometry, { shader, textureWidth: 640, textureHeight: 360, clipBias: 0.01, multisample: 0 }), 'water mirror')
        Object.assign(mirror.material, settings)
        // Drawn exactly as on the screen, so it needs no second set of shader programs.
        const target = mirror.getRenderTarget()
        target.isXRRenderTarget = true
        Object.assign(target.texture, { colorSpace: SRGBColorSpace, internalFormat: 'RGBA8', type: UnsignedByteType })
        // The same uniform objects as everything else, so they stay in step.
        Object.assign(mirror.material.uniforms, own, air)
        const look = mirror.onBeforeRender
        mirror.onBeforeRender = (...a) => {
          for (const o of hide) o.visible = false
          look.apply(mirror, a)
          for (const o of hide) o.visible = true
        }
        scene.add(mirror)
      }
      if (mirror) mirror.visible = on
      plain.visible = !on || !mirror
    },
    get mirrored() {
      return !!mirror?.visible
    },
    // y: the level; x, z: where this hall's own origin lies now.
    place(y, x, z) {
      for (const m of mirror ? [plain, mirror] : [plain]) m.position.y = y
      origin.value.x = x
      origin.value.y = z
    },
    setRipples: (on) => (own.uRipples.value = on ? 1 : 0),
    update: (time) => (own.uTime.value = time % 2000),
    dispose() {
      geometry.dispose()
      plain.material.dispose()
      mirror?.dispose()
    },
  }
}
