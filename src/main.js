// Start-up and the hub's main loop. Boot: Boxity SDK -> renderer -> world -> first frame -> server,
// windows and sound (each loaded only when needed).
import { NoToneMapping, PerspectiveCamera, SRGBColorSpace, Vector2, Vector3, WebGLRenderer } from 'three'
import { CAMERA, COARSE_POINTER, FONT_FAMILY, GAME_TITLE, NET } from './config.js'
import * as bloxity from './bloxity.js'
import { audio } from './audio/audio.js'
import { addShake, setCameraSensitivity, setShakeAllowed, setZoom, setZoomNudge, turnCamera, updateCamera } from './camera.js'
import { inputState, install as installInput, onKey, onTap } from './input.js'
import { installTouch } from './touch.js'
import { escFreedPointer, freePointer, installPointer, keepPointerFree } from './pointer.js'
import { placePlayer, player, respawn, setMovement, updatePlayer } from './player.js'
import { onPref } from './prefs.js'
import { connectHub, inMatch, startMatch } from './match.js'
import './game/runner.js' // the game behind the doors, loaded when a match starts
import { dropForTest, lookJson, net, playerName } from './net/net.js'
import { Actor } from './avatar/actor.js'
import { buildWorld } from './hub/world.js'
import { createQuality } from './hub/quality.js'
import { hash } from './hub/people.js'
import { onGrass } from './hub/room.js'
import { CRATES, FREE_GIFT, MONSTER_GAME, PARTY } from './shared/economy.js'
import { DOOR, DOORS, HALL, SPOTS, exitSpot, onPad, padCentre, roomSlot } from './shared/layout.js'
import { isUnlocked, newProfile, winsNeeded } from './shared/rules.js'
import { createHud } from './ui/hud.js'
import { hms } from './ui/dom.js'

// --- Loading screen: each finished step moves the bar ------------------------------------------------
const STEPS = 6
let step = 0
const bar = document.getElementById('bar')
const loadText = document.getElementById('load-text')
function progress(message) {
  step++
  bar.style.width = `${Math.min(100, (step / STEPS) * 100)}%`
  loadText.textContent = message
  bloxity.loadingStep(message)
  return new Promise((r) => setTimeout(r, 0)) // let it draw
}

bloxity.init()
await progress('Filling the pool')

const renderer = new WebGLRenderer({ antialias: !COARSE_POINTER, powerPreference: 'high-performance', stencil: false })
renderer.outputColorSpace = SRGBColorSpace
renderer.toneMapping = NoToneMapping
document.body.prepend(renderer.domElement)
const camera = new PerspectiveCamera(CAMERA.fov, 1, 0.15, 120)

const world = await buildWorld(renderer, bloxity.emoteClip, progress)
const { fx, doors, people, trail, boards } = world
const quality = createQuality(renderer, (preset) => {
  world.setQuality(preset)
  resize()
})

function resize() {
  renderer.setSize(innerWidth, innerHeight)
  camera.aspect = innerWidth / innerHeight
  // Keep a decent view to the sides on upright phones.
  camera.fov = camera.aspect < 0.8 ? CAMERA.fov + 8 : CAMERA.fov
  camera.updateProjectionMatrix()
  fx.resize(innerHeight * renderer.getPixelRatio(), camera.fov)
}
addEventListener('resize', resize)
quality.set(bloxity.settings.graphics_quality)

installInput(renderer.domElement)
installPointer(renderer.domElement)
installTouch()
audio.install()
audio.music('hub')
audio.emitter('water', -1.5, 21, 26, 0.9)

// --- The local player ----------------------------------------------------------------------------------
let profile = newProfile()
let ready = false // the server has told us who we are
const me = new Actor(world.scene, { seed: hash(playerName()) })
const myInput = { grounded: true, speed: 0, verticalVelocity: 0, turn: 0 }

