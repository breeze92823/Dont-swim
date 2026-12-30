// The air of the place, shared by every material: near things are lit, further ones sink into shade,
// and the fog takes the rest, pale along the horizon and dark toward the ceiling.
// Colours here are what is seen on screen (no colour management), because fog is mixed in last.
import { Vector3, Vector4 } from 'three'

const rgb = (hex) => new Vector3(parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255)

export const FLARES = 4 // how many flares light things at once
export const air = {
  uAmbient: { value: 1 }, // light in this hall besides flares
  uHall: { value: 120 }, // its length: past either end the tunnels keep their own light
  uShine: { value: 0 }, // how much the worm's eyes glow
  uFlare: { value: Array.from({ length: FLARES }, () => new Vector4()) }, // x, y, z, brightness
  uTorch: { value: new Vector4() }, // a flashlight: x, y, z, strength
  uTorchTo: { value: new Vector3(0, 0, -1) },
  uTone: { value: new Vector3(1, 1, 1) }, // the colour of a stage's light
  uLow: { value: rgb('#b4b8b7') },
  uHigh: { value: rgb('#5d6264') },
  uNear: { value: 8 },
  uFar: { value: 88 },
  uDim: { value: 0.5 },
  uGrime: { value: null },
}
// Goggles: how much further one sees under water (not something shaders need to know).
export const sight = { water: 1 }

const PLACE = {
  hall: { low: rgb('#b6bab9'), high: rgb('#54595b'), near: 9, far: 84, dim: 0.46 },
  room: { low: rgb('#a6adae'), high: rgb('#6a7174'), near: 12, far: 78, dim: 0.86 },
  dark: { low: rgb('#0a0d0f'), high: rgb('#040506'), near: 6, far: 60, dim: 0.7 },
  murk: { low: rgb('#02100f'), high: rgb('#041d1c'), near: 0.4, far: 13, dim: 0.8 },
  bank: { low: rgb('#a9afae'), high: rgb('#7d8485'), near: 2, far: 23, dim: 0.7 },
  red: { low: rgb('#3b1413'), high: rgb('#1c0909'), near: 6, far: 70, dim: 0.6 },
  under: { low: rgb('#1d5b60'), high: rgb('#3f8486'), near: 0.4, far: 17, dim: 0.8 },
}
const from = { low: new Vector3(), high: new Vector3() }

// k: 0 in the hall .. 1 in the spawn room. sunk: the eye is under water.
// night 0..1: how dark the hall is; bank: a stage of thick fog.
// red: 0..1 for the halls lit by warning lamps.
export function setAir(k, sunk, night = 0, bank = false, red = 0) {
  let a = sunk ? PLACE.under : bank ? PLACE.bank : PLACE.hall
  if (night > 0) a = blend(a, sunk ? PLACE.murk : PLACE.dark, night)
  if (red > 0 && !sunk) a = blend(a === between ? { ...between, low: between.low.clone(), high: between.high.clone() } : a, PLACE.red, red)
  const b = sunk ? a : PLACE.room
  air.uAmbient.value = 1 - night * 0.955
  air.uShine.value = night
  air.uLow.value.copy(from.low.copy(a.low).lerp(b.low, k))
  air.uHigh.value.copy(from.high.copy(a.high).lerp(b.high, k))
  if (!sunk) {
    const t = air.uTone.value
    from.low.copy(t).lerp(ONE, k * 0.8)
    air.uLow.value.multiply(from.low)
    air.uHigh.value.multiply(from.low)
  }
  air.uNear.value = a.near + (b.near - a.near) * k
  air.uFar.value = (a.far + (b.far - a.far) * k) * (sunk ? sight.water : 1)
  air.uDim.value = a.dim + (b.dim - a.dim) * k
}

const ONE = new Vector3(1, 1, 1)
const between = { low: new Vector3(), high: new Vector3(), near: 0, far: 0, dim: 0 }
function blend(a, b, k) {
  between.low.copy(a.low).lerp(b.low, k)
  between.high.copy(a.high).lerp(b.high, k)
  for (const n of ['near', 'far', 'dim']) between[n] = a[n] + (b[n] - a[n]) * k
  return between
}

