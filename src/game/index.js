// The game: from the spawn room, through a tunnel, across a hall, into the next tunnel, and on. The
// course being played always lies at the origin; walking into the next one moves the world, not the
// player's eyes, so there is never a loading screen. What happens is decided at the other end of
// `link` (link.js): a room on the server, or the same rules running here. This file moves the
// player, draws what it is told, and frees everything it made in dispose().
import { PerspectiveCamera } from 'three'
import { Actor } from '../avatar/actor.js'
import * as bloxity from '../bloxity.js'
import { onPref, prefs } from '../prefs.js'
import { keepPointerFree } from '../pointer.js'
import { h } from '../ui/dom.js'
import { EQUIPMENT, MEDIC, RARITY, SKINS, VIDEO_ITEMS } from '../shared/economy.js'
import { gateLeft, starsOf } from '../shared/game/campaign.js'
import { FINDS, QUESTS, todays } from '../shared/game/daily.js'
import { WHEEL } from '../shared/game/locks.js'
import { BUBBLE, F, HEARTS, PUSH, hallId, topStage } from '../shared/game/core.js'
import { Dynamics } from '../shared/game/dynamics.js'
import { FLARE } from '../shared/game/flare.js'
import { HOOK, move, newBody, newInput, place } from '../shared/game/move.js'
import { Pilot } from '../shared/game/pilot.js'
import { SPAWN_POINT, SPOTS, areaOf, buildSolids, nextOrigin } from '../shared/game/place.js'
import { blows } from '../shared/game/solid.js'
import { ENDLESS, STAGES, after, courseOf } from '../shared/game/stages/index.js'
import { BODY, DECK, SWIM } from '../shared/game/tuning.js'
import { createCamera } from './camera.js'
import { createControls } from './controls.js'
import { createOverlay } from './dev/overlay.js'
import { createFlares } from './flares.js'
import { PEBBLE, createPebbles } from './pebbles.js'
import { airy, createCrowd, gameLight } from './players/crowd.js'
import { createStrokes } from './players/strokes.js'
import { createSound } from './sound/sound.js'
import { createHud } from './ui/hud.js'
import { createMarkers } from './ui/markers.js'
import { GAME_ICON, STAR } from './ui/icons.js'
import { createPages, nearestGoal } from './ui/pages.js'
import { createWindows } from './ui/windows.js'
import { air, sight } from './world/air.js'
import { createWorld } from './world/build.js'
import { createParticles } from './world/particles.js'
import { createThings } from './world/things.js'
import { createFoes } from './worm/foes.js'

const GRAB = 1.6 // s from the catch to the dark
const SEND = 0.05 // s between two reports of where we are