async function dressMe() {
  const look = bloxity.myLook()
  await me.dress(look)
  void bloxity.walkClip(look.equipped?.walkId).then((clip) => me.setWalk(clip))
  net.send('look', { outfitKey: look.outfitKey, equipped: lookJson(look) })
}
const dressed = dressMe().catch((err) => console.warn('[avatar]', err)) // never worth missing the game for
let account = null
bloxity.subscribeAuth(({ ready: settled, user }) => {
  if (!settled) return
  const id = user?._id ?? ''
  if (account !== null && account !== id) {
    void dressMe()
    net.send('identify', { token: bloxity.getToken(), name: playerName() }) // stays in the same room
  }
  account = id
})
bloxity.onAvatarChanged(dressMe)
bloxity.onProportionsChanged(dressMe)
bloxity.onRespawnRequest(() => {
  if (inMatch()) return // the game's own business
  if (myDoor >= 0) net.send('leaveParty')
  respawn()
})
bloxity.onEmote(async (id) => {
  if (inMatch()) return
  net.send('emote', { id: id ?? '' })
  me.playEmote(id && (await bloxity.emoteClip(id)))
})
bloxity.onChat((m) => {
  if (inMatch()) return
  const actor = m.isLocalPlayer ? me : people.byUid(m.userId)?.actor
  if (actor) people.say(actor, m.text, m.seconds)
})
let adBreak = false
bloxity.onAdBreak((on) => {
  adBreak = on
  if (on) freePointer()
  audio.mute(on || inMatch())
})

// --- HUD and windows --------------------------------------------------------------------------------------
let windows = null
let windowOpen = false
async function getWindows() {
  if (!windows) {
    const [{ createWindows }, photo] = await Promise.all([import('./ui/windows.js'), import('./hub/photo.js')])
    windows ??= createWindows({
      profile: () => profile,
      icon: (id) => photo.icon(renderer, id),
      toast: (...a) => hud.toast(...a),
      onChange(open) {
        windowOpen = open
        if (open) freePointer()
        refreshScreen()
      },
    })
  }
  return windows
}
const show = (kind, tab) => !inMatch() && void getWindows().then((w) => w.show(kind, tab))
const hud = createHud({
  shop: () => show('shop'),
  bag: () => show('bag'),
  settings: () => show('settings'),
  startNow: () => net.send('startNow'),
  leave: () => net.send('leaveParty'),
  prompt: () => usePrompt(),
})
onKey('KeyG', () => show('shop'))
onKey('KeyE', () => show('bag'))
onKey('KeyF', () => usePrompt())
onKey('Enter', () => document.activeElement === document.body && usePrompt())
keepPointerFree(() => windowOpen || adBreak)
// The Esc that lets go of the mouse does nothing else; Boxity's menu is the next one.
onKey('Escape', () => escFreedPointer() || (windowOpen ? windows.close() : bloxity.showMenu()))
const refreshScreen = () => !inMatch() && bloxity.screen(windowOpen ? 'panel' : myDoor >= 0 ? 'lobby' : 'gameplay')

bloxity.onSetting((key, value) => {
  if (key === 'graphics_quality') quality.set(value)
  else if (key === 'camera_sensitivity') setCameraSensitivity(value)
  else if (key === 'show_fps' && !value) hud.setFps('')
})
setCameraSensitivity(bloxity.settings.camera_sensitivity)
onPref((key, value) => {
  if (key !== 'calm') return
  document.documentElement.classList.toggle('calm', value)
  setShakeAllowed(!value)
})
bloxity.onEvents((events) => {
  const line = events?.flatMap((e) => e.effects ?? [])[0]
  hud.setEvent(line ? `${events[0].emoji ?? ''} ${line}` : '')
})