// Light at a place: the hall's own, the tunnels', and every flare near it.
export const LIGHT_GLSL = `
  uniform float uAmbient, uHall, uShine; uniform vec3 uTone;
  vec3 toned(vec3 p) { return mix(uTone, vec3(1.0), clamp(smoothstep(-7.0, 1.0, p.z) + smoothstep(-uHall + 9.0, -uHall - 1.0, p.z), 0.0, 1.0)); }
   uniform vec4 uFlare[${FLARES}]; uniform vec4 uTorch; uniform vec3 uTorchTo;
  float hallLight(vec3 p) { return max(uAmbient, max(smoothstep(-7.0, 1.0, p.z), smoothstep(-uHall + 9.0, -uHall - 1.0, p.z))); }
  vec3 flareLight(vec3 p, vec3 n) {
    float s = 0.0;
    for (int i = 0; i < ${FLARES}; i++) {
      if (uFlare[i].w <= 0.0) continue;
      vec3 d = uFlare[i].xyz - p; float l = length(d);
      s += uFlare[i].w * (0.3 + 0.7 * max(dot(n, d / max(l, 0.01)), 0.0)) * smoothstep(26.0, 0.0, l) / (0.6 + l * l * 0.028);
    }
    vec3 t = p - uTorch.xyz; float far = length(t);
    float beam = uTorch.w * smoothstep(0.87, 0.97, dot(t / max(far, 0.01), uTorchTo)) * smoothstep(34.0, 3.0, far);
    return vec3(1.0, 0.13, 0.08) * s + vec3(0.34, 0.33, 0.29) * beam;
  }`

export const AIR_GLSL = `
  uniform vec3 uLow, uHigh; uniform float uNear, uFar, uDim;
  vec3 airColor(vec3 ray) { return mix(uLow, uHigh, smoothstep(0.0, 0.62, ray.y)); }
  vec3 inAir(vec3 color, vec3 world, float depth, float shade) {
    color *= mix(1.0, uDim, smoothstep(2.0, 17.0, depth) * shade);
    return mix(color, airColor(normalize(world - cameraPosition)), smoothstep(uNear, uFar, depth));
  }`

// Puts a built-in material into the air. shade: how much distance darkens it. tiles: also stains it,
// and greens it along the water line.
export function inAir(material, { shade = 1, tiles = false, shine = false, glow = false } = {}) {
  const before = material.onBeforeCompile
  material.onBeforeCompile = (s, r) => {
    before?.call(material, s, r)
    Object.assign(s.uniforms, air)
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWorld;').replace('#include <fog_vertex>', '#include <fog_vertex>\nvWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;')
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWorld;\n${AIR_GLSL}\n${LIGHT_GLSL}\n${tiles ? 'uniform sampler2D uGrime;' : ''}`)
      .replace('#include <fog_fragment>', `gl_FragColor.rgb = inAir(gl_FragColor.rgb, vWorld, vFogDepth, ${shade.toFixed(2)});`)
    if (!glow) {
      s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
        vec3 faceN = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
        outgoingLight = outgoingLight * (toned(vWorld) * hallLight(vWorld) + flareLight(vWorld, faceN) * 3.4) ${shine ? '+ diffuseColor.rgb * uShine * 0.55' : ''};
        #include <opaque_fragment>`)
    }
    if (tiles) {
      s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        vec3 way = abs(cross(dFdx(vWorld), dFdy(vWorld)));
        // Whichever two directions this face lies in.
        vec2 g = way.y > max(way.x, way.z) ? vWorld.xz : way.x > way.z ? vWorld.zy : vWorld.xy;
        vec3 grime = texture2D(uGrime, g * 0.083).rgb;
        diffuseColor.rgb *= mix(vec3(1.0), grime, 0.85);
        if (vWorld.z < 0.02 && vWorld.z > -uHall) {
          // Wet and green where the water reaches.
          float wet = smoothstep(0.42, 0.02, vWorld.y + (grime.r - 0.7) * 0.35);
          diffuseColor.rgb *= mix(vec3(1.0), vec3(0.4, 0.56, 0.48), wet);
        }`)
    }
  }
  material.customProgramCacheKey = () => `air${shade}${tiles}${shine}${glow}${before ? before.toString().length : 0}`
  return material
}