// Listeners given to onPref can't be taken back, so there is one for the whole page; one per game
// would keep every finished game in memory.
let liveView = null
onPref((k, v) => k === 'calm' && liveView && (liveView.calm = v))

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v)
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
const r2 = (v) => Math.round(v * 100) / 100
const time3 = (s) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`
const r3 = (v) => Math.round(v * 1000) / 1000

// link: see link.js; leave: the player wants to go back to the hub (or has to: `lost`)
export function createGame({ renderer, link, seed = 0, leave = null }) {
  const { clock } = link
  const beast = !!link.monster // this player is the worm
  let power = 1
  const ME = link.id
  const world = createWorld()
  const { ripples } = world
  const camera = new PerspectiveCamera(70, 1, 0.08, 170)
  const view = createCamera(camera)
  const sound = createSound()
  const hud = createHud({ use: () => useSpot(), back: () => link.send('back', {}), leave, item: (id) => useItem(id), offer: () => takeOffer(), noOffer: () => (offer?.popup && bloxity.popupDismissed(), (offer = null), hud.setOffer(null)), shop: () => openShop(), bag: () => !dead && windows.show('bag') })
  const overlay = createOverlay(renderer, hud.root)
  const fx = createParticles(world.scene, null, (x, z) => ripples.add(x, z, 0.5, 0.8, 0.4))
  const controls = createControls(renderer.domElement, hud.root, { view: () => view.toggle(), use: () => (hud.death.open ? hud.death.press() : useSpot()), throw: (id) => throwItem(id ?? inHand), push: (strong) => pushSomebody(strong), item: (id) => useItem(id), shop: () => openShop(), bag: () => !held && !dead && windows.show('bag'), stats: overlay.toggle })
  const foes = createFoes(world.scene, { ripples, fx, sound, view, caption })
  // Where a sound comes from, in words, for whoever has captions on.
  function caption(text, x, z) {
    if (!prefs.captions) return
    const off = wrap(Math.atan2(-(x - b.x), -(z - b.z)) - view.yaw)
    const side = Math.abs(off) < 0.6 ? 'ahead' : Math.abs(off) > 2.4 ? 'behind you' : off > 0 ? 'to your left' : 'to your right'
    hud.caption(`${text}, ${side}`)
  }
  const crowd = createCrowd(world.people)
  const markers = createMarkers(hud.root)
  const things = createThings(world.scene)
  // The hub's camera takes pictures of its items for the shop, one a frame while the shop is near.
  let photo = null
  const pictures = new Map()
  const wanted = new Set([...Object.keys(MEDIC), ...Object.keys(EQUIPMENT)])
  function takePicture() {
    const [id] = wanted
    if (!photo?.icon || !id) return
    wanted.delete(id)
    pictures.set(id, photo.icon(renderer, id))
    if (!wanted.size || shopOpen) windows.render()
  }
  let me = null // the save, as the server last told it
  let shopOpen = false
  const pages = createPages({ now: () => clock() * 1000, send: (t, m) => link.send(t, m), play: (id) => sound.play(id, { bus: 'ui' }) })
  const windows = createWindows({
    extra: pages.pages,
    journal: pages.journal,
    // Items that cost videos: only where Boxity serves ads, in its order and at its price.
    videoRow(p) {
      const holder = h('div')
      if (link.solo || !bloxity.adsAvailable()) return holder
      void bloxity.videoItems().then((items) => {
        for (const item of items) {
          const own = VIDEO_ITEMS.find((v) => v.id === item.id)
          if (!own || (own.kind === 'permanent' && p.skins.includes(own.give[0].id))) continue
          const id = own.give[0].id
          const go = h('button.btn.green', {
            onclick() {
              windows.close(true)
              offer = { what: item.id, item: item.id, left: 9 }
              void takeOffer()
            },
          }, `Watch ${p.videos[item.id] ?? 0}/${item.videos}`)
          holder.append(h('div.crate', { style: { 'margin-top': '10px' } }, h('div.left', {}, GAME_ICON[id] ? h('span.g-pic', { html: GAME_ICON[id] }) : h('img', { src: pictures.get(id) ?? '', alt: '' }), go), h('div', {}, h('h3.ol', {}, item.name + (item.best ? '  BEST' : '')), h('p.ol', {}, item.description))))
        }
      })
      return holder
    },
    profile: () => me,
    icon: (id) => pictures.get(id) ?? (wanted.add(id), ''),
    send: (type, m) => link.send(type, m),
    play: (id) => sound.play(id, { bus: 'ui' }),
    say: (text) => say(text),
    onChange(on) {
      shopOpen = on
      hud.root.classList.toggle('has-window', on)
    },
  })
  // Windows and the death screen have buttons to click.
  const keepCursor = keepPointerFree(() => windows.isOpen() || dead)
  liveView = view
  view.calm = prefs.calm
  let advert = false
  let dim = false // the graphics chip has let go of us (phones do that); three.js gets it back
  let paused = false
  const setPaused = () => {
    const on = advert || dim || document.hidden
    if (on !== paused) link.send('pause', { on: (paused = on) })
  }
  document.addEventListener('visibilitychange', setPaused)
  const canvas = renderer.domElement
  const lostContext = () => {
    dim = true
    canvas.style.opacity = '0'
    setPaused()
  }
  const gotContext = () => {
    dim = false
    canvas.style.opacity = ''
    setPaused()
  }
  canvas.addEventListener('webglcontextlost', lostContext)
  canvas.addEventListener('webglcontextrestored', gotContext)
  const offs = [
    bloxity.onSetting((k, v) => k === 'camera_sensitivity' && (view.sensitivity = v)),
    // "Reset Character" in Bloxity's menu: at once, and it costs no heart.
    bloxity.onRespawnRequest(() => link.send('home', {})),
    bloxity.onAdBreak((on) => {
      advert = on
      setPaused()
      sound.mute(on)
    }),
    bloxity.onEmote(async (id) => {
      link.send('emote', { id: id ?? '' })
      actor.playEmote(id && (await bloxity.emoteClip(id)))
    }),
    bloxity.onAvatarChanged(() => dress(true)),
    bloxity.onProportionsChanged(() => dress(true)),
    bloxity.onChat((m) => {
      const who = !m.isLocalPlayer && crowd.byUid(m.userId)
      if (who) markers.say(who.id, m.text, m.seconds)
    }),
    () => document.removeEventListener('visibilitychange', setPaused),
    () => {
      canvas.removeEventListener('webglcontextlost', lostContext)
      canvas.removeEventListener('webglcontextrestored', gotContext)
      canvas.style.opacity = ''
    },
  ]
  view.sensitivity = bloxity.settings.camera_sensitivity
  if (beast) {
    view.setFar(10)
    hud.root.classList.add('is-beast', 'has-pebble')
  }

  const b = Object.assign(newBody(), { id: ME })
  const input = newInput()
  const actor = new Actor(world.people, { seed, light: gameLight })
  const strokes = createStrokes(actor)
  const pose = { grounded: true, speed: 0, verticalVelocity: 0, turn: 0 }
  airy(actor)
  async function dress(tell) {
    const look = bloxity.myLook()
    if (tell) link.send('look', { outfitKey: look.outfitKey, equipped: look.equipped ? JSON.stringify({ ...look.equipped, avatar: undefined, proportions: look.proportions ?? undefined }) : '' })
    await actor.dress(look).catch((err) => console.warn('[game] avatar', err))
    void bloxity.walkClip(look.equipped?.walkId).then((clip) => actor.setWalk(clip))
  }
  void dress()

  // --- Courses: the one being played, the next one (built in the background), the one just left ---
  let course = null
  let tag = 0 // hallId of the course being played: messages about any other are old news
  let solids = null
  let dyn = null
  let here = null
  let next = null // { course, view | null, build }
  let gone = null
  let night = 0
  let snaps = [] // moments of this hall, oldest first
  const everybody = [b]
  const mood = foes.mood

  let progress = { highest: 1, stars: {}, best: {} }
  let hearts = HEARTS
  let held = null // { t, out } while the worm has you
  let dead = false
  let running = 0 // s on this stage's clock; the server's own is the one that counts
  let started = false
  let area = ''
  let stride = 0
  let pilot = null
  let swamOnce = 0
  let chases = 0
  let hunted = false
  const known = new Set()
  let every = 0
  let lastMode = ''
  let damp = 0
  let spot = '' // what F would use here
  let reached = 1 // the furthest stage of this run
  let valve = 1 // the stage the Stage Valve points at
  let turning = 0
  let safeFor = 0
  let blind = false
  let shownDrums = ''
  let wormName = ''
  let offer = null // a video for something: { what, placement | item, text, left (s) }
  let popupIn = 25
  let rerolled = ''
  let videoRevived = 0
  let savedRevive = false
  let lowest = 0 // the furthest anybody has got through this hall, for the 90 s clue
  let stuckFor = 0
  let clueIn = 0
  let bellIn = 0
  let bellAt = 0
  let ventOn = 0
  let boosted = 0 // s left of the fizzy drink
  let tankFor = 0 // and of the air tank
  let swings = 0
  let bubbleIn = 0
  let gateUp = 0 // how far the gate has been pulled up, 0..1
  let chestShut = true
  let sentIn = 0
  let lastSent = ''
  let lastSentAt = 0

  let stones = 3
  let inHand = 'pebble'
  let throwIn = 0
  let strikeNow = false
  let pileIn = 0
  let pushIn = 0
  let note = '' // a short message in the hint line
  let noteFor = 0
  const PILE = { x: 5.5, z: -5.5 }
  const pebbles = createPebbles(world.scene, PILE)
  let flare = 0 // s your own still burns, 0 = none
  const flares = createFlares(world.scene, camera, fx, sound, flareHit)

  const say = (text, seconds = 2.4) => {
    note = text
    noteFor = seconds
  }
  const showItems = () => {
    if (inHand === 'flare' && !flare) inHand = 'pebble'
    const g = me?.game.gear ?? {}
    const m = me?.medic ?? {}
    const pebbled = stones + (g.pebbles ?? 0)
    const spare = g.extraFlare ?? 0
    const wet = b.mode === 'swim'
    const gadget = b.can?.launcher ? 'bubble' : b.can?.hook ? 'hook' : ''
    hud.setItems({
      pebble: pebbled, flare: (flare > 0 ? 1 : 0) + spare, heal: (m.bandage ?? 0) + (m.medkit ?? 0), drink: (wet && m.oxygen ? m.oxygen : m.energy) ?? 0, gadget: gadget === 'hook' ? HOOK.uses - swings : gadget ? 1 : 0,
      wait: { heal: hearts >= HEARTS, gadget: gadget === 'bubble' && bubbleIn > 0 },
      looks: { drink: wet && m.oxygen ? 'tank' : 'drink', gadget },
    }, inHand)
    hud.root.classList.toggle('has-pebble', pebbled > 0)
    hud.root.classList.toggle('has-flare', flare > 0 || spare > 0)
    controls.setPebbles(pebbled)
  }

  // Everything that belongs to one course: its solid parts and its drawing.
  function begin(c, view3d, room) {
    course = c
    tag = hallId(c.stage, c.index)
    solids = buildSolids(c, room)
    dyn = new Dynamics(c, solids)
    if (here && here !== view3d) here.playing = false
    here = view3d
    here.play()
    world.show(here)
    here.shift(0, 0)
    fx.setSolids(solids)
    foes.reset()
    snaps = []
    lowest = stuckFor = 0
    things.set(c, progress.found?.includes(c.stage))
    shutGate()
    chestShut = !c.index && !progress.chests?.includes(c.stage)
    world.room.visible = room
    night = c.dark ? 1 : 0
  }
  // The gate at the end of the tunnel stays down until the last stage has been paid for.
  const gateIsShut = () => course.index === 0 && course.stage > 1 && course.stage > progress.highest
  function shutGate() {
    const shut = gateIsShut()
    solids.byId.gate.off = !shut
    gateUp = shut ? 0 : 1
    here.gate.visible = shut
    here.gate.position.y = DECK
  }
  const finish = (g) => {
    let r
    do r = g.next()
    while (!r.done)
    return r.value
  }
  const courseAt = (stage, hall) => {
    const c = courseOf(stage, hall, link.variant, link.week)
    return link.lightsOut && !c.dark ? { ...c, dark: true, key: `${c.key}!` } : c
  }

  // A few milliseconds of building at a time.
  function buildNext(ms) {
    if (!next || next.view) return
    const until = performance.now() + ms
    while (performance.now() < until) {
      const r = next.build.next()
      if (!r.done) continue
      next.view = r.value
      world.show(next.view)
      const o = nextOrigin(course)
      next.view.shift(o.x, o.z)
      next.view.group.visible = false
      foes.prepare(next.course.worms ?? 1)
      return
    }
  }
  function prepareNext() {
    next?.view?.dispose()
    next = null
    const at = after(course.stage, course.index)
    if (!at) return
    next = { course: courseAt(at.stage, at.hall), view: null, ready: false }
    next.build = world.build(next.course)
  }

  // Three metres into the next tunnel: from here on it is the course being played.
  function goOn() {
    if (!next) return
    if (!next.view) buildNext(1e9)
    report(true) // the last words in the old coordinates
    link.send('go', {})
    const o = nextOrigin(course)
    gone?.dispose()
    gone = here
    const lying = here
    const to = next
    b.x -= o.x
    b.z -= o.z
    view.shift(o.x, o.z)
    flares.shift(o.x, o.z)
    fx.clear()
    pebbles.clear()
    begin(to.course, to.view, false)
    lying.shift(-o.x, -o.z)
    solids.byId.shutter.off = false
    here.shutter.visible = true
    pileIn = 0
    next = null
    area = 'tunnel'
    started = false
    if (!course.index) running = 0
    valve = course.stage
    prepareNext()
  }

  // The server puts us somewhere: the start, after being caught, another stage, or back after a
  // lost connection.
  function arrive(m) {
    const c = courseAt(m.stage, m.hall)
    const { yaw, pitch } = view
    if (!course || course.key !== c.key) {
      const v = next?.view && next.course.key === c.key ? next.view : finish(world.build(c))
      if (next && next.view !== v) next.view?.dispose()
      next = null
      gone?.dispose()
      gone = null
      const old = here
      begin(c, v, true)
      old?.dispose()
      foes.prepare(c.worms ?? 1)
      prepareNext()
    } else {
      gone?.dispose()
      gone = null
      begin(course, here, true)
      here.shutter.visible = false
      here.down = 0
    }
    if (m.reached) hud.setReached((reached = m.reached))
    if (m.worm) say('You are the worm. Stay out of sight', 4)
    if (!m.stay) place(b, m.x, m.y, m.z, m.facing)
    else place(b, b.x, SPAWN_POINT.y, b.z, b.facing)
    held = null
    dead = false
    hearts = m.hearts
    view.reset()
    if (m.stay) view.set(yaw, pitch)
    else view.set(m.again ? m.facing + Math.PI : 0)
    if (!course.index && !m.again) running = 0
    started = false
    pilot = null
    area = ''
    hunted = false
    pebbles.clear()
    stones = m.stones
    flare = m.flare
    inHand = flare ? 'flare' : 'pebble'
    valve = course.stage
    world.setValve(String(valve))
    hud.death.cancel()
    hud.setDark(0)
    hud.setHearts(hearts, HEARTS)
    safeFor = 3
    boosted = tankFor = 0
    if (!m.again) swings = videoRevived = 0
    if (m.clock) running = m.clock
    scene(m)
    if (m.revived) {
      fx.confetti(b.x, b.y + 2, b.z)
      sound.play('clear', { bus: 'ui', gain: 0.6 })
    }
    showItems()
    if (m.dead) {
      dead = true
      showDeath(!hearts)
    }
  }
  function scene(m) {
    dyn.load(m.dyn)
    flares.set(m.flares)
  }

  // --- What we are told ----------------------------------------------------------------------------
  const hear = {
    place: arrive,
    moved(m) {
      if (hallId(m.stage, m.hall) !== tag) return
      scene(m)
      if (m.reached) hud.setReached((reached = m.reached))
      flare = m.flare
      if (flare) inHand = 'flare'
      showItems()
    },
    snap(m) {
      snaps.push(m)
      if (snaps.length > 24) snaps.shift()
      if (m.d) dyn.load(m.d, true)
    },
    worm(m) {
      foes.happens(m, b)
      if (m.type === 'notice' && m.id === ME) chases++
    },
    caught(m) {
      held = { t: 0, out: m.out }
      hearts = m.hearts
      b.vx = b.vy = b.vz = 0
      b.hook = b.climb = null
      hud.setHearts(hearts, HEARTS)
      sound.play('snap', { gain: 1 })
      sound.play('splash', { gain: 1, rate: 0.75 })
      sound.play('bubbles', { gain: 0.9 })
      view.shake(1)
    },
    pebble: (m) => pebbles.throw(m.x, m.y, m.z, m.yaw, m.pitch),
    flare(m) {
      if (m.by === ME) flares.known(m.n)
      else flares.throw(m, m.yaw, m.pitch, m.left, m.n)
    },
    taken(m) {
      flares.take(m.n)
      if (m.by !== ME) return
      flare = m.left
      inHand = 'flare'
      sound.play('tick')
      showItems()
    },
    stones(m) {
      stones = m.n
      showItems()
    },
    hall(m) {
      dyn.load(m.dyn)
      const at = { x: m.x, z: m.z }
      if (m.type === 'lock') {
        sound.play('lever', { at, reach: 70 })
        sound.play('gate', { gain: m.left ? 0.4 : 1, rate: m.left ? 1.3 : 0.9 })
        fx.confetti(m.x, DECK + 1.6, m.z)
        say(m.left ? `${m.left} more ${m.left === 1 ? 'valve' : 'valves'} to open the exit` : 'The exit is open!', 3.4)
        caption('A valve opens', m.x, m.z)
      } else if (m.type === 'valve') sound.play('lever', { at, reach: 60 })
      else if (m.type === 'snap') {
        sound.play('crack', { at, reach: 34 })
        fx.dust(m.x, DECK, m.z, 10)
      } else if (m.type === 'egg') {
        sound.play('plop', { at, reach: 40, rate: 0.6 })
        sound.play('crack', { at, reach: 34, rate: 1.5, gain: 0.6 })
        fx.dust(m.x, DECK + 0.4, m.z, 9)
        if (Math.hypot(m.x - b.x, m.z - b.z) < 3) say('You broke an egg. It heard that!')
      }
    },
    act(m) {
      const who = crowd.get(m.id)
      if (m.a === 'push') {
        if (m.id !== ME) who?.strokes.push()
        crowd.get(m.to)?.strokes.struck()
        const p = m.to === ME ? b : crowd.get(m.to)?.body
        if (p) sound.play('push', { at: { x: p.x, z: p.z }, reach: 26, gain: m.strong ? 1 : 0.7 })
      } else if (m.a === 'bubble') {
        const from = m.id === ME ? b : who?.body
        if (!from) return
        things.bubble({ x: from.x, y: from.y + 1.4, z: from.z }, m.yaw, foes.foes[m.hit])
        sound.play('bubbles', { at: { x: from.x, z: from.z }, reach: 34 })
      } else if (m.a === 'wheel') {
        const w = dyn.wheels[m.w]
        if (!w) return
        dyn.working = m.w
        if (m.id === ME) working = WHEEL.time
        sound.play('groan', { at: { x: w.x, z: w.z }, reach: 60, rate: 2.2 })
      } else if (m.a === 'hook' && who) sound.play('hiss', { at: { x: who.body.x, z: who.body.z }, reach: 30, rate: 2 })
      else if (m.a === 'cleared' && who) {
        fx.confetti(who.body.x, who.body.y + 2.4, who.body.z)
        sound.play('coin', { at: who.body, reach: 40 })
      }
    },
    // Turned it, or let go of it.
    wheel(m) {
      working = 0
      dyn.working = -1
      if (!m.ok) say('Stay at the wheel until it opens', 1.8)
    },
    pushed(m) {
      if (held || dead) return
      b.vx = m.vx
      b.vz = m.vz
      b.vy = m.up
      b.mode = 'air'
      b.on = null
      b.hook = b.climb = null
      b.dazed = 0.55
      b.sinceGround = 1
      strokes.struck()
      view.shake(0.5)
      if (m.worm) say('It hit the pipe! Jump when it trembles', 3)
      const who = crowd.get(m.by)?.name
      if (who) say(`${who} pushed you!`)
    },
    pushNo(m) {
      const why = { calm: 'No pushing in here', safe: 'They have only just come back', again: 'Not the same one again so soon' }[m.why]
      if (why) say(why, 1.6)
    },
    fix([x, y, z]) {
      const { can } = b
      place(b, x, y, z)
      b.can = can
    },
    checkpoint: () => sound.play('coin', { bus: 'ui' }),
    cleared(m) {
      if (m.progress) progress = m.progress
      if (!m.ok) return // not believed: nothing was paid
      const routes = starsOf(m.stage)
      questNews(m.quests)
      hud.showCleared(nameOf(m.stage), m.time, routes.map((r) => [r, progress.stars[m.stage]?.includes(r)]), m.fresh ?? [], m.coins)
      sound.play('clear', { bus: 'ui' })
      fx.confetti(b.x, b.y + 2.6, b.z)
      view.glide()
      if (m.coins > 0 && bloxity.adsAvailable()) offer = { what: 'double', placement: 'double-coins', text: `Watch a video: +${m.coins} Coins more`, left: 45 }
      if (m.stage === STAGES.length && progress.best[m.stage]) windows.prize(STAR, 'You found the way out!', 'Twenty stages, and daylight at the end of the last tunnel. What lies behind it has no end, and changes every week.', '#ffd951', 9)
      running = 0
      started = false
    },
    endless(m) {
      if (!m.ok) return
      hud.showCleared(`${m.halls} ${m.halls === 1 ? 'hall' : 'halls'} in a row${m.record ? ', your best this week' : ''}`, null, [], [], m.coins, 'Endless')
      sound.play('clear', { bus: 'ui' })
      if (m.record) fx.confetti(b.x, b.y + 2.6, b.z)
    },
    // The save changed, or what it lets us do.
    me(m) {
      const had = progress.highest
      me = m.profile
      progress = me.game
      b.can = m.can
      sight.water = m.can.goggles ? 2.3 : 1
      actor.setItems(me.hand, me.wear, '')
      hud.setCoins(me.coins)
      const day = todays(progress, clock() * 1000)
      const drums = day ? `${day.list.filter((q) => q.paid).length} of ${day.list.length} done` : '?   ?   ?'
      if (drums !== shownDrums) world.setDrums((shownDrums = drums))
      if (solids && progress.highest > had && !solids.byId.gate.off && !gateIsShut()) {
        // Paid: up it goes.
        solids.byId.gate.off = true
        gateUp = 0.001
        sound.play('gate', { gain: 1 })
        view.shake(0.25)
        fx.confetti(0, 3, 1)
      }
      showItems()
      windows.render()
    },
    deal(m) {
      const ERR = { coins: 'Not enough Coins', owned: 'You already have it', full: 'You can not carry more', locked: 'Finish the stage before this one first', saving: 'Saving is not working right now', retry: 'That did not go through. Try again', gone: 'No connection to the hub' }
      if (!m.ok) {
        if (m.action === 'chest' && m.error === 'owned') return (chestShut = false)
        sound.play('no', { bus: 'ui' })
        return say(ERR[m.error] ?? 'That did not work')
      }
      questNews(m.quests)
      if (m.action === 'welcome') {
        if (m.quiet) return
        pages.setAway(m)
        windows.show('away')
        sound.play('clear', { bus: 'ui', gain: 0.6 })
        return
      }
      if (m.action === 'lever') {
        sound.play('gate', { gain: 0.4, rate: 1.6 })
        for (let i = 0; i < 3; i++) setTimeout(() => sound.play('clank', { gain: 0.5, rate: 1.3 + i * 0.2 }), 500 + i * 230)
        return windows.isOpen() ? undefined : windows.show('quests')
      }
      if (m.action === 'find') {
        const l = things.lost
        things.found()
        if (l) fx.confetti(l.x, l.y + 0.6, l.z)
        sound.play('chest', { bus: 'ui' })
        const [title, text] = FINDS[m.stage - 1]
        return windows.prize(RELIC, title, text, '#ffe08a', 6.5)
      }
      if (m.action === 'chest') {
        chestShut = false
        const { got } = m
        sound.play('chest')
        fx.confetti(SPOTS.chest.x + 1, 2.2, SPOTS.chest.z)
        // One more try, for a video.
        if (bloxity.adsAvailable() && !m.again && rerolled !== course.key) offer = { what: 'reroll', placement: 'chest-reroll', text: 'Watch a video: open it again', left: 25 }
        const icon = got.id === 'coins' ? GAME_ICON.coins : GAME_ICON[got.id] ?? pictures.get(got.id) ?? GAME_ICON[{ hookToday: 'hook', jetToday: 'jetpack' }[got.id]] ?? GAME_ICON.pebbles
        windows.prize(icon, got.id === 'coins' ? `+${got.qty} Coins` : got.name, `${got.chance}% chance`, RARITY[got.chance > 20 ? 'common' : got.chance > 9 ? 'uncommon' : 'epic'].color)
      } else if (m.action === 'gate') {
        if (!m.open) say(`${m.left} Coins to go`)
        sound.play('coin', { bus: 'ui' })
      } else if (m.action === 'buy' || m.action === 'gear' || m.action === 'upgrade') sound.play('coin', { bus: 'ui' })
    },
    quest: (m) => questNews(m),
    // The server's word on a video that was watched.
    video(m) {
      if (m.what === 'revive') {
        if (m.ok && !m.saved) videoRevived++
        else if (m.saved) savedRevive = true
        else hud.death.hide(false)
      }
      if (!m.ok) say('That video did not count')
      else if (m.what === 'double') sound.play('coin', { bus: 'ui' })
      else if (m.what !== 'revive' && m.what !== 'reroll') say('Thank you! It is in your backpack')
    },
    // --- Playing as the worm ---
    power(m) {
      power = m.v
      hud.setCount(m.n ? `Caught ${m.n}   +${m.coins} Coins` : 'You are the worm')
    },
    fed(m) {
      say(`Caught! +${m.coins} Coins`, 3)
      sound.play('clear', { bus: 'ui', gain: 0.7 })
    },
    over(m) {
      say(`Everybody has gone home. You caught ${m.catches}.`, 6)
      setTimeout(() => leave?.('over'), 4500)
    },
    used(m) {
      if (m.id === 'energy') {
        boosted = 15
        say('Faster swimming for 15 seconds')
      } else if (m.id === 'oxygen') {
        tankFor = 60
        say('One more minute of air')
      } else if (m.id === 'extraFlare') {
        flare = m.flare
        inHand = 'flare'
        sound.play('strikeFlare')
      } else {
        hearts = m.hearts
        hud.setHearts(hearts, HEARTS)
      }
      if (m.id !== 'extraFlare') sound.play('coin', { rate: 0.7 })
      fx.pickUp(b.x, b.y + 1.4, b.z)
      showItems()
    },
    coin(m) {
      const c = things.take(m.i)
      if (!c) return
      sound.play('coin', { gain: 0.8, rate: 1 + Math.min(0.5, m.n * 0.03) })
      fx.pickUp(c.x, c.y, c.z)
    },
    drain: () => say('The server is restarting', 9),
    lost() {
      hud.setNet('Connection lost. Back to the hub...')
      setTimeout(() => leave?.('lost'), 1800)
    },
  }
  const RELIC = '<svg viewBox="0 0 64 64"><path d="M8 26h48v26H8z" fill="#d9a441" stroke="#11151b" stroke-width="3.4"/><path d="M6 16h52v12H6z" fill="#ffe08a" stroke="#11151b" stroke-width="3.4"/><circle cx="32" cy="32" r="6" fill="#8ff5e2" stroke="#11151b" stroke-width="3"/></svg>'
  function questNews(q) {
    if (!q) return
    for (const d of q.done ?? []) {
      const l = todays(progress, clock() * 1000)?.list.find((x) => x.id === d.id)
      say(`Quest done: ${l ? QUESTS[d.id].text(l.goal, { ...progress, highest: l.stage || progress.highest }) : ''}  +${d.coins} Coins`, 4)
      sound.play('coin', { bus: 'ui' })
    }
    if (q.grand) {
      sound.play('clear', { bus: 'ui' })
      windows.prize(GAME_ICON[q.grand.id] ?? pictures.get(q.grand.id) ?? GAME_ICON.coins, 'Grand Prize!', `+${q.grand.coins} Coins and ${q.grand.name}${q.grand.qty > 1 ? ` x${q.grand.qty}` : ''}`, '#ffd951', 4)
      fx.confetti(b.x, b.y + 2.4, b.z)
    }
  }
  const ofHall = new Set(['snap', 'coin', 'worm', 'pebble', 'flare', 'taken', 'hall', 'act'])
  function listen() {
    for (const [type, m] of link.read()) {
      if (!hear[type] || (ofHall.has(type) && m.h !== tag)) continue
      hear[type](m)
    }
  }
  // Live Boxity events, as the server tells them.
  let knobText = ''
  function readKnobs() {
    knobText = link.knobs
    try {
      b.knobs = knobText ? JSON.parse(knobText) : null
    } catch {
      // Keep the last ones.
    }
  }
  function report(force) {
    if (beast || held || dead || paused) return
    const row = [r2(b.x), r2(b.y), r2(b.z), r2(b.vx), r2(b.vz), r2(b.facing), (b.sprinting ? F.sprint : 0) | (b.mode === 'climb' ? F.climb : 0)]
    const text = row.join()
    const now = performance.now()
    if (!force && text === lastSent && now - lastSentAt < 500) return
    lastSent = text
    lastSentAt = now
    link.send('move', row)
  }

  // Nobody is left with nothing: after 90 s without getting further, the next floor ahead shimmers.
  function clue(dt) {
    if (area !== 'hall' || dead || held || paused) return
    if (b.z < lowest - 3) {
      lowest = b.z
      stuckFor = 0
    } else stuckFor += dt
    // At the bars, with wheels left to find: the nearest of them glints.
    if (dyn.left && (b.z < -course.hall.length + 9 || stuckFor > 60)) {
      if ((clueIn -= dt) > 0) return
      clueIn = 3
      const w = dyn.wheels.filter((q) => !dyn.open[q.k]).sort((p, q) => Math.hypot(p.x - b.x, p.z - b.z) - Math.hypot(q.x - b.x, q.z - b.z))[0]
      if (!w) return
      for (let i = 0; i < 9; i++) fx.glint(w.x + (Math.random() - 0.5) * 1.6, w.y + 1 + Math.random() * 2.4, w.z + (Math.random() - 0.5) * 1.6)
      sound.play('clank', { at: { x: w.x, z: w.z }, reach: 90, gain: 1, rate: 1.4 })
      return
    }
    if (stuckFor < 90 || (clueIn -= dt) > 0) return
    clueIn = 4
    const ahead = course.platforms.filter((p) => p.lane && p.lane !== 'hidden' && p.z < b.z - 4 && p.z > b.z - 26).sort((p, q) => Math.hypot(p.x - b.x, p.z - b.z) - Math.hypot(q.x - b.x, q.z - b.z))[0]
    if (!ahead) return
    const y = (ahead.y ?? DECK) + 0.4
    for (let i = 0; i < 7; i++) fx.glint(ahead.x + (Math.random() - 0.5) * ahead.w * 0.7, y + Math.random() * 1.6, ahead.z + (Math.random() - 0.5) * ahead.d * 0.7)
    sound.play('drip', { at: { x: ahead.x, z: ahead.z }, reach: 44, gain: 1 })
  }

  // --- Things to use with F --------------------------------------------------------------------------
  function findSpot() {
    if (held || dead || b.mode !== 'ground') return ''
    if (!flare && flares.near(b.x, b.y, b.z)?.n) return 'flare'
    const at = (id) => Math.hypot(b.x - SPOTS[id].x, b.z - SPOTS[id].z) < SPOTS[id].r
    if (area === 'hall') {
      rusty = working > 0 ? -1 : dyn.wheels.findIndex((w) => !dyn.open[w.k] && Math.hypot(w.x - b.x, w.z - b.z) < WHEEL.reach && Math.abs(w.y - b.y) < 1.5)
      if (rusty >= 0) return 'lock'
      const i = dyn.valves.findIndex((v) => Math.hypot(v.x - b.x, v.z - b.z) < 2.3)
      wheel = i
      return i >= 0 && !(dyn.valves[i].once && dyn.valves[i].turned) ? 'wheel' : ''
    }
    if (area === 'spawn') return at('valve') && top() > 1 ? 'valve' : at('shop') ? 'shop' : at('quests') ? 'quests' : ''
    if (area !== 'tunnel') return ''
    if (!solids.byId.gate.off && at('gate')) return 'gate'
    if (chestShut && at('chest')) return 'chest'
    return at('desk') ? 'desk' : ''
  }
  const top = () => Math.min(reached, topStage(progress))
  const nameOf = (stage) => STAGES[stage - 1]?.name ?? 'Endless'
  const nearShop = () => area === 'spawn' || area === 'tunnel'
  function openShop() {
    if (!nearShop() || held || dead) return say('The keeper is in the tunnels')
    windows.show('shop')
  }
  let wheel = -1
  let rusty = -1 // the wheel for the way out that is within reach
  let working = 0 // s left of turning it
  const SAY = {
    lock: () => 'Turn the valve: it will hear you',
    wheel: () => 'Turn the water valve',
    shop: () => 'Shop',
    quests: () => (todays(progress, clock() * 1000) ? 'Daily Quests' : 'Pull the lever'),
    desk: () => 'Talk to the keeper',
    chest: () => 'Open the chest',
    gate: () => {
      const left = gateLeft(progress, course.stage - 1)
      return me?.coins ? `Open the gate: ${Math.min(left, me.coins)} of ${left} Coins` : `The gate needs ${left} Coins. Go back`
    },
    flare: () => 'Pick up the flare',
    valve: () => {
      const to = valve >= top() ? 1 : valve + 1
      const best = progress.best[to]
      return `${to === ENDLESS ? 'Turn to Endless' : `Turn to Stage ${to}: ${nameOf(to)}`}${best ? ` (best ${time3(best / 1000)})` : ''}`
    },
  }
  function useItem(id) {
    if (held || dead || paused || shopOpen) return
    const m = me?.medic ?? {}
    const why = (text) => (sound.play('no', { bus: 'ui' }), say(text, 1.6))
    if (id === 'heal') {
      if (hearts >= HEARTS) return why('Your hearts are full')
      const best = (HEARTS - hearts > 1 && m.medkit) || !m.bandage ? 'medkit' : 'bandage'
      if (m[best]) link.send('use', { id: best })
    } else if (id === 'drink') {
      const best = b.mode === 'swim' && m.oxygen ? 'oxygen' : 'energy'
      if ((best === 'energy' ? boosted : tankFor) > 0) return
      if (m[best]) link.send('use', { id: best })
    } else if (b.can?.launcher) {
      if (bubbleIn > 0) return why(`Bubbles again in ${Math.ceil(bubbleIn)} s`)
      bubbleIn = BUBBLE.every
      strokes.throw()
      link.send('bubble', { yaw: r3(view.yaw) })
    } else if (b.can?.hook) {
      if (swings >= HOOK.uses) return why('No more swings in this stage')
      const i = ringAhead()
      if (i < 0) return why('Look at a ring on the ceiling')
      swings++
      const r = things.hooks[i]
      report(true)
      link.send('hook', { i })
      b.hook = { x: r.x, y: r.y, z: r.z, t: 0 }
      b.climb = null
      b.mode = 'air'
      strokes.throw()
      sound.play('hiss', { gain: 0.6, rate: 2 })
      showItems()
    }
  }
  // The ring nearest to the middle of the view, within reach.
  function ringAhead() {
    let best = -1
    let most = 0.86
    const cp = Math.cos(view.pitch)
    things.hooks.forEach((r, i) => {
      const dx = r.x - b.x
      const dy = r.y - b.y - BODY.eye
      const dz = r.z - b.z
      const d = Math.hypot(dx, dy, dz)
      if (Math.hypot(dx, dz) > HOOK.reach || d < 3) return
      const k = (-Math.sin(view.yaw) * cp * dx + Math.sin(view.pitch) * dy - Math.cos(view.yaw) * cp * dz) / d
      if (k > most) {
        most = k
        best = i
      }
    })
    return best
  }
  function useSpot() {
    if (spot === 'shop' || spot === 'desk') return windows.show('shop')
    if (spot === 'quests') return todays(progress, clock() * 1000) ? windows.show('quests') : pages.roll()
    if (spot === 'lock') return report(true), link.send('turn', { w: rusty })
    if (spot === 'wheel') return link.send('turn', { i: wheel })
    if (spot === 'chest') return link.send('chest', {})
    if (spot === 'gate') return link.send(me?.coins ? 'gate' : 'home', {})
    if (spot === 'flare') {
      const f = flares.near(b.x, b.y, b.z)
      if (f?.n) link.send('take', { n: f.n })
    } else if (spot === 'valve') {
      valve = valve >= top() ? 1 : valve + 1
      world.setValve(String(valve))
      sound.play('lever', { gain: 0.8 })
      sound.play('gate', { gain: 0.5, rate: 0.8 })
      turning = 0.9 // the water in the pipes settles; then the tunnel leads there
    }
  }

  function resize() {
    renderer.setSize(innerWidth, innerHeight)
    view.resize(innerWidth, innerHeight)
    fx.resize(innerHeight * renderer.getPixelRatio(), camera.fov)
  }
  addEventListener('resize', resize)
  resize()

  function throwItem(id) {
    if (beast) return void (strikeNow = true)
    if (throwIn > 0 || held || dead || b.under || b.mode === 'climb') return
    const eye = { x: b.x, y: b.y + BODY.eye, z: b.z }
    if (shopOpen) return
    // The flare in your hand is out: light another, if there is one.
    if (id === 'flare' && !flare) return me?.game.gear.extraFlare && !b.under ? link.send('use', { id: 'extraFlare' }) : undefined
    if (id !== 'flare' && !stones && !(me?.game.gear.pebbles > 0)) return
    report(true)
    link.send('throw', { k: id, x: r3(eye.x), y: r3(eye.y), z: r3(eye.z), yaw: r3(view.yaw), pitch: r3(view.pitch) })
    if (id === 'flare') {
      flares.throw(eye, view.yaw, view.pitch, flare)
      flare = 0
      known.add('flare')
    } else {
      if (stones > 0) stones--
      else me.game.gear.pebbles--
      pebbles.throw(eye.x, eye.y, eye.z, view.yaw, view.pitch)
      known.add('throw')
    }
    inHand = id
    throwIn = PEBBLE.cooldown
    strokes.throw()
    sound.play('stroke', { gain: 0.6, rate: 1.7 })
    showItems()
  }
  // Whoever stands nearest in front of us.
  function victim() {
    let best = null
    let bestD = PUSH.reach
    if (area !== 'hall' || held || dead) return null
    for (const m of crowd.mates.values()) {
      if (!m.seen) continue
      const dx = m.body.x - b.x
      const dz = m.body.z - b.z
      const d = Math.hypot(dx, dz)
      if (d > bestD || Math.abs(m.body.y - b.y) > 1.6) continue
      if (d > 0.8 && (-Math.sin(view.yaw) * dx - Math.cos(view.yaw) * dz) / d < 0.2) continue
      best = m
      bestD = d
    }
    return best
  }
  function pushSomebody(strong) {
    if (pushIn > 0 || held || dead) return
    const m = victim()
    if (!m) return area === 'hall' ? undefined : say('No pushing in here', 1.6)
    pushIn = 0.6
    strokes.push()
    sound.play('stroke', { gain: 0.5, rate: 1.4 })
    if (me?.hand === 'trident') for (let i = 0; i < 14; i++) fx.spark(b.x - Math.sin(view.yaw) * (0.8 + i * 0.12), b.y + 1.3, b.z - Math.cos(view.yaw) * (0.8 + i * 0.12), 1)
    if (me?.hand === 'noodle') sound.play('quack', { rate: 0.45, gain: 0.7 })
    report(true)
    link.send('push', { to: m.id, power: !!strong })
  }
  function flareHit(kind, f) {
    const at = { x: f.x, z: f.z }
    if (kind === 'water') {
      sound.play('fizzle', { at, reach: 36 })
      ripples.splash(f.x, f.z, 1.6)
      fx.splash(f.x, f.z, 0.05)
    } else if (kind === 'solid') sound.play('tick', { at, reach: 26, rate: 0.7, gain: 0.7 })
    else if (kind === 'out') sound.play('fizzle', { at, reach: 20, gain: 0.5 })
  }
  function pebbleHit(kind, x, z, hits) {
    if (kind === 'water') {
      sound.play('plop', { at: { x, z }, reach: 45 })
      ripples.splash(x, z, 1.8)
      fx.splash(x, z, 0)
    } else if (hits < 3) sound.play('tick', { at: { x, z }, reach: 28, gain: 0.8 / (hits + 1), rate: 0.9 + Math.random() * 0.3 })
  }
  const others = {
    splash(m) {
      ripples.splash(m.body.x, m.body.z, 2.6)
      fx.splash(m.body.x, m.body.z, 0.25)
      sound.play('splash', { at: { x: m.body.x, z: m.body.z }, reach: 34, gain: 0.7, rate: 1.15 })
    },
    step(m, d) {
      const at = { x: m.body.x, z: m.body.z }
      if (m.body.mode === 'ground') sound.play('step', { at, reach: 16, gain: 0.35, rate: 0.9 + Math.random() * 0.2 })
      else if (m.body.mode === 'swim') {
        sound.play('stroke', { at, reach: 24, gain: m.body.sprinting ? 0.7 : 0.4 })
        if (!m.body.under) ripples.add(m.body.x, m.body.z, m.body.sprinting ? 2 : 1.4, 1.3, m.body.sprinting ? 0.7 : 0.42)
        else if (d < 14) fx.bubbles(m.body.x, m.body.y + 1.5, m.body.z, 2)
      }
    },
  }

  // The next bell along the way ahead rings, so that ears find what eyes can't.
  function ringBells(dt) {
    if ((bellIn -= dt) > 0) return
    bellIn = 1.5
    const ahead = course.bells.filter((q) => q.z < b.z - 2 && q.z > b.z - 44 && Math.hypot(q.x - b.x, q.z - b.z) < 42).sort((p, q) => q.z - p.z)
    if (!ahead.length) return
    const q = ahead[bellAt++ % Math.min(3, ahead.length)]
    const d = Math.hypot(q.x - b.x, q.z - b.z)
    sound.play('bell', { at: { x: q.x, z: q.z }, reach: 50, gain: 0.9, rate: 1.15 - d * 0.006 })
    fx.glint(q.x, q.y + 2.2, q.z - 0.4)
    caption('A bell', q.x, q.z)
  }
  // Grates breathe steam before and while they throw.
  function blow(dt, time) {
    if ((ventOn -= dt) > 0) return
    ventOn = 0.05
    for (const p of course.platforms) {
      if (!p.vent || Math.hypot(p.x - b.x, p.z - b.z) > 45) continue
      if (blows(p.vent, time)) {
        for (let i = 0; i < 3; i++) fx.steam(p.x + (Math.random() - 0.5) * 1.8, p.y + 0.1 + Math.random() * 1.5, p.z + (Math.random() - 0.5) * 1.8, 0, 0)
        if (!p.loud) sound.play('hiss', { at: { x: p.x, z: p.z }, reach: 26, gain: 0.7 })
        p.loud = true
      } else {
        p.loud = false
        if (blows(p.vent, time + 0.6) && Math.random() < 0.6) fx.steam(p.x, p.y + 0.1, p.z, 0, 0)
      }
    }
    for (const w of course.walls ?? []) {
      if (!w.blink) continue
      const on = !solids.byId[w.id].off
      if (on && !w.loud) sound.play('hiss', { at: { x: w.x, z: w.z }, reach: 24, gain: 0.6, rate: 0.8 })
      w.loud = on
    }
  }

  // Small things that never stop: drips, steam from the old joints, bubbles, dust in the light.
  function ambient(dt) {
    every += dt
    if (every < 0.12) return
    every = 0
    const eye = camera.position
    if (eye.z > 20) {
      const s = Math.random() < 0.5 ? -1 : 1
      fx.steam(s * 5.35, 5.1, 26.2, s * -0.2, 0.35)
      if (Math.random() < 0.4) fx.steam(s * 10.2, 5.8, 32.6, s * -0.5, 0)
      if (Math.random() < 0.1) fx.drip((Math.random() - 0.5) * 18, 9.2, 35.4)
      if (Math.random() < 0.5) fx.mote(1.5 + (Math.random() - 0.5) * 8, 2 + Math.random() * 6, 38 + (Math.random() - 0.5) * 8)
    } else {
      const x = eye.x + (Math.random() - 0.5) * 34
      const z = Math.min(-2, Math.max(-course.hall.length + 2, eye.z + (Math.random() - 0.5) * 34))
      if (Math.random() < 0.35) fx.drip(x, 9 + Math.random() * 6, z)
      if (Math.random() < 0.6) fx.mote(eye.x + (Math.random() - 0.5) * 16, 1 + Math.random() * 6, eye.z + (Math.random() - 0.5) * 16)
      if (eye.y < solids.water.y) fx.bubbles(eye.x + (Math.random() - 0.5) * 9, -4.8, eye.z + (Math.random() - 0.5) * 9, 1, 0.1)
      if (chestShut && area === 'tunnel') fx.glint(SPOTS.chest.x + 1.2, 1.5, SPOTS.chest.z)
      if (pebbles.ready && stones < PEBBLE.most) fx.glint(pebbles.at.x, 1, pebbles.at.z)
      foes.breathe(eye.y, solids.water.y)
    }
    if (b.under && b.air < SWIM.air * 0.35) fx.bubbles(b.x, b.y + 1.6, b.z, 1)
  }

  function hints() {
    const t = controls.touch
    if (noteFor > 0) return note
    if (beast) return t ? 'Swim close to a swimmer, then the pebble button strikes' : 'Swim close to a swimmer, then click to strike. Shift: faster. C: rise and stare'
    if (held || dead) return ''
    if (area === 'spawn' && !known.has('go')) return t ? 'Left thumb: move. Right side: look.' : 'WASD: move. Click, then move the mouse to look.'
    if (working > 0) return `Turning the valve... ${Math.ceil(working)}`
    if (hunted && chases <= 2) return 'It heard you! Get out of the water!'
    if (b.mode === 'swim' && swamOnce < 2.5) return 'Swim at an edge to climb out'
    if (b.mode === 'swim' && swamOnce < 6 && !known.has('dive')) return t ? 'Arrow button: dive, to be quieter' : 'Hold C: dive, to be quieter. Shift: swim faster, but loud'
    if (area === 'hall' && dyn.left && b.z < -course.hall.length + 9) return `The exit is barred: ${dyn.left} more ${dyn.left === 1 ? 'valve' : 'valves'} to find. Listen for the clank`
    if (area === 'hall' && course.stage === 1 && running < 9) return 'Find 3 valves to open the exit. Bubbles in a gap? Wait before you jump'
    if (area === 'hall' && b.on?.pipe && !known.has('pipe') && running < 90) return 'If the pipe trembles, jump!'
    if (area === 'hall' && flare && !known.has('flare') && running > 3 && running < 12) return t ? 'Flare button: throw your light ahead, then pick it up again' : '2: throw your light ahead, then pick it up again'
    if (area === 'hall' && b.mode === 'ground' && stones && !known.has('throw') && running > 4 && running < 14) return t ? 'Pebble button: a splash far away draws it off' : 'Click: throw a pebble. A splash far away draws it off'
    return ''
  }

  async function reviveByVideo() {
    hud.death.hide(true)
    const r = await bloxity.watchRevive()
    if (r.token) return link.send('video', { what: 'revive', token: r.token }) // still hidden while it is checked
    hud.death.hide(false)
    say(bloxity.videoTrouble(r))
  }
  async function takeOffer() {
    const o = offer
    if (!o) return
    offer = null
    hud.setOffer(null)
    if (o.what === 'reroll') rerolled = course.key
    const r = o.item ? await bloxity.watchItem(o.item) : await bloxity.rewardedAd(o.placement)
    if (r.token) link.send('video', { what: o.what, token: r.token })
    else say(bloxity.videoTrouble(r))
  }
  // Now and then, at a calm moment, Boxity lets the game offer one of the items that cost a video.
  async function maybePopup() {
    popupIn = 12
    if (offer || shopOpen || link.solo || dead || held || paused || !nearShop() || running) return
    const turn = await bloxity.popupTurn()
    const item = turn?.items.find((i) => i.kind !== 'permanent' || !me?.skins.includes('toxic'))
    if (!item || offer || shopOpen) return
    offer = { what: item.id, item: item.id, popup: true, text: `${item.name} free: ${me?.videos[item.id] ?? 0}/${item.videos} videos`, left: turn.seconds }
  }
  function showDeath(out) {
    windows.close(true)
    const saves = []
    if (savedRevive) saves.push({ label: 'Use your saved revive', video: true, use: () => ((savedRevive = false), link.send('savedRevive', {})) })
    else if (!link.solo) {
      // Boxity's admins decide whether, and how often a run.
      void bloxity.revivesPerRun().then((n) => {
        if (!dead || !hud.death.open || videoRevived >= n) return
        hud.death.show({ left: hearts, of: HEARTS, out, saves: [{ label: 'Watch a video: get up again', video: true, use: reviveByVideo }, ...saves] })
      })
    }
    if (me?.medic.lifebuoy) saves.push({ label: `Use a Lifebuoy (${me.medic.lifebuoy})`, use: () => link.send('use', { id: 'lifebuoy' }) })
    hud.death.show({ left: hearts, of: HEARTS, out, saves })
  }
  // Dragged down, face to face with it. Shorter than two seconds.
  function beHeld(dt) {
    held.t += dt
    const foe = foes.near(b.x, b.z)
    const k = 1 - Math.exp(-9 * dt)
    b.mode = 'swim'
    b.on = null
    if (foe) {
      const n = foe.view.now
      b.x += (n.x + Math.sin(n.yaw) * 2.7 - b.x) * k
      b.z += (n.z + Math.cos(n.yaw) * 2.7 - b.z) * k
      b.y += (n.y - 1.75 - b.y) * k
      b.facing = wrap(n.yaw + Math.PI)
      view.pull(wrap(n.yaw), 0.05, 1 - Math.exp(-8 * dt))
    }
    b.under = b.y + BODY.eye < solids.water.y
    hud.setDark(clamp01((held.t - 0.75) / 0.8))
    if (held.t < GRAB) return
    dead = true
    document.exitPointerLock?.()
    showDeath(held.out)
    held = null
  }

  // Playing as the worm: the server moves it, by the same rules as ever; we say where to.
  let steerIn = 0
  function beWorm(dt, time) {
    solids.setTime(time)
    b.landed = b.splash = b.swum = 0
    b.jumped = b.climbed = b.boosted = false
    b.mode = 'swim'
    b.under = false
    const f = foes.foes[0]
    if (f?.view.group.visible) {
      const n = f.view.now
      b.x = n.x
      b.z = n.z
      b.y = solids.water.y - 0.6
    }
    if (input.jump) strikeNow = true
    if ((steerIn -= dt) > 0) return
    steerIn = SEND
    link.send('steer', [r2(input.x), r2(input.z), input.sprint ? 1 : 0, strikeNow ? 1 : 0, input.dive ? 1 : 0])
    strikeNow = false
  }

  // The first thing said is where we are.
  link.update(0)
  listen()
  if (!course) arrive({ stage: 1, hall: 0, ...SPAWN_POINT, hearts: HEARTS, stones: 3, flare: 0, dyn: { f: [], v: [], e: [], y: 0 }, flares: [] })
  // Everything the graphics chip needs is prepared now, not when the worm first shows itself.
  renderer.compile(world.scene, camera)
  world.upload(renderer)

  let last = performance.now()
  let tenth = 0
  function frame(now) {
    const t0 = performance.now()
    const gap = now - last
    last = now
    const dt = Math.min(0.1, gap / 1000)
    if (dt <= 0) return
    link.update(dt)
    listen()
    const time = clock()

    const [dx, dy, zoom] = controls.takeLook()
    if (!held) view.look(dx, dy)
    if (zoom) view.zoom(zoom)
    controls.read(input, view.yaw, b)
    if (shopOpen && !pilot) input.x = input.z = 0, (input.jump = input.hold = input.sprint = input.dive = false)
    b.swimBoost = boosted > 0 ? 1.35 : 1
    if (tankFor > 0 || (b.can?.snorkel && b.y > solids.water.y - 2.3)) b.air = Math.max(b.air, Math.min(b.air + dt * 2, SWIM.air * (b.can?.air ?? 1)))
    if (pilot) {
      pilot.update(b, input, solids, dt)
      if (pilot.done) pilot = null
      else if (Math.hypot(input.x, input.z) > 0.1) {
        const want = Math.atan2(-input.x, -input.z)
        view.set(view.yaw + wrap(want - view.yaw) * Math.min(1, dt * 5), -0.1)
      }
    }
    if (beast) beWorm(dt, time)
    else if (held) {
      solids.setTime(time)
      beHeld(dt)
    } else if (!dead && !paused) move(b, input, solids, time, dt)
    else {
      solids.setTime(time)
      b.landed = b.splash = 0
      b.jumped = b.climbed = false
    }

    const nowIn = beast ? 'hall' : areaOf(b.x, b.z, course)
    if (nowIn !== area) {
      if (nowIn === 'hall' && !started) {
        started = true
        hud.title(course.of === Infinity ? `Endless  ${course.index + 1}` : course.of > 1 ? `${course.name}  ${course.index + 1}/${course.of}` : course.name)
      }
      if (nowIn === 'exit') report(true)
      view.suggest(!beast && nowIn !== 'spawn' && !(nowIn === 'tunnel' && world.room.visible))
      area = nowIn
    }
    if (!beast && b.z < -course.hall.length - 3) goOn()
    sentIn -= dt
    if (sentIn <= 0) {
      sentIn = SEND
      report(false)
    }
    if (area === 'hall' || area === 'exit' || gone) buildNext(area === 'exit' ? 12 : 2.5)
    if (next?.view) {
      // The next hall is only drawn once it could be seen, and its worm's map is made before it is needed.
      next.view.group.visible = b.z < -course.hall.length + 60
      if (!next.ready) {
        next.ready = true
        link.core?.prepare(next.course.stage, next.course.index)
      }
    }
    // The one just left is let go once the shutter hides it.
    if (gone && here.down >= 1) {
      gone.dispose()
      gone = null
    }
    if (turning > 0 && (turning -= dt) <= 0 && valve !== course.stage) link.send('valve', { stage: valve })
    if (started && !dead && !held && !paused) running += dt
    safeFor = Math.max(0, safeFor - dt)
    boosted = Math.max(0, boosted - dt)
    if (offer && (offer.left -= dt) <= 0) offer = null
    if ((popupIn -= dt) <= 0) void maybePopup()
    clue(dt)
    working = Math.max(0, working - dt)
    tankFor = Math.max(0, tankFor - dt)
    if (bubbleIn > 0 && (bubbleIn -= dt) <= 0) showItems()
    if (gateUp > 0 && here.gate.visible) {
      gateUp = Math.min(1, gateUp + dt / 1.5)
      here.gate.position.y = DECK + gateUp * gateUp * 7.6
      if (gateUp === 1) here.gate.visible = false
    }
    if (nearShop() && !photo) {
      photo = {}
      void import('../hub/photo.js').then((p) => (photo = p))
    }
    if (wanted.size && nearShop() && (shopOpen || Math.random() < 0.15)) takePicture()
    noteFor = Math.max(0, noteFor - dt)

    // Everybody else, a moment ago: between the two moments that surround it.
    const then = time - link.delay
    while (snaps.length > 2 && snaps[1].t <= then) snaps.shift()
    const from = snaps[0]
    const to = snaps[1] ?? from
    const k = to && to !== from ? clamp01((then - from.t) / Math.max(0.001, to.t - from.t)) : 1
    foes.draw(dt, snaps, k, time, solids.water.y, b, dead, !!held)
    crowd.sync(link.players, ME, clock)
    if (link.players) {
      let who = null
      for (const [id, p] of link.players) if (p.monster) who = p, id !== ME && !wormName && say(`${p.name} is playing the worm!`, 5)
      if ((who?.name ?? '') !== wormName) {
        wormName = who?.name ?? ''
        foes.wear(SKINS[who?.skin]?.color)
      }
    }
    crowd.update(dt, from, to, k, from ? from.t + (to.t - from.t) * k : time, time, course, solids, camera.position, ME, others)
    everybody.length = held || dead ? 0 : 1
    if (everybody.length) everybody[0] = b
    for (const m of crowd.mates.values()) if (m.seen && m.on) everybody.push(m)
    if (!paused) {
      dyn.step(dt, time, everybody)
      dyn.events.length = 0
    }
    // Lights that fail in a rhythm: a flicker first, then nothing.
    if (course.blackout && !link.lightsOut) {
      const { period, dark } = course.blackout
      const at = ((time % period) + period) % period
      const out = at > period - dark
      const warn = !out && at > period - dark - 1.4 && Math.sin(time * 34) > 0.1 ? 0.6 : 0
      const want = out ? 1 : warn
      if (out && !blind) sound.play('clank', { gain: 0.8, rate: 0.6 })
      blind = out
      night += (want - night) * (1 - Math.exp(-(want > night ? 22 : 5) * dt))
    }
    if (course.bells && area === 'hall') ringBells(dt)
    if (area === 'hall' || area === 'tunnel') blow(dt, time)
    hunted = foes.hunts(ME) && !held && !dead
    if (beast) mood.fear = mood.chase = mood.panic = 0, (mood.dread = 0.4)
    else foes.feel(dt, b, area === 'hall', night, !!held, dead)

    // Things that happened to the player
    const speed = Math.hypot(b.vx, b.vz)
    if (b.jumped) sound.play('jump')
    // The hats: no use at all, on purpose.
    if (b.jumped && me?.wear === 'duck') sound.play('quack', { gain: 0.8, rate: 0.9 + Math.random() * 0.3 })
    if (me?.wear === 'finhat' && b.mode === 'swim' && speed > 1.5 && Math.random() < dt * 14) fx.spray(b.x - Math.sin(b.facing) * 0.4, solids.water.y + 0.1, b.z - Math.cos(b.facing) * 0.4, 1)
    if (b.landed > 5) fx.dust(b.x, b.y, b.z, 5)
    if (b.landed > 3) sound.play('land', { gain: Math.min(1, b.landed / 12) })
    if (b.splash > 1) {
      ripples.splash(b.x, b.z, 2.6)
      fx.splash(b.x, b.z, Math.min(0.4, b.splash / 26))
      sound.play('splash', { gain: Math.min(1, 0.4 + b.splash / 14), rate: 1.15 })
    }
    if (b.boosted) {
      fx.steam(b.x, b.y + 0.7, b.z, 0, 0)
      if (Math.random() < dt * 9) sound.play('hiss', { gain: 0.5, rate: 1.7 })
    }
    if (b.climbed) {
      sound.play('climb', { gain: 0.8 })
      fx.spray(b.x, b.y + 0.8, b.z, 9)
    }
    stride += (b.mode === 'ground' ? speed : b.mode === 'swim' ? speed * 1.2 : 0) * dt
    if (stride > 2.2 && !held && !dead) {
      stride = 0
      if (b.mode === 'ground') sound.play(damp > 0 ? 'wet' : 'step', { gain: 0.5, rate: 0.9 + Math.random() * 0.2 })
      else {
        sound.play('stroke', { gain: b.under ? 0.25 : b.sprinting ? 0.9 : 0.55, rate: 0.85 + Math.random() * 0.3 })
        if (b.under) fx.bubbles(b.x, b.y + 1.5, b.z, 2)
        else ripples.add(b.x, b.z, b.sprinting ? 2 : 1.4, 1.3, b.sprinting ? 0.7 : 0.42)
      }
    }
    if (b.mode === 'swim') swamOnce += dt
    damp = b.mode === 'swim' ? 6 : Math.max(0, damp - dt) // wet feet for a while
    if (speed > 2 && b.z < SPAWN_POINT.z - 5) known.add('go')
    if (b.under) known.add('dive')
    throwIn = Math.max(0, throwIn - dt)
    pushIn = Math.max(0, pushIn - dt)
    pileIn = Math.max(0, pileIn - dt)
    pebbles.ready = pileIn === 0 && area !== 'spawn'
    if (pebbles.ready && stones < PEBBLE.most && b.mode === 'ground' && Math.hypot(b.x - pebbles.at.x, b.z - pebbles.at.z) < 1.4) {
      link.send('pile', {})
      pileIn = PEBBLE.pileEvery
      sound.play('tick', { gain: 1 })
      sound.play('coin', { gain: 0.5 })
      fx.pickUp(pebbles.at.x, 1, pebbles.at.z)
    }
    pebbles.update(dt, solids, pebbleHit)
    if (flare) {
      flare = Math.max(0, flare - (paused || area === 'spawn' || area === 'tunnel' ? 0 : dt))
      if (b.under) flare = 0
      if (!flare) {
        sound.play('fizzle', { gain: 0.6 })
        showItems()
      }
    }
    mood.flare = flares.update(dt, time, solids, flare && !held && !dead ? { x: b.x, y: b.y, z: b.z, yaw: view.yaw, left: flare, first: view.inside } : null, crowd.flares)
    if (b.mode !== lastMode) {
      lastMode = b.mode
      showItems()
    }
    things.update(dt, time, !!b.can?.hook, b, b.hook)
    if (b.can?.light && !held && !dead) {
      const cp = Math.cos(view.pitch)
      air.uTorch.value.set(b.x + Math.cos(view.yaw) * 0.4, b.y + 1.35, b.z - Math.sin(view.yaw) * 0.4, area === 'spawn' ? 0 : 1)
      air.uTorchTo.value.set(-Math.sin(view.yaw) * cp, Math.sin(view.pitch), -Math.cos(view.yaw) * cp)
    } else air.uTorch.value.w = 0
    spot = findSpot()

    // The avatar
    actor.group.position.set(b.x, b.y + Math.sin(Math.min(1.4, strokes.lean)) * 0.75, b.z)
    actor.group.rotation.set(strokes.lean, b.facing, 0, 'YXZ')
    pose.grounded = b.mode !== 'air'
    pose.speed = b.mode === 'ground' ? speed : 0
    pose.verticalVelocity = b.vy
    actor.setHidden(beast || view.inside || dead)
    actor.update(dt, pose)
    strokes.update(dt, b, mood.fear, time)

    if (!view.calm && !held && !dead) foes.pull(dt, b, !dx && !dy)
    view.update(dt, b, solids)
    // The keeper is seen at whichever counter is nearer.
    const far = next?.view && camera.position.z < -course.hall.length * 0.6 ? next.view : here
    world.update(dt, time, here, [next?.view, gone], solids, camera.position, b, night, far, dyn)
    ambient(dt)
    fx.update(dt)
    sound.update(dt, time, { x: camera.position.x, z: camera.position.z, yaw: view.yaw, under: camera.position.y < solids.water.y && camera.position.z < 0 && camera.position.z > -course.hall.length }, mood, dead ? 0 : mood.fear, area)
    hud.setFear(dead || held ? 0 : view.calm ? mood.fear * 0.7 : mood.fear * (0.82 + 0.18 * Math.sin(time * (5 + mood.fear * 6))))
    camera.updateMatrixWorld()
    markers.update(crowd.mates, link.players?.get(ME)?.party ?? '', camera, dead || !!held)

    tenth += dt
    if (tenth > 0.06) {
      tenth = 0
      if (!beast) hud.setTime(running)
      hud.setAir(b.air / (SWIM.air * (b.can?.air ?? 1)))
      if (beast) hud.setStamina(power, power < 0.3)
      else hud.setStamina(b.stamina / (SWIM.stamina * (b.can?.stamina ?? 1)), b.tired)
      hud.hint(hints())
      hud.setLocks(area === 'hall' && !beast ? dyn.open : [])
      hud.setPrompt(spot && !shopOpen ? SAY[spot]() : '', spot && !controls.touch ? 'F' : '')
      controls.setPush(!!victim())
      hud.setShop(nearShop() && !beast)
      hud.setOffer(offer && !shopOpen && !dead ? offer.text : null)
      if (link.knobs !== knobText) readKnobs()
      hud.setGoal(me && nearShop() && !beast ? nearestGoal(me, clock() * 1000, gateLeft) : '')
      if (link.status !== 'gone') hud.setNet(link.status === 'reconnecting' ? 'Reconnecting...' : link.solo && leave ? 'Playing alone: progress is not saved' : '')
    }
    renderer.info.reset() // counts the mirror as well
    renderer.render(world.scene, camera)
    overlay.frame(gap, performance.now() - t0, () => {
      const w = foes.first()
      return `${area} ${b.mode}  ${speed.toFixed(1)} m/s\n${b.x.toFixed(1)}, ${b.y.toFixed(1)}, ${b.z.toFixed(1)}${w ? `\nworm ${w.state} ${Math.hypot(w.x - b.x, w.z - b.z).toFixed(0)} m` : ''}${link.solo ? '' : `\nping ${link.rtt.toFixed(0)}  behind ${(link.delay * 1000).toFixed(0)} ms  players ${crowd.mates.size + 1}`}`
    })
  }

  return {
    frame,
    resize,
    // preset: config.js GRAPHICS_PRESETS; high: also mirror the hall in the water.
    setQuality(preset, high) {
      world.setQuality(preset, high)
      fx.setAmount(preset.particles)
      renderer.info.autoReset = false
    },
    // For the test page only.
    debug: {
      body: b, view, world, overlay, hud, fx, camera, sound, pebbles, flares, foes, crowd, link, mood, input,
      windows, things, useItem,
      get me() { return me },
      get progress() { return progress },
      get solids() { return solids },
      get dyn() { return dyn },
      get course() { return course },
      get next() { return next },
      get here() { return here },
      get snaps() { return snaps },
      stats: () => ({ ...overlay.last, stage: course.stage, hall: course.index, area, mode: b.mode, done: area === 'exit', dead, held: !!held, running, hearts, stones, flare, fear: mood.fear, worm: foes.first()?.state, next: !!next?.view, spot, mates: crowd.mates.size, seen: [...crowd.mates.values()].filter((m) => m.seen).length, ping: link.rtt, delay: link.delay, net: link.status }),
      auto(id) {
        // The pilot does not look for wheels.
        if (link.core) for (const w of link.core.hallOf(link.core.players.get(ME)).dyn.wheels) link.core.hallOf(link.core.players.get(ME)).dyn.unlock(w.k, w)
        const r = course.routes.find((x) => x.id === id)
        pilot = new Pilot([...(b.z > 20 ? [[0, 28]] : []), [0, 6], [r.path[0][0] * 0.3, -3], ...r.path, [course.hall.exit.x, -course.hall.length - 5]])
      },
      // Only where the rules run in this page:
      goTo(stage, hall = 0) {
        const p = link.core.players.get(ME)
        p.progress.highest = Math.max(p.progress.highest, stage)
        link.core.enter(p, stage, hall)
      },
      at(x, y, z, yaw) {
        const { can } = b
        place(b, x, y, z)
        b.can = can
        Object.assign(link.core?.players.get(ME) ?? {}, { x, y, z })
        if (yaw !== undefined) view.set(yaw)
      },
    },
    dispose() {
      removeEventListener('resize', resize)
      if (liveView === view) liveView = null
      for (const f of offs) f?.()
      keepCursor()
      controls.dispose()
      sound.dispose()
      overlay.dispose()
      hud.dispose()
      actor.dispose()
      crowd.dispose()
      pebbles.dispose()
      flares.dispose()
      sight.water = 1
      foes.dispose()
      things.dispose()
      windows.dispose()
      fx.dispose()
      world.dispose()
      renderer.info.autoReset = true
      renderer.renderLists.dispose()
    },
  }
}
