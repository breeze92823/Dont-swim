// One character in the hub: rig, look, animation, carried items and name tag. The local player, the
// other players and the medic are all Actors.
import { CanvasTexture, Group, Mesh, NearestFilter, MeshLambertMaterial, Matrix4, SkinnedMesh } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { DEV_MODE } from '../config.js'
import * as bloxity from '../bloxity.js'
import { lightAt } from '../hub/light.js'
import { itemGeometry } from '../hub/items.js'
import { matrix, Model, ball, box } from '../hub/bake.js'
import { label, text } from '../hub/labels.js'
import { EQUIPMENT } from '../shared/economy.js'
import { isEquipped } from './cdn.js'
import { loadBaseCharacter } from './character.js'
import { applyProportions, attachEquippedAccessories, ownMaterials } from './loader.js'
import { disposeAnimator, makeAnimator } from './animator.js'

const rgb = [0, 0, 0]
const KEEP = ['position', 'normal', 'uv', 'skinIndex', 'skinWeight']
let stockBody = null // the undressed body, merged once and shared by everyone

// Six body parts, one skeleton, one material -> one draw call.
function mergeBody(root, stock) {
  const parts = []
  root.traverse((o) => o.isSkinnedMesh && o.visible && parts.push(o))
  if (parts.length < 2 || parts.some((p) => p.material !== parts[0].material)) return
  let geometry = stock ? stockBody : null
  if (!geometry) {
    const list = parts.map((p) => {
      const g = p.geometry.clone()
      for (const name of Object.keys(g.attributes)) if (!KEEP.includes(name)) g.deleteAttribute(name)
      return g
    })
    if (list.some((g) => KEEP.some((k) => !g.attributes[k])) || new Set(list.map((g) => g.attributes.skinIndex.array.constructor)).size > 1) return
    geometry = mergeGeometries(list)
    if (!geometry) return
    if (stock) stockBody = geometry
  }
  const first = parts[0]
  const body = new SkinnedMesh(geometry, first.material)
  body.name = 'body'
  body.frustumCulled = false
  body.bind(first.skeleton, first.bindMatrix)
  first.parent.add(body)
  for (const p of parts) p.removeFromParent()
}

// Guests without a Boxity look still get a face of their own: hair and a shirt colour from their id.
const HAIR = ['#d9632a', '#5b3420', '#23232b', '#e8c25a', '#8a4b2a', '#3fb8c9', '#e36bb0']
const SHIRT = ['#2f8fd8', '#e2483d', '#38b06a', '#8a55d6', '#f0a92c', '#23a7a0', '#d9549a']
const hairCache = new Map()
function hair(i) {
  if (!hairCache.has(i)) {
    const color = HAIR[i % HAIR.length]
    const m = new Model()
    m.add(box(0.24), { at: [0, 1.4, -0.06], size: [1.92, 0.72, 1.92], color })
    m.add(box(0.2), { at: [0, 0.9, -0.62], size: [1.86, 1.1, 0.66], color })
    m.add(ball(14, 10), { at: [0, 1.7, -0.05], size: [1.6, 0.5, 1.6], color })
    for (let j = 0; j < 7; j++) {
      const a = (j / 6 - 0.5) * 2.4 + (i % 3) * 0.12
      m.add(ball(9, 7), { at: [Math.sin(a) * 0.86, 1.4 + (j % 2) * 0.16, Math.cos(a) * 0.8], size: [0.58, 0.56, 0.52], color })
    }
    hairCache.set(i, m.geometry())
  }
  return hairCache.get(i)
}

// The stock skin is a 64x64 pixel texture with a green shirt: swap the green for another colour.
const shirts = new Map()
function recolour(root, color) {
  root.traverse((o) => {
    if (!o.isSkinnedMesh || !o.material.map) return
    if (!shirts.has(color)) {
      const src = o.material.map
      const { width, height } = src.image
      const c = Object.assign(document.createElement('canvas'), { width, height })
      const ctx = c.getContext('2d', { willReadFrequently: true })
      ctx.drawImage(src.image, 0, 0)
      const img = ctx.getImageData(0, 0, width, height)
      const d = img.data
      const to = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16))
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 1] <= d[i] + 12 || d[i + 1] <= d[i + 2] + 40) continue
        const l = d[i + 1] / 205
        for (let j = 0; j < 3; j++) d[i + j] = Math.min(255, to[j] * l)
      }
      ctx.putImageData(img, 0, 0)
      const t = new CanvasTexture(c)
      Object.assign(t, { flipY: src.flipY, colorSpace: src.colorSpace, magFilter: NearestFilter, minFilter: NearestFilter, generateMipmaps: false, wrapS: src.wrapS, wrapT: src.wrapT })
      shirts.set(color, t)
    }
    o.material.map = shirts.get(color)
  })
}