// --- What the server says -------------------------------------------------------------------------------------
const ERRORS = {
  coins: 'Not enough Coins', owned: 'You already have it', full: 'This party is full', teleporting: 'They are leaving right now', soldOut: 'Sold out! Restocks when the timer ends',
  wait: 'Your gift is not ready yet', retry: 'That did not go through. Try again', saving: 'Saving is not working right now', ad: 'That video did not count', crateOnly: 'Only found in crates', replaced: 'You are playing in another window', far: 'Step onto the square',
}
net.on('profile', (p) => {
  const before = profile
  profile = p
  hud.setCoins(p.coins)
  // Chains: the first answer just sets them; later ones drop with a show.
  let opened = 0
  DOORS.forEach((d, i) => {
    if (!doors.setLocked(i, !isUnlocked(p, d), ready) || !ready) return
    opened++
    fx.burst(d.x + d.nx, 2.4, d.z + d.nz, '#ffe07a')
  })
  if (opened && !inMatch()) {
    audio.play('unlock')
    hud.toast(opened > 1 ? 'New doors unlocked!' : 'New door unlocked!', 'good', 4000)
  }
  if (ready && p.coins > before.coins && !inMatch()) audio.play('coins')
  ready = true
  me.setTag(playerName(), p.wins)
  me.setItems(p.hand, p.wear, p.skin)
  if (windowOpen) windows.render()
})
net.on('result', (r) => {
  if (inMatch()) return
  if (!r.ok) {
    if (r.action === 'joinDoor') {
      if (r.error === 'far') return
      if (r.error === 'locked') return refuse(DOORS.findIndex((d) => d.id === r.door))
    }
    audio.play('error')
    hud.toast(ERRORS[r.error] ?? 'That did not work', 'bad')
    if (windowOpen) windows.render()
    return
  }
  const p = player.position
  const celebrate = () => {
    fx.confetti(p.x, p.y + 2, p.z)
    if (r.got?.kind === 'coins' || r.got?.dupe) fx.coins(p.x, p.y + 1.5, p.z)
  }
  if (r.action === 'buy') {
    audio.play('buy')
    fx.burst(p.x, p.y + 1.4, p.z, '#ffe07a', 14)
  } else if (r.action === 'equip') audio.play('equip')
  else if (r.action === 'crate' || r.action === 'gift' || (r.action === 'videoItem' && r.got)) {
    if (r.action === 'gift') world.openGift()
    if (r.crate) world.openCrate(r.crate)
    void getWindows().then((w) => {
      w.close(true)
      w.prize(r.action === 'gift' ? 'gift' : r.crate ?? 'gift', r.got, celebrate)
    })
  } else if (r.action === 'videoItem') hud.toast(`Video counted: ${r.progress}`, 'good')
  else if (r.action === 'adGift') hud.toast('Your gift comes sooner!', 'good')
  else if (r.action === 'match' && r.coins) {
    hud.toast(r.won ? `You escaped! +${r.coins} Coins` : `+${r.coins} Coins`, 'good', 4200)
    fx.coins(p.x, p.y + 1.5, p.z)
    if (r.won) fx.confetti(p.x, p.y + 2, p.z)
  }
})
net.on('boards', (b) => boards.set(b))
net.on('status', (s) => hud.setNet(s))
net.on('startMatch', (m) => void startMatch(m))
net.on('joined', () => {
  if (net.status === 'online') net.send('look', { outfitKey: bloxity.myLook().outfitKey, equipped: lookJson(bloxity.myLook()) })
  sendMove(true)
})

let myDoor = -1
let knobs = { weather: 'none' }
let knobText = ''
net.on('state', () => {
  const s = net.state
  if (!s) return
  if (s.knobs !== knobText) {
    knobText = s.knobs
    try {
      knobs = JSON.parse(s.knobs)
      setMovement(knobs)
      world.setTint(knobs.lightTint ?? '#ffffff')
    } catch {
      // Keep the last ones.
    }
  }
  if (inMatch() && asleep) return
  people.sync(s, net.sessionId)
  let i = 0
  for (const d of s.doors) {
    const count = d.members ? d.members.split(',').length : 0
    doors.setDoor(i++, count, d.status, d.seconds)
  }
  const mine = s.players.get(net.sessionId)?.door ?? -1
  if (mine !== myDoor) changeDoor(mine)
  if (myDoor >= 0) {
    const d = s.doors[myDoor]
    const ids = d.members.split(',')
    hud.setParty({ names: ids.map((id) => s.players.get(id)?.name ?? '...'), leader: ids[0] === net.sessionId, seconds: d.seconds, status: d.status })
    bloxity.updateRoom(net.inviteRoom, `${DOORS[myDoor].id}`)
  }
})

