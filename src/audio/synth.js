// Every sound in the game, generated: no recordings, nothing to license, nothing to download.
// These are the effects; the music is in music.worker.js.
const RATE = 24000
const TAU = Math.PI * 2

// render(t) -> sample; faded at both ends so nothing clicks, normalised to `peak`.
function make(ctx, seconds, peak, render, { loop = false } = {}) {
  const n = Math.floor(seconds * RATE)
  const buffer = ctx.createBuffer(1, n, RATE)
  const d = buffer.getChannelData(0)
  let max = 1e-6
  for (let i = 0; i < n; i++) {
    d[i] = render(i / RATE, i)
    max = Math.max(max, Math.abs(d[i]))
  }
  if (loop) {
    // Fold the tail over the head so it repeats without a seam.
    const f = Math.floor(n * 0.2)
    const out = ctx.createBuffer(1, n - f, RATE)
    const o = out.getChannelData(0)
    for (let i = 0; i < n - f; i++) o[i] = ((i < f ? d[i] * Math.sqrt(i / f) + d[n - f + i] * Math.sqrt(1 - i / f) : d[i]) / max) * peak
    return out
  }
  const fade = Math.min(n / 4, 0.004 * RATE)
  for (let i = 0; i < n; i++) d[i] = (d[i] / max) * peak * Math.min(1, i / fade, (n - 1 - i) / fade)
  return buffer
}
const env = (t, a, d) => (t < a ? t / a : Math.exp(-(t - a) / d))
const sine = (f, t) => Math.sin(TAU * f * t)
const bell = (f, t, d) => (sine(f, t) + 0.45 * sine(f * 2.76, t) * Math.exp(-t / (d * 0.4)) + 0.2 * sine(f * 5.4, t) * Math.exp(-t / (d * 0.2))) * Math.exp(-t / d)
// One-pole filtered noise; each call site keeps its own state.
function noise(cut) {
  let y = 0
  return (c = cut) => (y += (Math.random() * 2 - 1 - y) * c)
}
// Notes played one after another: [[start, freq], ...]
const notes = (list, d, wave = bell) => (t) => list.reduce((s, [at, f]) => (t >= at ? s + wave(f, t - at, d) : s), 0)
const sweep = (f0, f1, len) => {
  let phase = 0
  return (t) => Math.sin((phase += (TAU * (f0 + (f1 - f0) * Math.min(1, t / len))) / RATE))
}

