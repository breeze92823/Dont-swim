// Puts the place together: the spawn room, and courses (a tunnel and the hall behind it) one after
// another. Everything static is merged by material, with its light already in the vertices. A course
// is built a slice at a time while the one before it is being played, so there is never a wait.
import { AdditiveBlending, BufferAttribute, Color, CylinderGeometry, DirectionalLight, Fog, Group, HemisphereLight, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, Path, PlaneGeometry, Scene, Shape, ShapeGeometry, SphereGeometry, TorusGeometry, Vector2 } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { SPOTS, TUNNEL as T } from '../../shared/game/place.js'
import { BOTTOM, DECK } from '../../shared/game/tuning.js'
import { air, inAir, setAir } from './air.js'
import { createFlows, createJets } from './flows.js'
import { createMist, createShafts } from './haze.js'
import { createKeeper } from './keeper.js'
import { Panels } from './mesh.js'
import { PER, TILE, arrows, concrete, grime, noSwimming, planks, rust, softDisc, tiles } from './paint.js'
import { createRipples } from './ripples.js'
import { buildSpawnRoom, buildTunnel, roomLight, tunnelLight, vault } from './rooms.js'
import { signsTexture } from './signs.js'
import { drawDrums, drawValve } from './signs.js'
import { createWater } from './water.js'

const plainTone = [1, 1, 1]
const mix = (a, b, t) => a + (b - a) * t
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v)

function hallLight(stage) {
  const { exit, length, height } = stage.hall
  const lamps = stage.dark ? [] : stage.lamps
  return (x, y, z, nx, ny, nz, out) => {
    let k = ny > 0.5 ? 0.24 : ny < -0.5 ? 0.13 : 0.17 + nx * 0.02 + nz * 0.02
    // Pools under the lamps
    for (const l of lamps) k += (ny > 0.5 ? 0.17 : 0.09) * Math.exp(-((x - l.x) ** 2 + (z - l.z) ** 2 * 1.3) / 240)
    // Light falling out of the two tunnels
    k += 0.42 * Math.exp(-((x * x) / 40 + (z * z) / 60 + Math.max(0, y - 2) ** 2 / 30))
    k += 0.5 * Math.exp(-((x - exit.x) ** 2 / 46 + (z + length) ** 2 / 90 + Math.max(0, y - 3) ** 2 / 30))
    if (y < 0) k *= mix(1, 0.3, clamp01(-y / 4))
    if (y > 8) k *= mix(1, 0.62, clamp01((y - 8) / (height - 8)))
    out[0] = k * 0.95
    out[1] = k
    out[2] = k * 0.99
  }
}
const evenly = (x, y, z, nx, ny, nz, out) => (out[0] = out[1] = out[2] = 0.52 + ny * 0.24 - Math.abs(nz) * 0.08)
const shining = (x, y, z, nx, ny, nz, out) => (out[0] = out[1] = out[2] = 1)

function archPath(P, x, half, wall, top) {
  const p = new P()
  p.moveTo(x - half, DECK)
  p.lineTo(x - half, wall)
  p.absellipse(x, wall, half, top - wall, Math.PI, 0, true)
  p.lineTo(x + half, DECK)
  p.lineTo(x - half, DECK)
  return p
}