// --- Joining and leaving a party: the player is carried through the doorway -----------------------------------------
let glide = null
function carry(to, facing, view) {
  const p = player.position
  glide = { x: p.x, z: p.z, tx: to.x, tz: to.z, t: 0, facing }
  turnCamera(view)
}
function changeDoor(next) {
  const before = myDoor
  myDoor = next
  if (next >= 0) {
    const d = DOORS[next]
    const slot = Math.max(0, net.state.doors[next].members.split(',').indexOf(net.sessionId))
    const out = Math.atan2(d.nx, d.nz)
    carry(roomSlot(d, slot), out + Math.PI, out)
    setZoomNudge(0.78)
    doors.touch(next)
    audio.play('join')
    const c = padCentre(d)
    fx.burst(c.x, 0.6, c.z, '#8dffb0', 18)
  } else {
    hud.setParty(null)
    setZoomNudge(1)
    bloxity.updateRoom(net.inviteRoom)
    if (before >= 0 && !inMatch()) {
      const d = DOORS[before]
      carry(exitSpot(d), Math.atan2(d.nx, d.nz), Math.atan2(d.nx, d.nz) + Math.PI)
      audio.play('leave')
    }
  }
  refreshScreen()
}
function updateGlide(dt) {
  glide.t = Math.min(1, glide.t + dt / 0.55)
  const k = glide.t * glide.t * (3 - 2 * glide.t)
  const p = player.position
  p.x = glide.x + (glide.tx - glide.x) * k
  p.z = glide.z + (glide.tz - glide.z) * k
  p.y = 0
  player.velocity.x = (glide.tx - glide.x) * 1.4
  player.velocity.z = (glide.tz - glide.z) * 1.4
  player.velocity.y = 0
  player.grounded = true
  player.facing = Math.atan2(glide.tx - glide.x, glide.tz - glide.z)
  if (glide.t < 1) return
  placePlayer(glide.tx, glide.tz, glide.facing)
  glide = null
}

// --- Squares, rings and things to use ----------------------------------------------------------------------------------
function refuse(i) {
  const need = winsNeeded(DOORS[i]) - profile.wins
  doors.rattle(i)
  audio.play('chain')
  addShake(0.45)
  hud.toast(`Locked: win ${need} more ${need === 1 ? 'game' : 'games'}`, 'bad', 3200)
}
const giftWait = () => profile.giftAt - Date.now() - net.clockOffset
const THINGS = [
  { ...SPOTS.gift, y: 1.6, prompt: () => (giftWait() > 0 ? (bloxity.adsAvailable() ? { text: `Watch a video: ${FREE_GIFT.adSkipMs / 3600000}h sooner` } : { text: `Gift in ${hms(giftWait())}`, idle: true }) : { text: 'Open Free Gift' }), use: useGift },
  { ...SPOTS.crate, y: 1.2, sx: -27, prompt: () => ({ text: 'Wooden Crate', price: CRATES.wooden.price }), use: () => show('shop', 'crates') },
  { ...SPOTS.limited, y: 1.2, sx: -27, prompt: () => ({ text: 'Limited Crate', price: CRATES.limited.price }), use: () => show('shop', 'crates') },
  { ...SPOTS.medic, y: 1.8, sx: 10.2, sz: -3.4, ring: 'medic', enter: () => show('shop', 'medic'), prompt: () => ({ text: 'Medic' }), use: () => show('shop', 'medic') },
  { ...SPOTS.equipment, y: 1.8, sx: -18, sz: 12.4, ring: 'equipment', enter: () => show('shop', 'equipment'), prompt: () => ({ text: 'Equipment' }), use: () => show('shop', 'equipment') },
  { ...SPOTS.monster, y: 1, ring: 'monster', prompt: () => ({ text: 'Play as the monster', price: MONSTER_GAME.price }), use: useMonster },
  { x: boards.fastAt.x, z: boards.fastAt.z, y: 5, radius: 10, prompt: () => ({ text: 'Next difficulty' }), use: () => (audio.play('click'), boards.flip(1)) },
]
let near = null
let onSquare = -1
let monsterAsked = 0

async function useGift() {
  if (giftWait() <= 0) return net.send('gift')
  if (!bloxity.adsAvailable()) return hud.toast(`Your next gift is ready in ${hms(giftWait())}`)
  const r = await bloxity.rewardedAd('free-gift')
  if (r.token) net.send('adGift', { token: r.token })
  else hud.toast('No video right now. Try again later.')
}
// Costs Coins, so it asks twice.
function useMonster() {
  if (profile.coins < MONSTER_GAME.price) {
    audio.play('error')
    return hud.toast(`You need ${MONSTER_GAME.price} Coins`, 'bad')
  }
  if (performance.now() - monsterAsked > 4000) {
    monsterAsked = performance.now()
    return hud.toast('Press again to pay and play', '', 3500)
  }
  monsterAsked = 0
  net.send('monster')
}
function usePrompt() {
  if (!near || windowOpen || inMatch() || myDoor >= 0) return
  near.use()
}

