// Everything heard in the game: one audio context with separate music, ambience, effects and
// interface channels, a limiter at the end, a fixed number of voices, and layers of music that are
// always running and only ever fade, so tracks can't pile up.
import { audio } from '../../audio/audio.js'
import * as bloxity from '../../bloxity.js'
import { COARSE_POINTER } from '../../config.js'
import { onPref, prefs } from '../../prefs.js'
import { RATE, SOUND } from './make.js'

const VOICES = COARSE_POINTER ? 12 : 24
const LOOPS = { hall: 'ambience', lap: 'ambience', room: 'ambience', under: 'ambience', burn: 'effects', calm: 'music', dread: 'music', chase: 'music', panic: 'music' }
// The same sound again sooner than this (ms) is left out.
const REST = { step: 90, wet: 90, land: 110, stroke: 240, tick: 60, plop: 60, splash: 90, heart: 200, growl: 600, notice: 1500, stare: 4000, drip: 400, groan: 6000, clank: 3000, hiss: 1500, coin: 45, click: 40, no: 200 }
const FIRST = ['step', 'jump', 'land', 'click', 'room', 'splash', 'stroke', 'climb', 'hall', 'lap', 'calm']

let shared = null // made once for the page
let current = null
onPref(() => current?.volume())

function setUp() {
  const AC = window.AudioContext || window.webkitAudioContext
  if (!AC) return null
  const ctx = audio.context ?? new AC({ latencyHint: 'interactive' })
  const master = ctx.createGain()
  master.gain.value = 0
  const limiter = ctx.createDynamicsCompressor()
  limiter.threshold.value = -9
  limiter.knee.value = 6
  limiter.ratio.value = 16
  limiter.attack.value = 0.003
  limiter.release.value = 0.2
  master.connect(limiter).connect(ctx.destination)
  const bus = {}
  // The world is heard through a filter that closes under water. A short echo makes the hall large.
  const ears = ctx.createBiquadFilter()
  ears.type = 'lowpass'
  ears.frequency.value = 12000
  ears.connect(master)
  const echo = ctx.createDelay(0.6)
  echo.delayTime.value = 0.23
  const back = ctx.createGain()
  back.gain.value = 0.34
  const dull = ctx.createBiquadFilter()
  dull.type = 'lowpass'
  dull.frequency.value = 1700
  const send = ctx.createGain()
  send.gain.value = 0
  send.connect(echo)
  echo.connect(dull).connect(back).connect(echo)
  dull.connect(ears)
  for (const id of ['music', 'ambience', 'effects', 'ui']) {
    bus[id] = ctx.createGain()
    bus[id].connect(id === 'effects' || id === 'ambience' ? ears : master)
  }
  bus.effects.connect(send)
  const voices = Array.from({ length: VOICES }, () => {
    const gain = ctx.createGain()
    const pan = ctx.createStereoPanner?.() ?? ctx.createGain()
    gain.connect(pan)
    pan.connect(bus.effects)
    return { gain, pan, source: null, at: 0, bus: 'effects' }
  })
  const s = { ctx, master, bus, ears, send, voices, buffers: new Map(), loops: {} }
  const order = [...FIRST, ...Object.keys(SOUND).filter((id) => !FIRST.includes(id))]
  const got = ({ id, samples }) => {
    const b = ctx.createBuffer(1, samples.length, RATE)
    b.copyToChannel(samples, 0)
    s.buffers.set(id, b)
    if (LOOPS[id]) startLoop(s, id)
  }
  try {
    const w = new Worker(new URL('./sound.worker.js', import.meta.url), { type: 'module' })
    w.onmessage = (e) => got(e.data)
    w.onerror = () => slowly(order.filter((id) => !s.buffers.has(id)), got)
    w.postMessage(order)
  } catch {
    slowly(order, got)
  }
  return s
}
// Without workers: one sound now and then, on this thread.
function slowly(ids, got) {
  const next = () => {
    const id = ids.shift()
    if (!id) return
    got({ id, samples: SOUND[id]() })
    setTimeout(next, 120)
  }
  next()
}
function startLoop(s, id) {
  if (s.loops[id]) return
  const source = s.ctx.createBufferSource()
  source.buffer = s.buffers.get(id)
  source.loop = true
  const gain = s.ctx.createGain()
  gain.gain.value = 0
  source.connect(gain).connect(s.bus[LOOPS[id]])
  source.start(0, Math.random() * source.buffer.duration)
  s.loops[id] = gain
}