export const SFX = {
  click: (c) => make(c, 0.07, 0.35, (t) => sine(720 - t * 3000, t) * env(t, 0.002, 0.016)),
  open: (c) => { const s = sweep(320, 760, 0.12); return make(c, 0.18, 0.32, (t) => s(t) * env(t, 0.01, 0.05)) },
  close: (c) => { const s = sweep(700, 280, 0.12); return make(c, 0.18, 0.3, (t) => s(t) * env(t, 0.01, 0.05)) },
  error: (c) => make(c, 0.3, 0.34, (t) => (Math.sign(sine(t < 0.12 ? 196 : 156, t)) * 0.5 + sine(t < 0.12 ? 196 : 156, t)) * (t % 0.13 < 0.1 ? 1 : 0.2) * env(t, 0.004, 0.14)),
  coin: (c) => make(c, 0.5, 0.4, notes([[0, 1319], [0.07, 1760]], 0.13)),
  coins: (c) => make(c, 1, 0.42, notes([[0, 1175], [0.06, 1480], [0.12, 1760], [0.19, 1568], [0.26, 2093], [0.34, 2349]], 0.14)),
  buy: (c) => { const n = noise(0.5); return make(c, 0.75, 0.42, (t) => notes([[0.08, 988], [0.16, 1319], [0.24, 1661]], 0.16)(t) + (t < 0.05 ? n() * 1.6 * (1 - t / 0.05) : 0)) },
  equip: (c) => { const n = noise(0.35); return make(c, 0.25, 0.38, (t) => n() * env(t, 0.002, 0.02) * 2 + sine(420 + t * 900, t) * env(Math.max(0, t - 0.03), 0.01, 0.06)) },
  step: (c) => { const n = noise(0.16); return make(c, 0.1, 0.5, (t) => (n() + 0.35 * sine(105 - t * 300, t)) * env(t, 0.002, 0.018)) },
  stepSoft: (c) => { const n = noise(0.42); return make(c, 0.13, 0.32, (t) => n() * env(t, 0.012, 0.028)) },
  jump: (c) => { const s = sweep(230, 560, 0.16); return make(c, 0.2, 0.26, (t) => s(t) * env(t, 0.012, 0.07)) },
  land: (c) => { const n = noise(0.1); return make(c, 0.2, 0.5, (t) => (n() * 1.4 + sine(88 - t * 160, t)) * env(t, 0.003, 0.04)) },
  chain: (c) => {
    const hits = Array.from({ length: 13 }, (_, i) => [i * 0.045 + Math.random() * 0.03, 1500 + Math.random() * 2400, 0.4 + Math.random() * 0.6])
    return make(c, 0.85, 0.4, (t) => hits.reduce((s, [at, f, a]) => (t >= at ? s + a * (sine(f, t) + 0.6 * sine(f * 1.51, t)) * Math.exp(-(t - at) / 0.026) : s), 0))
  },
  unlock: (c) => { const n = noise(0.6); return make(c, 1.3, 0.45, (t) => (t < 0.06 ? n() * 2 * (1 - t / 0.06) : 0) + notes([[0.12, 523], [0.24, 659], [0.36, 784], [0.5, 1047]], 0.24)(t)) },
  tick: (c) => make(c, 0.09, 0.32, (t) => sine(880, t) * env(t, 0.002, 0.018)),
  tock: (c) => make(c, 0.16, 0.42, (t) => sine(1245, t) * env(t, 0.002, 0.036)),
  join: (c) => make(c, 0.7, 0.4, notes([[0, 523], [0.08, 659], [0.16, 880]], 0.18)),
  leave: (c) => make(c, 0.6, 0.36, notes([[0, 659], [0.09, 494], [0.18, 392]], 0.15)),
  teleport: (c) => {
    let p = 0
    const n = noise(0.3)
    return make(c, 2.1, 0.45, (t) => {
      const f = 170 * 2 ** (t * 1.75)
      p += (TAU * f) / RATE
      return (Math.sin(p) + 0.5 * Math.sin(p * 1.5 + Math.sin(t * 40)) + n(0.06 + t * 0.25) * 0.7) * Math.min(1, t * 1.5) * (t > 1.75 ? Math.max(0, (2.1 - t) / 0.35) : 1)
    })
  },
  arrive: (c) => { const s = sweep(900, 200, 0.5); return make(c, 0.8, 0.36, (t) => s(t) * env(t, 0.01, 0.18) + 0.6 * notes([[0.2, 784], [0.3, 1175]], 0.2)(t)) },
  crate: (c) => { const n = noise(0.2); return make(c, 0.6, 0.45, (t) => n() * 2 * (t % 0.14 < 0.05 ? 1 : 0.12) + 0.5 * sine(150 + 50 * sine(9, t), t) * (t % 0.14 < 0.07 ? 1 : 0)) },
  reveal: (c) => make(c, 1.6, 0.44, notes([[0, 523], [0.07, 659], [0.14, 784], [0.21, 1047], [0.32, 1319], [0.44, 1568]], 0.34)),
  gurgle: (c) => { let p = 0; return make(c, 2.4, 0.42, (t) => { p += (TAU * (74 + 26 * sine(2.3, t) + 34 * sine(7.1, t) * Math.exp(-t))) / RATE; return (Math.sin(p) + 0.5 * Math.sin(p * 2.02 + 1.4 * sine(13, t))) * Math.sin((Math.PI * t) / 2.4) ** 1.4 }) },
  water: (c) => {
    const a = noise(0.05)
    const b = noise(0.25)
    const drops = Array.from({ length: 9 }, () => [Math.random() * 5, 500 + Math.random() * 700])
    return make(c, 6.5, 0.34, (t) => a() * (1.5 + 0.7 * sine(0.31, t)) + b() * 0.16 * (1 + sine(0.62, t)) + drops.reduce((s, [at, f]) => (t > at && t < at + 0.16 ? s + 0.12 * sine(f + (t - at) * 2600, t) * Math.exp(-(t - at) / 0.03) : s), 0), { loop: true })
  },
}
