// The game's own sounds, generated: nothing recorded, nothing licensed, nothing to download.
export const RATE = 24000
const TAU = Math.PI * 2
const sin = (f, t) => Math.sin(TAU * f * t)
const env = (t, a, d) => (t < a ? t / a : Math.exp(-(t - a) / d))
function noise(cut) {
  let y = 0
  return (c = cut) => (y += (Math.random() * 2 - 1 - y) * c)
}
const gliss = (f) => {
  let p = 0
  return (t) => Math.sin((p += (TAU * f(t)) / RATE))
}

// -> samples at RATE. A loop folds its tail over its head, so it repeats without a seam.
function render(_, seconds, peak, fn, loop) {
  const n = Math.floor(seconds * RATE)
  const d = new Float32Array(n)
  let max = 1e-6
  for (let i = 0; i < n; i++) max = Math.max(max, Math.abs((d[i] = fn(i / RATE))))
  const f = loop ? Math.floor(n * 0.2) : 0
  const o = new Float32Array(n - f)
  const edge = 0.004 * RATE
  for (let i = 0; i < n - f; i++) {
    if (loop) o[i] = ((i < f ? d[i] * Math.sqrt(i / f) + d[n - f + i] * Math.sqrt(1 - i / f) : d[i]) / max) * peak
    else o[i] = (d[i] / max) * peak * Math.min(1, i / edge, (n - 1 - i) / edge)
  }
  return o
}