export function createSound() {
  const last = new Map()
  const ear = { x: 0, z: 0, yaw: 0, under: false }
  const want = Object.fromEntries(Object.keys(LOOPS).map((k) => [k, 0]))
  let muted = false
  let gone = false
  let nextBeat = 0
  let nextDrip = 3
  let nextGroan = 8
  const ramp = (p, v, time = 0.1) => p.setTargetAtTime(v, shared.ctx.currentTime, time)

  function volume() {
    if (!shared) return
    const m = bloxity.settings.master_volume / 80
    const sfx = Math.min(1, (m * prefs.sfx) / 100)
    ramp(shared.bus.music.gain, Math.min(1, (m * bloxity.settings.music_volume) / 100) * 0.8)
    ramp(shared.bus.effects.gain, sfx)
    ramp(shared.bus.ambience.gain, sfx * 0.7)
    ramp(shared.bus.ui.gain, sfx)
    ramp(shared.master.gain, muted || gone ? 0 : 0.9, 0.05)
  }
  // Browsers allow sound only after a tap, click or key.
  function wake() {
    if (gone || document.hidden) return
    shared ??= setUp()
    if (!shared) return
    if (shared.ctx.state === 'suspended') void shared.ctx.resume()
    volume()
  }
  const hide = () => {
    if (!shared) return
    if (document.hidden) {
      shared.master.gain.cancelScheduledValues(shared.ctx.currentTime)
      shared.master.gain.setValueAtTime(0, shared.ctx.currentTime)
      void shared.ctx.suspend()
    } else wake()
  }
  for (const type of ['pointerup', 'touchend', 'keydown']) window.addEventListener(type, wake, { capture: true, passive: true })
  document.addEventListener('visibilitychange', hide)
  const offSetting = bloxity.onSetting(volume)
  if (navigator.userActivation?.hasBeenActive) wake()

  const api = {
    volume,
    mute(on) {
      muted = on
      volume()
    },
    // at: { x, z } in the world, heard up to `reach` metres away; without it, at the ear.
    play(id, { gain = 1, rate = 1, at = null, reach = 30, bus = 'effects' } = {}) {
      if (!shared || muted || gone || shared.ctx.state !== 'running' || !shared.buffers.has(id)) return
      const now = performance.now()
      const key = at ? `${id}@` : id
      if (now - (last.get(key) ?? -1e9) < (REST[id] ?? 0)) return
      let pan = 0
      if (at) {
        const dx = at.x - ear.x
        const dz = at.z - ear.z
        const d = Math.hypot(dx, dz)
        const near = Math.max(0, 1 - d / reach)
        gain *= near * near
        if (gain < 0.015) return
        pan = d > 0.6 ? ((dx * Math.cos(ear.yaw) - dz * Math.sin(ear.yaw)) / d) * Math.min(0.85, d / 6) : 0
      }
      last.set(key, now)
      const { ctx, voices } = shared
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
      if (v.bus !== bus) {
        v.pan.disconnect()
        v.pan.connect(shared.bus[bus])
        v.bus = bus
      }
      v.gain.gain.cancelScheduledValues(t)
      v.gain.gain.setValueAtTime(gain, t)
      if (v.pan.pan) v.pan.pan.setValueAtTime(pan, t)
      const s = ctx.createBufferSource()
      s.buffer = shared.buffers.get(id)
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
    // Every frame. mood: { dread, chase, panic, flare } 0..1; danger 0..1 drives the heartbeat.
    update(dt, time, listener, mood, danger, area) {
      Object.assign(ear, listener)
      if (!shared || shared.ctx.state !== 'running') return
      const wet = area === 'hall' || area === 'exit'
      ramp(shared.ears.frequency, ear.under ? 520 : 12000, 0.06)
      ramp(shared.send.gain, ear.under ? 0.05 : wet ? 0.32 : area === 'tunnel' ? 0.42 : 0.2, 0.3)
      want.hall = ear.under ? 0.1 : wet ? 0.5 : area === 'tunnel' ? 0.25 : 0
      want.lap = ear.under ? 0 : wet ? 0.6 : area === 'tunnel' ? 0.2 : 0
      want.room = area === 'spawn' ? 0.6 : area === 'tunnel' ? 0.15 : 0
      want.under = ear.under ? 0.7 : 0
      want.burn = (mood.flare ?? 0) * 0.35
      want.dread = mood.dread * 0.75
      want.chase = mood.chase * 0.8
      want.panic = mood.panic * 0.5
      want.calm = Math.max(0, (area === 'spawn' || area === 'tunnel' ? 0.42 : 0.2) - mood.dread * 0.5 - mood.chase)
      for (const id in LOOPS) if (shared.loops[id]) ramp(shared.loops[id].gain, want[id], id === 'chase' || id === 'panic' ? 0.22 : 0.6)
      if (danger > 0.3 && time > nextBeat) {
        api.play('heart', { gain: 0.35 + danger * 0.6, rate: 0.95 + danger * 0.15 })
        nextBeat = time + 1.15 - danger * 0.72
      }
      if (time > nextDrip && !ear.under) {
        nextDrip = time + 1.5 + Math.random() * 5
        const a = Math.random() * 6.3
        const d = 4 + Math.random() * 14
        api.play('drip', { at: { x: ear.x + Math.cos(a) * d, z: ear.z + Math.sin(a) * d }, reach: 26, gain: 0.5, rate: 0.7 + Math.random() * 0.7 })
      }
      if (time > nextGroan) {
        nextGroan = time + 9 + Math.random() * 16
        const spot = { x: ear.x + (Math.random() - 0.5) * 24, z: ear.z + (Math.random() - 0.5) * 24 }
        const id = wet || Math.random() < 0.5 ? 'groan' : Math.random() < 0.5 ? 'clank' : 'hiss'
        api.play(id, { at: spot, reach: 40, gain: wet ? 0.4 : 0.6, rate: 0.8 + Math.random() * 0.4 })
      }
    },
    debug: () => shared && { state: shared.ctx.state, voices: shared.voices.filter((v) => v.source).length, max: VOICES, buffers: shared.buffers.size, of: Object.keys(SOUND).length, loops: Object.keys(shared.loops).length, want: { ...want } },
    dispose() {
      gone = true
      if (current === api) current = null
      for (const type of ['pointerup', 'touchend', 'keydown']) window.removeEventListener(type, wake, { capture: true })
      document.removeEventListener('visibilitychange', hide)
      offSetting?.()
      volume()
      if (shared) for (const id in shared.loops) ramp(shared.loops[id].gain, 0, 0.1)
    },
  }
  current = api
  return api
}