// A wall across the hall at z, facing nz, with an arch cut out; in columns, so it can carry light.
function endWall(p, hall, z, nz, a) {
  const { half, height } = hall
  const face = (x0, x1, y0, y1) => x1 > x0 && y1 > y0 && p.panel([x0, y0, z], [1, 0, 0], [0, 1, 0], [0, 0, nz], x1 - x0, y1 - y0, '#ffffff', 2)
  face(-half, a.x - a.half, BOTTOM, height)
  face(a.x + a.half, half, BOTTOM, height)
  face(a.x - a.half, a.x + a.half, BOTTOM, DECK)
  face(a.x - a.half, a.x + a.half, a.height, height)
  // Between the arch and the square round it
  const s = new Shape([new Vector2(a.x - a.half, a.wall), new Vector2(a.x + a.half, a.wall), new Vector2(a.x + a.half, a.height), new Vector2(a.x - a.half, a.height)])
  const h = new Path()
  h.absellipse(a.x, a.wall, a.half - 0.001, a.height - a.wall - 0.001, 0, Math.PI, false)
  s.holes.push(h)
  const g = new ShapeGeometry(s, 16)
  const at = g.attributes.position
  const from = p.count
  for (let i = 0; i < at.count; i++) p.auto(at.getX(i), at.getY(i), z, 0, 0, nz, '#ffffff')
  const ix = g.index.array
  for (let i = 0; i < ix.length; i += 3) p.idx.push(from + ix[i], from + ix[i + (nz > 0 ? 1 : 2)], from + ix[i + (nz > 0 ? 2 : 1)])
  g.dispose()
}