export const SOUND = {
  // --- One-shots ---
  heart: (c) => render(c, 0.5, 0.9, (() => { const a = gliss((t) => 62 - 30 * Math.min(1, t * 6)); return (t) => a(t) * (env(t, 0.008, 0.07) + (t > 0.17 ? 0.65 * env(t - 0.17, 0.008, 0.06) : 0)) })()),
  notice: (c) => render(c, 1.6, 0.7, (() => { const a = gliss((t) => 96 - 34 * t); const b = gliss((t) => 101 - 37 * t); const n = noise(0.05); return (t) => (a(t) + b(t) + 0.5 * a(t) * b(t) + n() * 2) * env(t, 0.03, 0.55) })()),
  stare: (c) => render(c, 3.4, 0.5, (() => { const n = noise(0.3); return (t) => { const s = Math.min(1, t / 1.6) * Math.min(1, (3.4 - t) / 1.4); return s * (sin(415, t) + 0.9 * sin(440.5, t) + 0.7 * sin(622 + 4 * sin(5, t), t) + 0.5 * sin(659, t) + n() * 0.25) * (0.8 + 0.2 * sin(7, t)) } })()),
  growl: (c) => render(c, 1.3, 0.85, (() => { const a = gliss((t) => 46 + 40 * t * t); const n = noise(0.12); return (t) => { const g = a(t); return (Math.tanh(g * 3) + Math.sin(g * 5) * 0.4 + n() * 1.6) * (0.55 + 0.45 * sin(24 + 9 * t, t)) * Math.min(1, t * 5) * Math.min(1, (1.3 - t) * 6) } })()),
  lunge: (c) => render(c, 0.75, 0.9, (() => { const a = gliss((t) => 210 + 340 * Math.min(1, t * 5) - 260 * t); const n = noise(0.35); return (t) => (Math.tanh(a(t) * 2.4) * (0.6 + 0.4 * sin(63, t)) + n() * 1.5) * env(t, 0.03, 0.22) })()),
  snap: (c) => render(c, 0.3, 0.8, (() => { const n = noise(0.7); const b = noise(0.1); return (t) => n() * env(t, 0.001, 0.012) * 1.4 + (t > 0.02 ? b() * env(t - 0.02, 0.002, 0.05) * 5 : 0) + sin(120 - 200 * t, t) * env(t, 0.001, 0.05) })()),
  splash: (c) => render(c, 0.9, 0.75, (() => { const n = noise(0.45); const m = noise(0.08); return (t) => n(0.5 - 0.4 * Math.min(1, t * 1.6)) * env(t, 0.008, 0.2) + m() * env(t, 0.02, 0.16) * 3 })()),
  surge: (c) => render(c, 2.1, 0.7, (() => { const n = noise(0.2); const m = noise(0.05); return (t) => (n(0.08 + 0.16 * Math.min(1, t)) * 1.2 + m() * 2) * Math.min(1, t / 0.5) * Math.exp(-Math.max(0, t - 0.7) / 0.5) * (0.85 + 0.15 * sin(11, t)) })()),
  plop: (c) => render(c, 0.28, 0.6, (() => { const a = gliss((t) => 330 + 900 * t); const n = noise(0.6); return (t) => a(t) * env(t, 0.004, 0.05) + n() * 0.35 * env(t, 0.002, 0.03) })()),
  tick: (c) => render(c, 0.12, 0.5, (() => { const n = noise(0.8); return (t) => sin(1900, t) * env(t, 0.001, 0.012) + sin(3100, t) * 0.5 * env(t, 0.001, 0.008) + n() * 0.4 * env(t, 0.001, 0.006) })()),
  stroke: (c) => render(c, 0.55, 0.4, (() => { const n = noise(0.2); return (t) => n(0.06 + 0.16 * Math.sin((t / 0.55) * Math.PI)) * Math.sin((t / 0.55) * Math.PI) ** 2 })()),
  bubbles: (c) => render(c, 1.7, 0.6, (() => { const list = Array.from({ length: 26 }, (_, i) => ({ at: 0.04 * i + Math.random() * 0.3, f: 260 + Math.random() * 620, g: null })); for (const b of list) b.g = gliss((t) => b.f * (1 + Math.max(0, t - b.at) * 5)); const n = noise(0.03); return (t) => list.reduce((s, b) => { const v = b.g(t); return t > b.at ? s + v * env(t - b.at, 0.006, 0.045) : s }, n() * 5 * Math.exp(-t * 2)) })()),
  drip: (c) => render(c, 0.7, 0.4, (() => { const a = gliss((t) => 980 + 700 * Math.min(1, t * 14)); return (t) => a(t) * env(t, 0.002, 0.03) + (t > 0.13 ? 0.35 * a(t) * env(t - 0.13, 0.002, 0.05) : 0) })()),
  // --- Loops ---
  hall: (c) => render(c, 7, 0.5, (() => { const n = noise(0.012); const m = noise(0.05); return (t) => n() * 6 * (0.75 + 0.25 * sin(1 / 7, t)) + m() * 0.4 + 0.14 * sin(58, t) + 0.1 * sin(87.5, t) })(), true),
  lap: (c) => render(c, 5, 0.4, (() => { const n = noise(0.14); return (t) => n(0.05 + 0.07 * (0.5 + 0.5 * sin(0.8, t))) * (0.3 + 0.7 * Math.max(0, sin(0.6, t) * sin(0.4, t + 0.4))) })(), true),
  under: (c) => render(c, 4, 0.6, (() => { const n = noise(0.02); return (t) => n() * 5 + 0.25 * sin(48, t) * (0.7 + 0.3 * sin(0.5, t)) })(), true),
  // Tension in three layers that are always running and only fade: dread, chase, panic.
  dread: (c) => render(c, 8, 0.6, (() => { const n = noise(0.02); return (t) => sin(41.2, t) + 0.9 * sin(43.65, t) + 0.35 * sin(61.7, t) * (0.6 + 0.4 * sin(0.25, t)) + n() * 2.2 * (0.5 + 0.5 * sin(0.375, t)) })(), true),
  chase: (c) => {
    const beat = 0.25
    const line = [55, 55, 58.27, 55, 55, 65.4, 58.27, 51.9]
    return render(c, beat * 16 * 1.25, 0.65, (() => { const n = noise(0.5); return (t) => { const k = Math.floor(t / beat); const u = t - k * beat; const f = line[k % 8]; return Math.tanh((sin(f, t) + 0.6 * sin(f * 2, t) + 0.3 * sin(f * 3.01, t)) * 1.8) * env(u, 0.006, 0.1) + (k % 2 ? 0.3 * n() * env(u, 0.002, 0.02) : 0) + (k % 4 === 0 ? 1.1 * sin(48 - 40 * u, u) * env(u, 0.004, 0.08) : 0) } })(), true)
  },
  panic: (c) => render(c, 4, 0.4, (() => { const n = noise(0.4); return (t) => { const v = 0.55 + 0.45 * Math.sign(sin(11, t)) * Math.abs(sin(11, t)) ** 0.5; return (sin(698, t) + sin(740 + 5 * sin(6, t), t) + 0.8 * sin(1046, t) + 0.6 * sin(1108, t) + n() * 0.3) * v } })(), true),
  // --- Around the player, and the rooms ---
  step: (c) => render(c, 0.16, 0.55, (() => { const n = noise(0.35); const m = noise(0.08); return (t) => n() * env(t, 0.002, 0.018) + m() * 3 * env(t, 0.003, 0.03) + 0.3 * sin(190 - 300 * t, t) * env(t, 0.002, 0.03) })()),
  wet: (c) => render(c, 0.2, 0.5, (() => { const n = noise(0.5); return (t) => n(0.6 - 2 * t) * env(t, 0.004, 0.035) })()),
  jump: (c) => render(c, 0.22, 0.4, (() => { const n = noise(0.18); return (t) => n(0.08 + t) * Math.sin((t / 0.22) * Math.PI) })()),
  land: (c) => render(c, 0.28, 0.7, (() => { const n = noise(0.16); return (t) => sin(96 - 120 * t, t) * env(t, 0.003, 0.05) + n() * 1.4 * env(t, 0.002, 0.03) })()),
  climb: (c) => render(c, 0.6, 0.5, (() => { const n = noise(0.3); return (t) => n(0.12 + 0.3 * Math.abs(sin(3, t))) * env(t, 0.05, 0.2) })()),
  groan: (c) => render(c, 4.5, 0.55, (() => { const a = gliss((t) => 74 + 9 * Math.sin(t * 1.7) + 5 * Math.sin(t * 4.1)); const b = gliss((t) => 149 + 16 * Math.sin(t * 1.7 + 0.4)); const n = noise(0.03); return (t) => (Math.tanh(a(t) * 1.8) + 0.45 * b(t) + n() * 1.5) * Math.sin((t / 4.5) * Math.PI) ** 1.5 * (0.7 + 0.3 * sin(0.9, t)) })()),
  clank: (c) => render(c, 1.6, 0.5, (() => (t) => (sin(311, t) + 0.7 * sin(742, t) + 0.5 * sin(1190, t) + 0.3 * sin(1873, t)) * env(t, 0.001, 0.22) + sin(88, t) * env(t, 0.002, 0.1))()),
  hiss: (c) => render(c, 1.8, 0.35, (() => { const n = noise(0.75); return (t) => n() * Math.min(1, t * 6) * Math.exp(-Math.max(0, t - 0.5) * 2.4) })()),
  bell: (c) => render(c, 2.2, 0.55, (t) => (sin(587, t) + 0.6 * sin(1174, t) + 0.45 * sin(1410, t) + 0.25 * sin(2348, t)) * env(t, 0.002, 0.5) + 0.5 * sin(293, t) * env(t, 0.003, 0.7)),
  quack: (c) => render(c, 0.28, 0.5, (() => { const n = noise(0.3); return (t) => Math.tanh((Math.sin(TAU * (430 - 420 * t) * t) + 0.6 * Math.sin(TAU * (860 - 840 * t) * t)) * 3) * env(t, 0.012, 0.075) + n() * 0.2 * env(t, 0.004, 0.03) })()),
  crack: (c) => render(c, 0.7, 0.7, (() => { const n = noise(0.7); return (t) => [0, 0.05, 0.13, 0.17].reduce((s, a) => (t > a ? s + n() * 1.6 * env(t - a, 0.001, 0.02) : s), 0) + sin(95 - 60 * t, t) * env(t, 0.002, 0.09) })()),
  // --- Rewards: each has a shape of its own ---
  coin: (c) => render(c, 0.5, 0.5, (t) => (sin(1318, t) + 0.4 * sin(2637, t)) * env(t, 0.002, 0.05) + (t > 0.07 ? (sin(1760, t) + 0.4 * sin(3520, t)) * env(t - 0.07, 0.002, 0.12) : 0)),
  clear: (c) => render(c, 2.6, 0.6, (() => { const list = [[0, 392], [0.12, 523.3], [0.24, 659.3], [0.36, 784], [0.6, 1046.5], [0.6, 659.3]]; return (t) => list.reduce((s, [at, f]) => (t > at ? s + (sin(f, t) + 0.35 * sin(f * 2, t) + 0.15 * sin(f * 3, t)) * env(t - at, 0.006, 0.45) : s), 0) })()),
  gate: (c) => render(c, 2.2, 0.7, (() => { const n = noise(0.05); const m = noise(0.4); return (t) => n() * 4 * Math.min(1, t * 3) * Math.exp(-Math.max(0, t - 1.2) * 3) * (0.7 + 0.3 * sin(17, t)) + m() * 0.4 * env(t, 0.01, 0.4) + (t > 1.35 ? sin(62, t) * 1.6 * env(t - 1.35, 0.004, 0.18) : 0) })()),
  lever: (c) => render(c, 0.9, 0.6, (() => { const n = noise(0.5); return (t) => [0, 0.09, 0.17, 0.24, 0.3].reduce((s, a) => (t > a ? s + (n() + sin(420, t)) * env(t - a, 0.001, 0.018) : s), 0) + (t > 0.36 ? (sin(150, t) + n()) * 1.5 * env(t - 0.36, 0.002, 0.09) : 0) })()),
  chest: (c) => render(c, 1.7, 0.6, (() => { const n = noise(0.2); return (t) => n(0.1) * 2 * env(t, 0.05, 0.12) * (0.6 + 0.4 * sin(31, t)) + [[0.35, 880], [0.45, 1108.7], [0.55, 1318.5], [0.65, 1760]].reduce((s, [a, f]) => (t > a ? s + 0.8 * (sin(f, t) + 0.3 * sin(f * 2.01, t)) * env(t - a, 0.003, 0.24) : s), 0) })()),
  click: (c) => render(c, 0.07, 0.4, (() => { const n = noise(0.6); return (t) => sin(980, t) * env(t, 0.001, 0.012) + n() * 0.4 * env(t, 0.001, 0.006) })()),
  no: (c) => render(c, 0.32, 0.45, (t) => Math.tanh(sin(t < 0.13 ? 196 : 155, t) * 2) * (t < 0.13 ? env(t, 0.004, 0.06) : env(t - 0.13, 0.004, 0.08))),
  push: (c) => render(c, 0.3, 0.6, (() => { const n = noise(0.25); return (t) => n(0.05 + 0.5 * Math.min(1, t * 9)) * env(t, 0.03, 0.05) + sin(140 - 260 * t, t) * env(t, 0.03, 0.05) })()),
  strikeFlare: (c) => render(c, 1.4, 0.6, (() => { const n = noise(0.85); return (t) => n() * (env(t, 0.004, 0.05) * 2 + Math.min(1, t * 5) * 0.55 * Math.exp(-t * 1.4)) })()),
  fizzle: (c) => render(c, 1.1, 0.5, (() => { const n = noise(0.7); return (t) => n(0.7 - 0.5 * t) * env(t, 0.01, 0.3) * (0.6 + 0.4 * Math.sign(sin(23 - 8 * t, t))) })()),
  // --- More loops ---
  room: (c) => render(c, 6, 0.4, (() => { const n = noise(0.02); return (t) => n() * 4 + 0.35 * sin(50, t) + 0.16 * sin(100, t) + 0.08 * sin(150, t) * (0.7 + 0.3 * sin(0.33, t)) })(), true),
  burn: (c) => render(c, 3, 0.4, (() => { const n = noise(0.6); const m = noise(0.04); return (t) => n() * (0.35 + 0.65 * Math.max(0, m() * 5)) })(), true),
  calm: (c) => render(c, 16 * 1.25, 0.5, (() => { const chords = [[110, 164.8, 220], [98, 146.8, 246.9], [87.3, 130.8, 220], [98, 146.8, 196]]; return (t) => { const k = Math.floor(t / 4); const u = (t / 4) % 1; const now = chords[k % 4]; const pad = now.reduce((s, f, i) => s + sin(f, t) * (0.8 - i * 0.18) + 0.25 * sin(f * 2.003, t), 0) * Math.sin(u * Math.PI) ** 0.6; const m = [880, 0, 659.3, 0, 784, 0, 0, 587.3][Math.floor(t * 2) % 8]; const v = (t * 2) % 1; return pad * 0.5 + (m ? 0.35 * sin(m, t) * env(v / 2, 0.01, 0.22) : 0) } })(), true),
}
