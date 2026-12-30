// Builds the whole hub scene and animates the parts that move. No game rules in here.
import { Color, DirectionalLight, HemisphereLight, Mesh, MeshBasicMaterial, Scene } from 'three'
import { Actor } from '../avatar/actor.js'
import { MONSTER_GAME, CRATES, FREE_GIFT, SKINS } from '../shared/economy.js'
import { SPOTS } from '../shared/layout.js'
import { fmt, hms } from '../ui/dom.js'
import { propAtlas } from './atlas.js'
import { Bake, ball, box, cyl } from './bake.js'
import { buildBoards } from './boards.js'
import { buildDoors } from './doors.js'
import { createFx } from './fx.js'
import { itemGeometry, itemMaterial } from './items.js'
import { label, text } from './labels.js'
import { createPeople } from './people.js'
import { buildPool } from './pool.js'
import { buildProps } from './props.js'
import { buildRoom } from './room.js'
import { createTrail } from './trail.js'

const breath = () => new Promise((r) => setTimeout(r, 0))
const smooth = (t) => t * t * (3 - 2 * t)

export async function buildWorld(renderer, clipFor, progress) {
  const scene = new Scene()
  scene.background = new Color('#0b0c10')
  // The only lights: they shade characters and moving props. The hall itself is baked.
  const sky = new HemisphereLight('#ffffff', '#6f7888', 2.1)
  const key = new DirectionalLight('#fff4e0', 1.7)
  key.position.set(-0.5, 1, 0.45)
  scene.add(sky, key)

  const material = new MeshBasicMaterial({ map: propAtlas(), vertexColors: true })
  await progress('Painting tiles')
  const bake = new Bake()
  buildRoom(scene, bake)
  await progress('Building the hall')
  const lids = buildProps(bake, material)
  bake.build(scene, { main: material })
  scene.add(lids.crateLid.holder, lids.limitedLid.holder, lids.giftLid.holder)
  await progress('Hanging the doors')
  const doors = buildDoors(scene, renderer)
  await breath()
  const pool = buildPool(scene)
  await progress('Waking the monster')
  const boards = buildBoards(scene)
  const fx = createFx(scene)
  const trail = createTrail(scene)
  const people = createPeople(scene, clipFor)

  // --- Signs ---
  const labels = []
  const sign = (size, px, at, draw, opts) => {
    const l = label(size, px, draw, opts)
    l.position.set(...at)
    scene.add(l)
    labels.push(l)
    return l
  }
  const words = (color, line = 0.18) => (ctx, w, h, s) => text(ctx, s, w / 2, h / 2 + h * 0.05, h * 0.78, color, { max: w * 0.95, line })
  sign([5.2, 1.35], 80, [2.6, 4.35, -8.4], words('#ffd23a'), { billboard: true }).set('Free Gift')
  const giftState = sign([3.6, 0.62], 80, [2.6, 3.45, -8.4], words('#ffffff'), { billboard: true })
  const giftSkin = sign([3.4, 1.35], 80, [2.6, 6.2, -8.4], (ctx, w, h, id) => {
    const s = SKINS[id]
    const color = { classic: '#c9cdd6', gold: '#ffd23a', cosmic: '#b45cff' }[id] ?? s.color
    text(ctx, s.name, w / 2, h * 0.3, h * 0.5, color, { max: w * 0.9 })
    text(ctx, `+${Math.round(s.boost * 100)}% Coins`, w / 2, h * 0.76, h * 0.38, color, { max: w * 0.95 })
  }, { billboard: true })
  sign([3.4, 0.85], 70, [10.2, 4.75, -3.4], words('#ffffff'), { billboard: true }).set('MEDIC')
  const equipment = sign([4.4, 0.95], 80, [-18.2, 4.75, 12.4], words('#e2b6ff'), { billboard: true })
  equipment.set('EQUIPMENT')
  const crateSign = sign([4, 0.75], 70, [-26.6, 4.1, SPOTS.crate.z], words('#ffd27a'), { billboard: true })
  crateSign.set('WOODEN CRATE')
  const limitedSign = sign([4.6, 1.75], 80, [-26.6, 4.5, SPOTS.limited.z], (ctx, w, h, [left, time]) => {
    text(ctx, 'LIMITED CRATE', w / 2, h * 0.2, h * 0.34, '#ffce2e', { max: w * 0.95 })
    text(ctx, `Stock: ${left} / ${CRATES.limited.stock}`, w / 2, h * 0.54, h * 0.24, '#ffffff')
    text(ctx, time, w / 2, h * 0.82, h * 0.24, '#ff4a3a')
  }, { billboard: true })
  const monsterSign = sign([4.6, 1.7], 90, [4.6, 3, 16.3], (ctx, w, h) => {
    ctx.fillStyle = '#17242b'
    ctx.beginPath()
    ctx.roundRect(4, 4, w - 8, h - 8, 18)
    ctx.fill()
    text(ctx, 'Join a random game', w / 2, h * 0.2, h * 0.21, '#ffffff', { max: w * 0.92 })
    text(ctx, 'as a monster', w / 2, h * 0.42, h * 0.21, '#ffffff', { max: w * 0.92 })
    ctx.fillStyle = '#17a62c'
    ctx.strokeStyle = '#0b3d12'
    ctx.lineWidth = 5
    ctx.beginPath()
    ctx.roundRect(w * 0.22, h * 0.57, w * 0.56, h * 0.34, 10)
    ctx.fill()
    ctx.stroke()
    text(ctx, `${fmt(MONSTER_GAME.price)} Coins`, w / 2, h * 0.755, h * 0.23, '#ffe16a', { max: w * 0.5 })
  })
  monsterSign.rotation.y = Math.PI
  monsterSign.set('x')

  // --- Things on show ---
  const showWorm = new Mesh(itemGeometry(FREE_GIFT.showcase[0]), itemMaterial)
  showWorm.position.set(2.6, 2, -8.4)
  scene.add(showWorm)
  const inCrate = ['wooden', 'limited'].map((id) => {
    const drops = CRATES[id].drops.map((d) => d.id)
    const m = new Mesh(itemGeometry(drops[0]), itemMaterial)
    const z = SPOTS[id === 'wooden' ? 'crate' : 'limited'].z
    m.position.set(-27.1, 1.7, z)
    m.scale.setScalar(1.15)
    scene.add(m)
    return { m, drops, z, i: 0, swap: 0, y: 1.75 }
  })

  // The medic: an Actor like any other, with a cap and a kit.
  const medic = new Actor(scene, { npc: true, shirt: '#2fc4bd' })
  medic.group.position.set(10.2, 0.7, -3.4)
  medic.items = { hand: '', wear: '', skin: '' }
  medic.onDressed = (a) => {
    const neck = a.root.nodes.Neck1
    const add = (g, o, color) => {
      const mesh = new Mesh(g, new MeshBasicMaterial({ color }))
      a.place(mesh, a.root, 'Neck1', o.at, o.rot ?? [0, 0, 0], o.size)
      neck?.add(mesh)
    }
    add(cyl(18), { at: [0, 6.75, 0], size: [1.75, 0.75, 1.75] }, '#eef6f6')
    add(box(0.08), { at: [0, 6.78, 0.86], size: [0.5, 0.16, 0.08] }, '#e8323a')
    add(box(0.08), { at: [0, 6.78, 0.86], size: [0.16, 0.5, 0.08] }, '#e8323a')
    add(ball(12, 8), { at: [0, 5.35, 0.72], size: [1.1, 0.6, 0.5] }, '#bfe3e6') // mask
    const kit = new Mesh(itemGeometry('medkit'), a.itemMaterial)
    const hand = a.root.nodes.ArmL2
    if (hand) hand.add(a.place(kit, a.root, 'ArmL2', [2, 2.15, 0.55], [0, 0.2, 0], 1.5))
  }
  void medic.dress({})
  const idle = { grounded: true, speed: 0, verticalVelocity: 0, turn: 0 }

  let showing = 0
  let showTime = 0
  let slow = 0
  let giftBump = 0
  const bump = { wooden: 0, limited: 0 }
  let far = 1
  const tintable = [material]
  scene.traverse((o) => {
    if (o.name === 'walls' || o.name === 'floor') tintable.push(o.material)
  })

  return {
    scene, doors, pool, boards, fx, trail, people, medic, labels,
    setQuality(preset) {
      fx.setAmount(preset.particles)
      pool.setRipples(preset.water)
      far = preset.farAnim
    },
    setTint(hex) {
      for (const m of tintable) m.color.set(hex)
    },
    repaint() {
      // Once the cartoon font has loaded, everything written before it is written again.
      for (const l of labels) l.repaint()
      for (const s of doors.signs) s.repaint()
      boards.repaint()
    },
    openGift: () => (giftBump = 1),
    openCrate: (id) => (bump[id] = 1),
    setGift: (readyIn) => giftState.set(readyIn > 0 ? `Ready in ${hms(readyIn)}` : 'READY!'),
    setLimited: (left, endsIn) => limitedSign.set([left, hms(endsIn)]),
    update(dt, time, player, camera, actors) {
      doors.update(dt, time)
      pool.update(dt, time, player.x, player.z)
      people.update(dt, camera, far, fx, actors)
      medic.update(dt, idle)
      // The medic keeps an eye on whoever comes near.
      const mx = player.x - 10.2
      const mz = player.z + 3.4
      const want = mx * mx + mz * mz < 90 ? Math.atan2(mx, mz) : Math.sin(time * 0.3) * 0.5
      const g = medic.group
      g.rotation.y += Math.atan2(Math.sin(want - g.rotation.y), Math.cos(want - g.rotation.y)) * Math.min(1, dt * 3)

      // Gift chest: opens, a worm rises and turns, sinks, closes; then the next one.
      showTime += dt
      if (showTime > 6.4) {
        showTime = 0
        showing = (showing + 1) % FREE_GIFT.showcase.length
        showWorm.geometry = itemGeometry(FREE_GIFT.showcase[showing])
      }
      giftSkin.set(FREE_GIFT.showcase[showing])
      const up = smooth(Math.min(1, Math.max(0, Math.min(showTime - 0.5, 5.9 - showTime) / 0.6)))
      const openLid = smooth(Math.min(1, Math.max(0, Math.min(showTime, 6.4 - showTime) / 0.55)))
      giftBump = Math.max(0, giftBump - dt * 1.4)
      lids.giftLid.pivot.rotation.x = -openLid * 1.75 - Math.sin(giftBump * 20) * giftBump * 0.2
      showWorm.visible = up > 0.01
      showWorm.position.y = 0.9 + up * 1.35 + Math.sin(time * 2) * 0.06 * up
      showWorm.rotation.set(0, time * 1.5, 0.12)
      showWorm.scale.setScalar(0.3 + up * 1.1)
      giftSkin.visible = up > 0.6

      // Crates: lids breathing, prizes turning over the glow.
      lids.crateLid.pivot.rotation.x = -1.95 + Math.sin(time * 1.3) * 0.04 + Math.sin(bump.wooden * 24) * bump.wooden * 0.3
      lids.limitedLid.pivot.rotation.x = -1.95 + Math.sin(time * 1.3 + 2) * 0.04 + Math.sin(bump.limited * 24) * bump.limited * 0.3
      for (const id in bump) bump[id] = Math.max(0, bump[id] - dt * 1.3)
      for (const c of inCrate) {
        c.swap += dt
        if (c.swap > 3) {
          c.swap = 0
          c.i = (c.i + 1) % c.drops.length
          c.m.geometry = itemGeometry(c.drops[c.i])
        }
        const s = smooth(Math.min(1, Math.min(c.swap, 3 - c.swap) / 0.3))
        c.m.scale.setScalar(Math.max(0.01, s * 1.1))
        c.m.position.y = c.y + Math.sin(time * 1.8 + c.z) * 0.1
        c.m.rotation.set(0.15, time * 1.2, 0)
      }

      slow += dt
      if (slow > 0.11) {
        slow = 0
        if (openLid > 0.5) fx.sparkle(2.6, 1.6, -8.4, 1.1, '#ffe88a', 0.45)
        fx.sparkle(-27.1, 1.3, SPOTS.crate.z + (Math.random() - 0.5) * 3, 0.6, '#ffdf7a', 0.5)
        fx.sparkle(-27.1, 1.3, SPOTS.limited.z + (Math.random() - 0.5) * 3, 0.6, '#ff9a5a', 0.5)
        const a = Math.random() * 6.3
        const y = 2 + Math.random() * 7
        const r = (10 - y) * 0.36
        fx.sparkle(-25 + Math.cos(a) * r, y, 8.4 + Math.sin(a) * r, 0.05, ['#ff6b6b', '#ffe066', '#74d0ff', '#ffffff'][(Math.random() * 4) | 0], 0.42)
      }
      fx.update(dt)
    },
    // Frees everything on the graphics card. The objects stay, and three.js uploads them again the
    // next time the scene is drawn, so waking up costs a moment instead of a rebuild.
    release() {
      people.clear()
      const seen = new Set()
      const drop = (x) => x?.dispose && !seen.has(x) && (seen.add(x), x.dispose())
      scene.traverse((o) => {
        drop(o.geometry)
        for (const m of [o.material].flat()) {
          if (!m) continue
          for (const k in m) if (m[k]?.isTexture) drop(m[k])
          for (const t of m.userData.extra ?? []) drop(t)
          drop(m)
        }
      })
      renderer.renderLists.dispose()
    },
  }
}