function checkFloor() {
  const { x, z } = player.position
  // Party squares act when stepped onto, once per visit.
  let square = -1
  for (let i = 0; i < DOORS.length; i++) if (onPad(DOORS[i], x, z)) square = i
  if (square !== onSquare) {
    onSquare = square
    if (square >= 0 && myDoor < 0 && !glide) {
      doors.touch(square)
      if (!isUnlocked(profile, DOORS[square])) refuse(square)
      else if (net.status === 'online' || net.status === 'offline') {
        sendMove(true)
        net.send('joinDoor', { door: DOORS[square].id })
      } else hud.toast('Connecting to the server...')
    }
  }
  let found = null
  if (myDoor < 0) {
    let best = 1
    for (const t of THINGS) {
      const d = Math.hypot(t.x - x, t.z - z) / t.radius
      if (d < best) {
        best = d
        found = t
      }
    }
  }
  if (found !== near) {
    near = found
    monsterAsked = 0
    if (near?.ring) doors.touchRing(near.ring)
    if (near?.enter) near.enter()
  }
  hud.setPrompt(near && !windowOpen ? near.prompt() : null)
}

// A tap or click on something in the world uses it, if it is close enough to be meant.
const v = new Vector3()
const ndc = new Vector2()
onTap((x, y) => {
  if (inMatch() || windowOpen || myDoor >= 0) return
  ndc.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2)
  if (boards.tap(ndc, camera)) return audio.play('click')
  const p = player.position
  let best = Math.max(56, innerHeight * 0.09)
  let hit = null
  for (const t of THINGS) {
    if (Math.hypot(t.x - p.x, t.z - p.z) > 13) continue
    v.set(t.sx ?? t.x, t.y, t.sz ?? t.z).project(camera)
    if (v.z > 1) continue
    const d = Math.hypot(((v.x + 1) / 2) * innerWidth - x, ((1 - v.y) / 2) * innerHeight - y)
    if (d < best) {
      best = d
      hit = t
    }
  }
  hit?.use()
})

// New players: arrows to the nearest Easy door with room.
function guideTarget() {
  if (!ready || profile.guided || profile.runs > 0 || myDoor >= 0 || inMatch()) return null
  let best = null
  let bestD = Infinity
  DOORS.forEach((d, i) => {
    if (d.mode !== 'normal' || d.difficulty !== 'easy') return
    const s = net.state?.doors[i]
    if (s && (s.status === 'teleporting' || (s.members && s.members.split(',').length >= PARTY.maxPlayers))) return
    const c = padCentre(d)
    const dist = Math.hypot(c.x - player.position.x, c.z - player.position.z)
    if (dist < bestD) {
      best = c
      bestD = dist
    }
  })
  return best
}

// --- Telling the server where we are -------------------------------------------------------------------------------------
const sent = [0, 0, 0, 0, 0, 0]
let sentAt = 0
const r2 = (n) => Math.round(n * 100) / 100
function sendMove(force) {
  const now = performance.now()
  if (!force && now - sentAt < NET.sendMs) return
  const p = player.position
  const now6 = [r2(p.x), r2(p.y), r2(p.z), r2(player.facing), r2(myInput.speed), player.grounded ? 0 : player.velocity.y > 0 ? 1 : -1]
  if (!force && now6.every((n, i) => n === sent[i])) return
  sentAt = now
  for (let i = 0; i < 6; i++) sent[i] = now6[i]
  net.send('move', now6)
}

// --- Hub <-> match -----------------------------------------------------------------------------------------------------------
let asleep = false
const tele = document.getElementById('tele')
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
connectHub({
  renderer,
  async sleep() {
    windows?.close(true)
    hud.setParty(null)
    hud.setPrompt(null)
    hud.setGoal(false)
    audio.play('teleport')
    fx.teleport(player.position.x, player.position.z)
    addShake(0.5)
    await wait(1150)
    hud.show(false)
    tele.classList.add('on')
    await wait(900)
    asleep = true
    audio.update(false)
    world.release()
    renderer.clear()
    // The match draws its own first frame under the cover.
    setTimeout(() => tele.classList.remove('on'), 350)
  },
  async wake() {
    tele.classList.add('on')
    await wait(800)
    glide = null
    myDoor = -1
    onSquare = -1
    respawn()
    setZoomNudge(1)
    asleep = false
    resize()
    hud.show(true)
    audio.music('hub')
    audio.play('arrive')
    refreshScreen()
    sendMove(true)
    if (net.state) people.sync(net.state, net.sessionId)
    await wait(250)
    tele.classList.remove('on')
    fx.teleport(player.position.x, player.position.z, '#ffe07a')
  },
})