// Textures, materials and the parts there is one of: shared by every course.
export function createWorld() {
  const scene = new Scene()
  // For the few materials that are not ours (the avatar's); everything else breathes air.js.
  const fog = (scene.fog = new Fog('#b6bab9', 8, 88))
  scene.background = new Color('#b6bab9')
  const sky = new HemisphereLight('#ffffff', '#59656a', 1.55)
  const key = new DirectionalLight('#f0faff', 1)
  key.position.set(-0.4, 1, 0.5)
  scene.add(sky, key)

  const S = 1 / (TILE * PER)
  const tex = { tile: tiles(), grime: grime(), concrete: concrete(), rust: rust(), wood: planks(), arrow: arrows(), bright: arrows('160,255,214'), sign: noSwimming(), disc: softDisc(), signs: signsTexture() }
  air.uGrime.value = tex.grime
  const basic = (o, how) => inAir(new MeshBasicMaterial(o), how)
  const mat = {
    tile: basic({ map: tex.tile, vertexColors: true }, { tiles: true }),
    concrete: basic({ map: tex.concrete, vertexColors: true }),
    rust: basic({ map: tex.rust, vertexColors: true }),
    wood: basic({ map: tex.wood, vertexColors: true }),
    plain: basic({ vertexColors: true }),
    signs: basic({ map: tex.signs, vertexColors: true, alphaTest: 0.4 }),
    glow: new MeshBasicMaterial({ vertexColors: true, fog: false }),
    halo: new MeshBasicMaterial({ map: tex.disc, transparent: true, depthWrite: false, blending: AdditiveBlending, fog: false, vertexColors: true }),
    lamps: basic({ map: tex.disc, transparent: true, depthWrite: false, blending: AdditiveBlending, vertexColors: true }, { shade: 0 }),
    arrow: basic({ map: tex.arrow, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
    bright: basic({ map: tex.bright, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, opacity: 0.5 }, { shade: 0, glow: true }),
    sign: basic({ map: tex.sign, transparent: true, alphaTest: 0.5 }),
    exit: new MeshBasicMaterial({ color: '#e2f7ef', transparent: true, fog: false, opacity: 0.6 }),
  }
  const still = (parent, geometry, material, name, order = 0) => {
    const m = new Mesh(geometry, material)
    m.name = name
    m.matrixAutoUpdate = false
    m.renderOrder = order
    parent.add(m)
    return m
  }
  const merge = (list) => {
    const g = list.length > 1 ? mergeGeometries(list) : list[0]
    if (list.length > 1) for (const x of list) x.dispose()
    return g
  }
  const freed = (group) => {
    group.removeFromParent()
    group.traverse((o) => o.geometry?.dispose())
  }

  // --- The spawn room, and the tunnel's furniture, made once ---
  const lit = () => new Panels(evenly, 1)
  const room = new Group()
  room.name = 'spawn room'
  {
    const p = {
      concrete: new Panels(roomLight, 1 / 4.4), rust: new Panels(roomLight, 1 / 1.7), steel: new Panels((...a) => {
        roomLight(...a)
        for (let i = 0; i < 3; i++) a[6][i] = a[6][i] * 0.95 + 0.012
      }, 1 / 3), wood: new Panels(roomLight, 1), roomTile: new Panels(roomLight, S), sign: new Panels((...a) => {
        roomLight(...a)
        for (let i = 0; i < 3; i++) a[6][i] = a[6][i] * 1.7 + 0.12
      }, 1), glow: new Panels(shining, 1),
    }
    buildSpawnRoom(p)
    still(room, p.concrete.geometry(), mat.concrete, 'concrete')
    still(room, p.steel.geometry(), mat.plain, 'iron')
    still(room, p.roomTile.geometry(), mat.tile, 'tiles')
    still(room, p.rust.geometry(), mat.rust, 'pipes')
    still(room, p.wood.geometry(), mat.wood, 'hoses')
    still(room, p.sign.geometry(), mat.signs, 'signs')
    still(room, p.glow.geometry(), mat.glow, 'lights')
    const halos = [[0, 7.7, 25.6 + 0.62, 2.6, '#ff2a1c', 0.26], [1.5, 9, 38, 3.4, '#ffe9b8', 0.16]].map(([x, y, z, s, c, k]) => {
      const g = new PlaneGeometry(s, s)
      const col = new Color(c).multiplyScalar(k)
      g.setAttribute('color', new BufferAttribute(new Float32Array(Array.from({ length: 4 }, () => [col.r, col.g, col.b]).flat()), 3))
      g.deleteAttribute('normal')
      return g.translate(x, y, z)
    })
    still(room, merge(halos), mat.halo, 'halos', 4)
    scene.add(room)
  }
  const keeper = createKeeper(scene, mat.plain)
  // The parts of a tunnel that are the same everywhere; every course hangs up its own copy.
  const kit = (() => {
    const p = { tile: new Panels(tunnelLight, S), lit: lit(), sign: new Panels(evenly, 1) }
    buildTunnel(p)
    const gate = lit()
    for (let i = 0; i < 13; i++) gate.post(-4.2 + i * 0.7, 0, [[0, 0.07], [6.6, 0.07]], 6, '#5d686c')
    for (const y of [0.5, 3.2, 6]) gate.box(-4.6, 4.6, y, y + 0.22, -0.12, 0.12, '#4a5458', 'xXyYzZ', 3)
    const shutter = new Panels(tunnelLight, S)
    for (let i = 0; i < 12; i++) shutter.box(-T.half, T.half, i * 0.6, i * 0.6 + 0.55, -0.12, 0.12 - (i % 2) * 0.05, i % 2 ? '#9aa4a6' : '#b9c2c4', 'yYzZ', 2)
    return { tile: p.tile.geometry(), lit: p.lit.geometry(), sign: p.sign.geometry(), gate: gate.geometry(), shutter: shutter.geometry() }
  })()
  const kept = new Set(Object.values(kit))

  // One hidden scrap of every material, so all of them are compiled while loading.
  const warm = new Group()
  for (const k in mat) {
    const g = new PlaneGeometry(0.01, 0.01)
    g.setAttribute('color', new BufferAttribute(new Float32Array(12), 3))
    warm.add(new Mesh(g, mat[k]))
  }
  warm.visible = false
  scene.add(warm)

  let quality = { preset: { particles: 1, water: true }, high: false }
  const courses = new Set()

  // Builds one course; yields between slices. The result is in `return`.
  function* build(course) {
    const group = new Group()
    group.name = `course ${course.key}`
    const H = course.hall
    const { half, length: L } = H
    const hall = new Panels(hallLight(course), S)
    hall.panel([-half, BOTTOM, -L], [0, 0, 1], [0, 1, 0], [1, 0, 0], L, H.height - BOTTOM, '#ffffff', 4)
    hall.panel([half, BOTTOM, -L], [0, 0, 1], [0, 1, 0], [-1, 0, 0], L, H.height - BOTTOM, '#ffffff', 4)
    yield
    hall.panel([-half, H.height, -L], [1, 0, 0], [0, 0, 1], [0, -1, 0], half * 2, L, '#ffffff', 5)
    hall.panel([-half, BOTTOM, -L], [1, 0, 0], [0, 0, 1], [0, 1, 0], half * 2, L, '#8fb3b0', 7)
    yield
    let n = 0
    for (const p of course.platforms) {
      if (p.move || p.sink || p.snap || p.pipe) continue
      const top = p.y ?? DECK
      if (p.vent) continue // drawn with the iron
      hall.box(p.x - p.w / 2, p.x + p.w / 2, p.thin ? top - (p.thick ?? 1.1) : BOTTOM, top, p.z - p.d / 2, p.z + p.d / 2, p.tint ?? '#ffffff', p.thin ? 'xXyYzZ' : 'xXYzZ')
      if (++n % 8 === 0) yield
    }
    yield
    for (const w of course.walls ?? []) {
      if (w.blink) continue
      hall.box(w.x - w.w / 2, w.x + w.w / 2, w.y0 ?? BOTTOM, w.y1 ?? H.height, w.z - w.d / 2, w.z + w.d / 2, '#ffffff', (w.y0 ?? BOTTOM) > BOTTOM ? 'xXyYzZ' : (w.y1 ?? H.height) < H.height ? 'xXYzZ' : 'xXzZ', w.y1 ? 2.6 : 3)
      if (++n % 6 === 0) yield
    }
    for (const c of course.columns) {
      if (c.square) hall.box(c.x - c.square / 2, c.x + c.square / 2, BOTTOM, H.height, c.z - c.square / 2, c.z + c.square / 2, '#ffffff', 'xXzZ', 3)
      else {
        const r = c.r
        hall.post(c.x, c.z, [[BOTTOM, r * 1.8], [-1.5, r * 1.68], [0, r * 1.55], [0.8, r * 1.42], [1.8, r * 1.27], [3, r * 1.14], [4.6, r * 1.05], [7, r], [14, r * 0.97], [H.height, r * 1.02]], 24)
      }
    }
    yield
    const E = H.exit
    endWall(hall, H, 0, -1, { x: 0, half: T.half, wall: T.wall, height: T.height })
    endWall(hall, H, -L, 1, E)
    yield
    still(group, hall.geometry(), mat.tile, 'hall')
    yield
    // Old iron: pipes to walk on, grates that blow, bells on posts
    const old = course.platforms.filter((p) => p.pipe)
    if (old.length) {
      const pipe = new Panels(hallLight(course), 1 / 1.7)
      for (const p of old) {
        const y = p.y - 0.42
        const z = [p.z - p.d / 2, p.z + p.d / 2]
        pipe.pipe([[p.x, y, z[0]], [p.x, y, z[1]]], 0.44, '#ffffff', 12)
        for (const [e, s] of [[z[0], -1], [z[1], 1]]) pipe.shape(new CylinderGeometry(0.44, 0.44, 0.04, 12), [p.x, y, e], '#8d7466', { rot: [(s * Math.PI) / 2, 0, 0] })
        for (const e of [z[0] + 0.15, z[1] - 0.4, p.z]) pipe.pipe([[p.x, y, e], [p.x, y, e + 0.25]], 0.55, '#c9b7a8', 12)
        for (const e of [z[0] + 0.7, z[1] - 0.7]) pipe.post(p.x, e, [[BOTTOM, 0.16], [y - 0.3, 0.16]], 7, '#b8a89c')
      }
      still(group, pipe.geometry(), mat.rust, 'pipes')
      yield
    }
    const iron = new Panels(hallLight(course), 1)
    for (const p of course.platforms) {
      if (!p.vent) continue
      iron.box(p.x - p.w / 2, p.x + p.w / 2, p.y - 0.12, p.y - 0.02, p.z - p.d / 2, p.z + p.d / 2, '#20282b', 'xXYzZ', 3)
      for (let i = 0; i < 6; i++) iron.box(p.x - p.w / 2 + 0.08 + i * 0.4, p.x - p.w / 2 + 0.24 + i * 0.4, p.y - 0.02, p.y + 0.02, p.z - p.d / 2, p.z + p.d / 2, '#a3aeb2', 'xXYzZ', 3)
    }
    for (const b of course.bells ?? []) {
      iron.post(b.x, b.z, [[b.y, 0.06], [b.y + 2.5, 0.05]], 6, '#6d787c')
      iron.box(b.x - 0.05, b.x + 0.05, b.y + 2.42, b.y + 2.52, b.z - 0.5, b.z + 0.1, '#6d787c', 'xXyYzZ', 3)
      iron.post(b.x, b.z - 0.42, [[b.y + 1.95, 0.26], [b.y + 2.05, 0.19], [b.y + 2.3, 0.13], [b.y + 2.4, 0.02]], 10, '#e6b84f')
    }
    for (const v of course.valves ?? []) iron.box(v.x - 0.28, v.x + 0.28, DECK, DECK + 0.85, v.z - 0.28, v.z + 0.28, '#6b777b', 'xXYzZ', 1)
    if (iron.count) still(group, iron.geometry(), mat.plain, 'iron')
    // Valve wheels turn; eggs break.
    const wheels = (course.valves ?? []).map((v) => {
      const p = lit()
      p.shape(new TorusGeometry(0.52, 0.07, 7, 20), [0, 0, 0], '#d23b28', { rot: [Math.PI / 2, 0, 0] })
      for (let i = 0; i < 3; i++) p.shape(new CylinderGeometry(0.04, 0.04, 1, 6), [0, 0, 0], '#b8301f', { rot: [0, (i * Math.PI) / 3, Math.PI / 2] })
      const m = p.mesh(mat.plain, 'wheel')
      m.matrixAutoUpdate = true
      m.position.set(v.x, DECK + 1, v.z)
      group.add(m)
      return m
    })
    // The wheels that open the way out, on a post with a lamp: red, then green. As many as can be
    // needed; where they stand is only known once the run has begun.
    const locks = []
    let bars = null
    let barsUp = 0
    if (course.locks) {
      const post = lit()
      post.post(0, 0, [[0, 0.2], [0.85, 0.16]], 8, '#6b777b')
      post.post(-0.62, 0, [[0, 0.05], [2.7, 0.04]], 6, '#6b777b')
      const rim = lit()
      rim.shape(new TorusGeometry(0.5, 0.075, 7, 20), [0, 0, 0], '#e8a51c', { rot: [Math.PI / 2, 0, 0] })
      for (let i = 0; i < 3; i++) rim.shape(new CylinderGeometry(0.04, 0.04, 1, 6), [0, 0, 0], '#b97d10', { rot: [0, (i * Math.PI) / 3, Math.PI / 2] })
      const bulb = (color) => {
        const p = new Panels(shining, 1)
        p.shape(new SphereGeometry(0.17, 8, 6), [-0.62, 2.8, 0], color)
        return p.geometry()
      }
      const shapes = { post: post.geometry(), rim: rim.geometry(), red: bulb('#ff2a18'), green: bulb('#46f07a') }
      const most = course.locks.slots.length * (course.locks.together ? course.routes.length : 1)
      for (let i = 0; i < most; i++) {
        const g = new Group()
        const wheel = new Mesh(shapes.rim, mat.plain)
        wheel.position.y = 1
        const red = new Mesh(shapes.red, mat.glow)
        const green = new Mesh(shapes.green, mat.glow)
        g.add(new Mesh(shapes.post, mat.plain), wheel, red, green)
        g.visible = false
        group.add(g)
        locks.push({ g, wheel, red, green })
      }
      const b = lit()
      for (let x = -E.half + 0.35; x < E.half; x += 0.7) b.post(x, 0, [[0, 0.075], [E.height, 0.075]], 6, '#5d686c')
      for (const y of [0.5, 3.2, 6]) b.box(-E.half, E.half, y, y + 0.22, -0.12, 0.12, '#4a5458', 'xXyYzZ', 3)
      bars = new Mesh(b.geometry(), mat.plain)
      bars.name = 'bars'
      bars.position.set(E.x, DECK, -L - 0.3)
      group.add(bars)
    }
    let eggs = null
    if (course.eggs?.length) {
      const p = new Panels((x, y, z, nx, ny, nz, out) => {
        const k = 0.5 + 0.28 * ny + 0.08 * nx
        out[0] = k * (0.82 + 0.18 * Math.sin(x * 31 + y * 17))
        out[1] = k * 0.72
        out[2] = k * 0.74
      }, 1)
      p.shape(new SphereGeometry(0.42, 9, 7).scale(1, 1.3, 1), [0, 0.48, 0], '#f3c9cf')
      eggs = new InstancedMesh(p.geometry(), mat.plain, course.eggs.length)
      eggs.name = 'eggs'
      eggs.frustumCulled = false
      group.add(eggs)
    }
    yield
    // The tunnel that leads in
    still(group, kit.tile, mat.tile, 'tunnel')
    still(group, kit.lit, mat.plain, 'counter and chest')
    still(group, kit.sign, mat.signs, 'marks')
    const gate = new Mesh(kit.gate, mat.plain)
    gate.position.set(0, DECK, 1.2)
    gate.visible = false
    const shutter = new Mesh(kit.shutter, mat.tile)
    shutter.position.set(0, T.height + 1, 24.5)
    shutter.visible = false
    group.add(gate, shutter)
    const plate = new Mesh(new PlaneGeometry(1.5, 1.5), mat.sign)
    plate.position.set(-3.4, 3.5, -8.12)
    group.add(plate)
    // The exit glows through the fog: the one thing that is always worth walking toward.
    const exitShape = new ShapeGeometry(archPath(Shape, E.x, E.half, E.wall, E.height), 16)
    exitShape.translate(0, 0, -L - 0.4)
    const exit = still(group, exitShape, mat.exit.clone(), 'exit', 1)
    yield
    // Paint on the floor
    const painted = [...course.arrows, { x: -0.3, z: 7.6, yaw: 0, dashed: true }].map((a) => {
      const g = new PlaneGeometry(2.4, a.dashed ? 4 : 2.8).rotateX(-Math.PI / 2).rotateY(a.yaw)
      g.translate(a.x, (a.y ?? DECK) + 0.012, a.z)
      const uv = g.attributes.uv
      for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 0.5 + (a.dashed ? 0.5 : 0))
      return g
    })
    const over = new PlaneGeometry(2.6, 3).rotateZ(Math.PI)
    over.translate(E.x, E.height + 2.4, -L + 0.03)
    for (let i = 0; i < 4; i++) over.attributes.uv.setX(i, over.attributes.uv.getX(i) * 0.5)
    painted.push(over)
    still(group, merge(painted), course.dark ? mat.bright : mat.arrow, 'arrows')
    yield
    if (!course.dark) {
      const discs = course.lamps.map((l) => {
        const g = new PlaneGeometry(l.r * 2.2, l.r * 1.7).rotateX(Math.PI / 2).translate(l.x, H.height - 0.05, l.z)
        g.setAttribute('color', new BufferAttribute(new Float32Array(12).fill(0.2), 3))
        g.deleteAttribute('normal')
        return g
      })
      if (discs.length) still(group, merge(discs), mat.lamps, 'ceiling lamps')
    }
    // Floors that move, sink or snap: drawn on their own, all with one wood and one tile material
    const loose = []
    for (const q of course.platforms) {
      if (!(q.move || q.sink || q.snap)) continue
      const deep = q.move || q.thin ? q.thick ?? 1.1 : DECK - BOTTOM
      const b = new Panels((x, y, z, nx, ny, nz, out) => (out[0] = out[1] = out[2] = (0.3 + ny * 0.12) * (y < -0.55 ? 0.4 : 1)), q.wood || q.snap ? 0.5 : S)
      b.box(-q.w / 2, q.w / 2, -deep, 0, -q.d / 2, q.d / 2, q.tint ?? '#ffffff', 'xXYzZ', 1.5)
      const m = new Mesh(b.geometry(), q.wood || q.snap ? mat.wood : mat.tile)
      m.name = q.id
      group.add(m)
      loose.push({ m, id: q.id, snap: q.snap })
      yield
    }
    const water = createWater(course)
    group.add(...water.meshes)
    const shafts = course.dark ? null : createShafts(course)
    const mist = createMist(course)
    group.add(mist.mesh)
    if (shafts) group.add(shafts.mesh)
    const flows = createFlows(course)
    if (flows) group.add(flows.mesh)
    const jets = createJets(course)
    if (jets) group.add(jets.mesh)
    yield
    const held = new Map()
    const eggAt = new Matrix4()
    const c = {
      course, group, water, loose, gate, shutter, exit,
      x: 0, z: 0, // where its own origin lies now
      down: 0, // the shutter, 0 open .. 1 shut
      playing: false, // only the course being played mirrors itself in its water
      play() {
        c.playing = true
        group.visible = true
        c.setQuality()
      },
      shift(x, z) {
        c.x = x
        c.z = z
        group.position.set(x, 0, z)
      },
      setQuality() {
        const { preset, high } = quality
        water.setRipples(preset.water)
        water.setMirror(group, high && c.playing, [mist.mesh, shafts?.mesh, flows?.mesh, jets?.mesh].filter(Boolean))
        mist.setAmount(preset.particles)
        mist.mesh.visible = preset.particles > 0.4
      },
      // solids: only the course being played moves
      update(dt, time, solids, sunk, eye, dyn) {
        if (dyn) {
          locks.forEach((l, i) => {
            const w = dyn.wheels[i]
            l.g.visible = !!w
            if (!w) return
            const on = dyn.open[w.k]
            l.g.position.set(w.x, w.y, w.z)
            l.red.visible = !on
            l.green.visible = !!on
            if (dyn.working === i && !on) l.wheel.rotation.y += dt * 3 // somebody is at it
            else l.wheel.rotation.y += ((on ? 9 : 0) - l.wheel.rotation.y) * (1 - Math.exp(-4 * dt))
          })
          if (bars) {
            barsUp = Math.max(0, Math.min(1, barsUp + (dyn.left ? -dt * 3 : dt / 1.6)))
            bars.position.y = DECK + barsUp * barsUp * (E.height + 0.6)
            bars.visible = barsUp < 1
          }
          wheels.forEach((w, i) => (w.rotation.y += ((dyn.valves[i]?.turned ? 5.2 : 0) - w.rotation.y) * (1 - Math.exp(-3 * dt))))
          if (eggs) {
            course.eggs.forEach((e, i) => {
              const k = dyn.eggs[i]?.broken ? 0 : 1 + 0.03 * Math.sin(time * 2.2 + i * 1.7)
              eggs.setMatrixAt(i, eggAt.makeScale(k, k * (2 - k), k).setPosition(e.x, e.y ?? DECK, e.z))
            })
            eggs.instanceMatrix.needsUpdate = true
          }
          for (const f of dyn.floors) if (f.p.snap) held.set(f.p.id, f.held)
        }
        if (solids) {
          for (const r of loose) {
            const b = solids.byId[r.id]
            r.m.visible = !b.off
            const h = r.snap ? held.get(r.id) ?? 0 : 0
            r.m.position.set((b.x0 + b.x1) / 2 + (h ? Math.sin(time * 60) * h * 0.05 : 0), b.y1 - h * 0.08, (b.z0 + b.z1) / 2)
            r.m.rotation.z = h ? Math.sin(time * 47) * h * 0.02 : 0
          }
        }
        const level = solids?.water.y ?? course.water?.start ?? 0
        water.place(level, c.x, c.z)
        flows?.update(time, level)
        jets?.update(dt, time, solids)
        water.update(time)
        shafts?.update(time)
        if (shafts) shafts.mesh.visible = !sunk
        mist.update(time)
        const d = Math.hypot(eye.x - c.x - E.x, eye.z - c.z + L)
        exit.material.opacity = sunk ? 0 : mix(0.5, 0.72, clamp01(d / 60)) * clamp01((d - 5) / 9) * (course.dark ? 0.8 : 1)
        if (shutter.visible) {
          c.down = Math.min(1, c.down + dt * 2.4)
          shutter.position.y = DECK + (1 - c.down * c.down) * (T.height + 0.5)
        }
      },
      dispose() {
        courses.delete(c)
        for (const m of [...group.children]) if (kept.has(m.geometry)) m.removeFromParent()
        freed(group)
        exit.material.dispose()
        water.dispose()
        shafts?.dispose()
        flows?.dispose()
        jets?.dispose()
        eggs?.dispose()
        mist.dispose()
      },
    }
    courses.add(c)
    c.setQuality()
    return c
  }

  const ripples = createRipples(scene)
  const people = new Group()
  scene.add(people)

  let flicker = 1
  let flickerIn = 3
  return {
    scene, people, fog, ripples, keeper, room, build, SPOTS,
    show: (c) => scene.add(c.group),
    // preset: the graphics level's numbers; high: mirror the hall in the water.
    setQuality(preset, high) {
      quality = { preset, high }
      ripples.setAmount(preset.particles)
      for (const c of courses) c.setQuality()
    },
    setValve: (text) => drawValve(tex.signs, text),
    setDrums: (text) => drawDrums(tex.signs, text),
    upload(renderer) {
      for (const k in tex) renderer.initTexture(tex[k])
    },
    // here: the course being played; others: those in sight. night 0..1.
    update(dt, time, here, others, solids, eye, who, night, keeperAt, dyn) {
      const L = here.course.hall.length
      const level = solids.water.y
      const sunk = eye.y < level && eye.z < 0 && eye.z > -L
      setAir(eye.z < -L ? clamp01((-L - eye.z) / 20) * 0.5 : clamp01((eye.z - 6) / 22), sunk, eye.z > 1 || eye.z < -L - 1 ? night * clamp01(1 - (eye.z > 0 ? eye.z : -L - eye.z) / 14) : night, !!here.course.bank, here.course.red && eye.z < 1 && eye.z > -L ? clamp01((1 - eye.z) / 8) : 0)
      // Every stage has a colour of its own, felt more than seen.
      const tone = here.course.tone ?? plainTone
      for (const [i, k] of ['x', 'y', 'z'].entries()) air.uTone.value[k] += (tone[i] - air.uTone.value[k]) * Math.min(1, dt * 0.9)
      air.uAmbient.value = 1 - night * 0.955
      air.uShine.value = night
      air.uHall.value = L
      const low = air.uLow.value
      fog.color.setRGB(low.x, low.y, low.z, 'srgb')
      fog.near = air.uNear.value
      fog.far = air.uFar.value
      scene.background.copy(fog.color)
      const dim = 0.25 + 0.75 * (eye.z > 0 ? 1 : air.uAmbient.value)
      sky.intensity = 1.55 * dim
      key.intensity = dim
      here.update(dt, time, solids, sunk, eye, dyn)
      for (const c of others) c?.update(dt, time, null, sunk, eye)
      ripples.update(dt, level)
      keeper.update(dt, time, who, keeperAt)
      // The old lamps are not reliable.
      flickerIn -= dt
      if (flickerIn < 0) {
        flicker = 0.5 + Math.random() * 0.4
        flickerIn = Math.random() < 0.6 ? 0.05 + Math.random() * 0.1 : 2.5 + Math.random() * 7
      }
      flicker += (1 - flicker) * (1 - Math.exp(-14 * dt))
      const f = mix(1, flicker, 0.5)
      if (room.visible) {
        mat.concrete.color.setScalar(f)
        mat.halo.color.setScalar(f * (0.85 + 0.15 * Math.sin(time * 2.1)))
        room.visible = true
      }
    },
    dispose() {
      for (const c of [...courses]) c.dispose()
      scene.traverse((o) => o.geometry?.dispose())
      for (const g of kept) g.dispose()
      for (const k in mat) mat[k].dispose()
      for (const k in tex) tex[k].dispose()
      ripples.dispose()
      keeper.dispose()
    },
  }
}