const wearsAnything = (e) => !!e && Object.entries(e).some(([k, v]) => k.endsWith('Id') && k !== 'walkId' && isEquipped(v))

export class Actor {
  constructor(parent, { seed = 0, npc = false, shirt = '', light = lightAt } = {}) {
    this.light = light // the hub's lamps, unless this character stands somewhere else
    this.shirt = shirt || SHIRT[(seed >>> 3) % SHIRT.length]
    this.seed = seed
    this.npc = npc
    this.group = new Group()
    this.group.visible = false // shown once dressed
    parent.add(this.group)
    this.root = null
    this.animator = null
    this.kit = null
    this.generation = 0
    this.itemMaterial = new MeshLambertMaterial({ vertexColors: true })
    this.items = { hand: '', wear: '', skin: '' }
    this.worn = []
    this.materials = []
    this.tag = null
    this.skip = 0 // frames left before a distant actor animates again
    this.pending = 0
  }

  // look: { equipped, outfitKey, proportions, skinUrl }. Safe to call again at any time; the latest wins.
  async dress(look = {}) {
    const mine = ++this.generation
    const { outfitKey = '', proportions = null, skinUrl = null } = look
    // Nothing worn at all: draw our own guest instead of a bare stock body.
    const equipped = wearsAnything(look.equipped) ? look.equipped : null
    if (this.kit && equipped && outfitKey && (await this.kit.update(outfitKey).catch(() => false))) return
    if (mine !== this.generation) return
    const custom = equipped && !DEV_MODE ? await bloxity.customCharacter(equipped) : null
    const root = await loadBaseCharacter(custom?.glbUrl)
    if (mine !== this.generation) return
    let kit = null
    if (!custom && equipped && outfitKey) kit = await bloxity.dressWithKit(root, outfitKey)
    if (!kit) {
      ownMaterials(root)
      if (custom) {
        // An uploaded character brings its own body, skin and shape.
      } else if (equipped && !DEV_MODE) {
        await attachEquippedAccessories(root, equipped, { skinTextureUrl: skinUrl })
        applyProportions(root, proportions)
      } else {
        const neck = root.nodes.Neck1
        if (neck && !this.npc) neck.add(this.place(new Mesh(hair(this.seed % HAIR.length), this.itemMaterial), root, 'Neck1', [0, 4.8, 0], [0, 0, 0], 1))
        recolour(root, this.shirt)
      }
      mergeBody(root, !equipped && !custom)
    }
    if (mine !== this.generation) {
      kit?.dispose()
      return
    }
    this.undress()
    this.kit = kit
    this.root = root
    this.group.add(root)
    this.animator = makeAnimator(root)
    this.animator.walk = this.walk ?? null
    this.collectMaterials()
    this.setItems(this.items.hand, this.items.wear, this.items.skin, true)
    this.group.visible = !this.hidden
    this.onDressed?.(this)
  }

  collectMaterials() {
    this.materials = []
    this.root.traverse((o) => {
      if (o.isMesh && o.material !== this.itemMaterial && o.material.color && !this.materials.includes(o.material)) this.materials.push(o.material)
    })
    this.lit = -1
  }

  // Puts an object into bone space from a position in model space (feet 0, 6.4 tall).
  place(object, root, bone, at, rot, size) {
    object.matrixAutoUpdate = false
    object.matrix.copy(root.restInverse[bone] ?? new Matrix4()).multiply(matrix({ at, rot, size }))
    return object
  }

