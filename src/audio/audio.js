// The one place that makes noise. The synth and its AudioContext are only loaded on the first tap.
import { player } from '../player.js'
import { getYaw } from '../camera.js'
import { onSetting, settings } from '../bloxity.js'
import { onPref, prefs } from '../prefs.js'

const VOICES = 14 // effects playing at once; the oldest makes room
const COOLDOWN = { step: 90, stepSoft: 90, chain: 350, coin: 60, coins: 250, error: 250, click: 40, land: 120, tick: 400, tock: 400, join: 150, leave: 150, gurgle: 4000, open: 80, close: 80 }
const FADE = 1.4 // s between two pieces of music

let ctx = null
let synth = null
let master, musicBus, sfxBus, ambientBus
const buffers = new Map()
const voices = [] // { gain, panner, source, at }: reused channels, one source at a time each
const last = new Map()
let wantedMusic = null
let playing = null // { id, source, gain }
const emitters = [] // positional loops { id, x, y, z, reach, gain, node }
let muted = false // ad break
let started = false

const volume = () => ({ music: ((settings.master_volume / 80) * settings.music_volume) / 100, sfx: ((settings.master_volume / 80) * prefs.sfx) / 100 })
const ramp = (param, value, time = 0.08) => param.setTargetAtTime(value, ctx.currentTime, time)

function applyVolume() {
  if (!ctx) return
  const v = volume()
  ramp(musicBus.gain, Math.min(1, v.music) * 0.55)
  ramp(sfxBus.gain, Math.min(1, v.sfx))
  ramp(ambientBus.gain, Math.min(1, v.sfx) * 0.8)
  ramp(master.gain, muted ? 0 : 0.9)
}

function buffer(id) {
  if (!buffers.has(id)) buffers.set(id, synth.SFX[id](ctx))
  return buffers.get(id)
}

async function start() {
  if (started) return
  started = true
  const AC = window.AudioContext || window.webkitAudioContext
  if (!AC) return
  ctx = new AC({ latencyHint: 'interactive' })
  void ctx.resume()
  master = ctx.createGain()
  master.gain.value = 0
  // A limiter last, so a pile of sounds can never clip.
  const limiter = ctx.createDynamicsCompressor()
  limiter.threshold.value = -8
  limiter.knee.value = 6
  limiter.ratio.value = 14
  limiter.attack.value = 0.003
  limiter.release.value = 0.2
  master.connect(limiter).connect(ctx.destination)
  musicBus = ctx.createGain()
  sfxBus = ctx.createGain()
  ambientBus = ctx.createGain()
  for (const b of [musicBus, sfxBus, ambientBus]) b.connect(master)
  for (let i = 0; i < VOICES; i++) {
    const gain = ctx.createGain()
    const panner = ctx.createStereoPanner?.() ?? ctx.createGain()
    gain.connect(panner).connect(sfxBus)
    voices.push({ gain, panner, source: null, at: 0 })
  }
  applyVolume()
  synth = await import('./synth.js')
  // Preload a couple per idle moment, so nothing hitches when it is first heard.
  const queue = Object.keys(synth.SFX)
  const idle = window.requestIdleCallback ?? ((fn) => setTimeout(fn, 30))
  const next = () => {
    const id = queue.shift()
    if (!id) return
    buffer(id)
    idle(next)
  }
  next()
  for (const e of emitters) startEmitter(e)
  if (wantedMusic) void playMusic(wantedMusic)
}

// The worker composes a piece the first time it is wanted; the result is kept.
function compose(id) {
  if (!buffers.has(id)) {
    buffers.set(
      id,
      new Promise((done) => {
        const worker = new Worker(new URL('./music.worker.js', import.meta.url), { type: 'module' })
        worker.onmessage = ({ data }) => {
          const b = ctx.createBuffer(2, data.left.length, data.rate)
          b.copyToChannel(data.left, 0)
          b.copyToChannel(data.right, 1)
          worker.terminate()
          done(b)
        }
        worker.postMessage(id)
      }),
    )
  }
  return buffers.get(id)
}

// Where a world position is heard from: { gain, pan } relative to the player and the view.
function hear(x, z, reach) {
  const dx = x - player.position.x
  const dz = z - player.position.z
  const d = Math.hypot(dx, dz)
  const near = Math.max(0, 1 - d / reach)
  const yaw = getYaw()
  const right = dx * Math.cos(yaw) - dz * Math.sin(yaw)
  return { gain: near * near, pan: d > 0.5 ? (right / d) * Math.min(0.8, d / 8) : 0 }
}