// --- Loop -----------------------------------------------------------------------------------------------------------------------
let last = performance.now()
let time = 0
let stride = 0
let tenth = 0
let second = 0
let gurgle = 6

function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.1)
  last = now
  if (asleep || dt <= 0) return
  time += dt
  quality.frame(dt)

  player.frozen = windowOpen || inMatch() || adBreak
  if (glide) updateGlide(dt)
  else updatePlayer(dt)
  const p = player.position
  myInput.grounded = player.grounded
  myInput.speed = Math.hypot(player.velocity.x, player.velocity.z)
  myInput.verticalVelocity = player.velocity.y
  me.group.position.set(p.x, p.y, p.z)
  me.group.rotation.y = player.facing
  me.update(dt, myInput)

  if (player.jumped) audio.play('jump')
  if (player.landed > 3) {
    audio.play('land', { gain: Math.min(1, player.landed / 12) })
    fx.land(p.x, p.y, p.z)
  }
  if (player.grounded && myInput.speed > 1) {
    stride += myInput.speed * dt
    if (stride > 2.1) {
      stride = 0
      audio.play(onGrass(p.x, p.z) ? 'stepSoft' : 'step', { gain: 0.6, rate: 0.92 + Math.random() * 0.18 })
      fx.puff(p.x, p.y, p.z, inputState.sprint ? 3 : 1)
    }
  } else stride = 1.4

  if (!inMatch()) sendMove(false)
  updateCamera(camera, dt)
  camera.updateMatrixWorld()
  world.update(dt, time, p, camera, [me, world.medic])
  trail.update(dt, time, p, guideTarget())
  hud.update(dt)

  tenth += dt
  if (tenth > 0.1) {
    tenth = 0
    if (!inMatch()) checkFloor()
    if (knobs.weather !== 'none') for (let i = 0; i < 3; i++) fx.weather(knobs.weather, p.x, p.z)
  }
  second += dt
  if (second > 0.25) {
    second = 0
    audio.update(true)
    hud.setGoal(!!guideTarget() && !windowOpen)
    world.setGift(giftWait())
    const s = net.state
    if (s) world.setLimited(s.limitedLeft, s.limitedEnds - Date.now() - net.clockOffset)
    if (bloxity.settings.show_fps) hud.setFps(`${Math.round(quality.fps)} FPS`)
  }
  gurgle -= dt
  if (gurgle < 0) {
    gurgle = 9 + Math.random() * 12
    audio.play('gurgle', { at: world.pool.monster, reach: 30, gain: 0.9 })
  }
  renderer.render(world.scene, camera)
}

await progress('Getting dressed')
await Promise.race([dressed, wait(4000)])
frame(performance.now() + 16)
renderer.setAnimationLoop(frame)
step = STEPS
bar.style.width = '100%'
document.getElementById('load').classList.add('bye')
setTimeout(() => document.getElementById('load').remove(), 500)
bloxity.notifyFirstFrame()
refreshScreen()

document.fonts?.load(`800 40px ${FONT_FAMILY}`).then(world.repaint, () => {})
// The account is usually known by now; joining a moment later beats joining twice.
for (let i = 0; i < 30 && !bloxity.authState.ready; i++) await wait(100)
void net.connect()

addEventListener('pagehide', () => {
  net.leave()
  bloxity.teardown()
})
document.title = GAME_TITLE

// Development console: __hub.player, __hub.stats() ...
if (import.meta.env.DEV || import.meta.env.VITE_DEV_MODE === 'true') {
  window.__hub = { me, closeUp: setZoom, dropForTest, player, net, world, renderer, camera, quality, audio, placePlayer, profile: () => profile, DOOR, HALL, stats: () => ({ fps: Math.round(quality.fps), quality: quality.label, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, programs: renderer.info.programs.length }) }
}