  setItems(hand, wear, skin, force = false) {
    const now = this.items
    if (!force && now.hand === hand && now.wear === wear && now.skin === skin) return
    this.items = { hand, wear, skin }
    if (!this.root) return
    for (const o of this.worn) o.removeFromParent()
    this.worn = []
    const wear3d = (id, bone, at, rot, size) => {
      const g = itemGeometry(id)
      if (!g || !this.root.nodes[bone] || !this.root.restInverse?.[bone]) return
      const mesh = this.place(new Mesh(g, this.itemMaterial), this.root, bone, at, rot, size)
      this.root.nodes[bone].add(mesh)
      this.worn.push(mesh)
    }
    // Long things point forward out of the right fist.
    if (EQUIPMENT[hand]) wear3d(hand, 'ArmR2', [-2, 2.55, 0.75], [Math.PI / 2 - (hand === 'trident' || hand === 'noodle' ? 1.1 : 0.25), 0, 0], hand === 'trident' ? 1.9 : 1.6)
    if (wear === 'floatie') wear3d(wear, 'Spine1', [0, 2.7, 0], [0, 0, 0], 2.15)
    else if (EQUIPMENT[wear]) wear3d(wear, 'Neck1', [0, wear === 'duck' || wear === 'finhat' ? 5.95 : 5.65, 0], [0, 0, 0], 1.72)
    if (skin) wear3d(skin, 'Spine2', [1.55, 5.95, -0.55], [0, -0.35, 0], 1.7)
  }

  setTag(name, wins) {
    if (!this.tag) {
      this.tag = label([3.4, 0.95], 84, drawTag, { billboard: true })
      this.tag.scale.multiplyScalar(0.62)
      this.tag.center.set(0.5, 0)
      this.group.add(this.tag)
    }
    this.tag.position.y = 2.02
    this.tag.set([name, wins])
  }

  setHidden(hidden) {
    this.hidden = hidden
    this.group.visible = !hidden && !!this.root
  }

  playEmote(clip, at) {
    this.animator?.playEmote(clip, at)
  }
  setWalk(clip) {
    this.walk = clip
    if (this.animator) this.animator.walk = clip
  }

  // `every`: animate one frame in so many (distant actors).
  update(dt, input, every = 1) {
    if (!this.root || !this.group.visible) return
    const p = this.group.position
    this.light(p.x, p.y + 1, p.z, 0, 0, 0, rgb)
    const k = Math.round((rgb[0] * 3 + rgb[1] * 3 + rgb[2]) * 24)
    if (k !== this.lit) {
      this.lit = k
      const f = (v) => 0.42 + Math.min(0.75, v * 0.95)
      const [r, g, b] = [f(rgb[0]), f(rgb[1]), f(rgb[2])]
      this.itemMaterial.color.setRGB(r, g, b)
      for (const m of this.materials) m.color.setRGB(r, g, b)
    }
    this.pending += dt
    if (--this.skip > 0) return
    this.skip = every
    this.animator.update(this.pending, input)
    this.pending = 0
  }

  undress() {
    disposeAnimator(this.animator)
    this.animator = null
    this.kit?.dispose()
    this.kit = null
    if (!this.root) return
    this.root.removeFromParent()
    for (const m of this.materials) m.dispose()
    this.root.traverse((o) => {
      if (o.isSkinnedMesh) {
        o.skeleton.dispose()
        if (o.geometry !== stockBody && o.name === 'body') o.geometry.dispose()
      }
    })
    this.root = null
    this.worn = []
  }

  dispose() {
    this.generation++
    this.undress()
    this.itemMaterial.dispose()
    if (this.tag) {
      this.tag.material.map.dispose()
      this.tag.material.dispose()
    }
    this.group.removeFromParent()
  }
}

// A little cup and the win count over the name.
function drawTag(ctx, w, h, [name, wins]) {
  text(ctx, name, w / 2, h - 17, 26, '#ffffff', { max: w - 12, line: 0.24, weight: 700 })
  if (wins === null) return
  const s = String(wins)
  ctx.font = '800 34px Grandstander, sans-serif'
  const tw = ctx.measureText(s).width
  const x = w / 2 - (tw + 38) / 2
  ctx.save()
  ctx.translate(x + 15, 27)
  ctx.fillStyle = '#ffb81c'
  ctx.strokeStyle = '#1a1206'
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.arc(0, -9, 14, 0.35, Math.PI - 0.35)
  ctx.moveTo(-10, -14)
  ctx.lineTo(10, -14)
  ctx.quadraticCurveTo(10, 4, 3, 6)
  ctx.lineTo(3, 11)
  ctx.lineTo(8, 15)
  ctx.lineTo(-8, 15)
  ctx.lineTo(-3, 11)
  ctx.lineTo(-3, 6)
  ctx.quadraticCurveTo(-10, 4, -10, -14)
  ctx.stroke()
  ctx.fill()
  ctx.restore()
  text(ctx, s, x + 36, 28, 34, '#ffc928', { align: 'left', line: 0.22 })
}