async function playMusic(id) {
  const data = await compose(id)
  if (wantedMusic !== id || playing?.id === id) return
  const now = ctx.currentTime
  if (playing) {
    const old = playing
    old.gain.gain.cancelScheduledValues(now)
    old.gain.gain.setTargetAtTime(0, now, FADE / 4)
    old.source.stop(now + FADE * 1.5)
  }
  const source = ctx.createBufferSource()
  source.buffer = data
  source.loop = true
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0, now)
  gain.gain.linearRampToValueAtTime(1, now + FADE)
  source.connect(gain).connect(musicBus)
  source.onended = () => gain.disconnect()
  source.start()
  playing = { id, source, gain }
}

function startEmitter(e) {
  const source = ctx.createBufferSource()
  source.buffer = buffer(e.id)
  source.loop = true
  const gain = ctx.createGain()
  gain.gain.value = 0
  const panner = ctx.createStereoPanner?.() ?? ctx.createGain()
  source.connect(gain).connect(panner).connect(ambientBus)
  source.start(0, Math.random())
  e.node = { gain, panner }
}

export const audio = {
  // The game plays through the same one: browsers allow a page only a few.
  get context() {
    return ctx
  },
  // Call once: the first tap, click or key unlocks sound, as browsers require.
  install() {
    const go = () => {
      void start()
      if (ctx?.state === 'suspended' && !document.hidden) void ctx.resume()
    }
    for (const type of ['pointerup', 'touchend', 'keydown']) window.addEventListener(type, go, { capture: true, passive: true })
    document.addEventListener('visibilitychange', () => {
      if (!ctx) return
      if (document.hidden) {
        master.gain.cancelScheduledValues(ctx.currentTime)
        master.gain.setValueAtTime(0, ctx.currentTime)
        void ctx.suspend()
      } else void ctx.resume().then(applyVolume)
    })
    onSetting(applyVolume)
    onPref(applyVolume)
  },
  // at: { x, z } for a sound in the world, heard up to `reach` metres away.
  play(id, { gain = 1, rate = 1, at = null, reach = 22 } = {}) {
    if (!synth || !ctx || ctx.state !== 'running' || muted) return
    const now = performance.now()
    // Other people's sounds have their own cooldown, so a crowd can't silence our own steps.
    const key = at ? `${id}@` : id
    if (now - (last.get(key) ?? -1e9) < (COOLDOWN[id] ?? 0) * (at ? 0.6 : 1)) return
    let pan = 0
    if (at) {
      const h = hear(at.x, at.z, reach)
      if (h.gain < 0.02) return
      gain *= h.gain
      pan = h.pan
    }
    last.set(key, now)
    let v = voices[0]
    for (const c of voices) {
      if (!c.source) {
        v = c
        break
      }
      if (c.at < v.at) v = c
    }
    const t = ctx.currentTime
    if (v.source) {
      v.source.onended = null
      v.source.stop(t + 0.01)
    }
    v.gain.gain.cancelScheduledValues(t)
    v.gain.gain.setValueAtTime(gain, t)
    if (v.panner.pan) v.panner.pan.setValueAtTime(pan, t)
    const s = ctx.createBufferSource()
    s.buffer = buffer(id)
    s.playbackRate.value = rate
    s.connect(v.gain)
    s.onended = () => {
      s.disconnect()
      if (v.source === s) v.source = null
    }
    s.start()
    v.source = s
    v.at = now
  },
  // One piece at a time; a new one crossfades in.
  music(id) {
    wantedMusic = id
    if (synth) void playMusic(id)
  },
  emitter(id, x, z, reach, gain) {
    const e = { id, x, z, reach, gain, node: null }
    emitters.push(e)
    if (synth) startEmitter(e)
  },
  // Every ~quarter second: loops in the world follow the player.
  update(active) {
    if (!ctx) return
    for (const e of emitters) {
      if (!e.node) continue
      const h = active ? hear(e.x, e.z, e.reach) : { gain: 0, pan: 0 }
      ramp(e.node.gain.gain, h.gain * e.gain, 0.2)
      if (e.node.panner.pan) ramp(e.node.panner.pan, h.pan, 0.2)
    }
  },
  mute(on) {
    muted = on
    applyVolume()
  },
  debug: () => ({ state: ctx?.state, playing: playing?.id, voices: voices.filter((v) => v.source).length, buffers: buffers.size }),
}
