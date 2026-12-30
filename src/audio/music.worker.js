// Composes the music in a worker, so the game never notices. Post an id, get back
// { id, rate, left, right } of a loop without a seam.
const RATE = 24000
const TAU = Math.PI * 2
const midi = (n) => 440 * 2 ** ((n - 69) / 12)

function song(beats, bpm, write) {
  const beat = 60 / bpm
  const n = Math.round(beats * beat * RATE)
  const dry = [new Float32Array(n), new Float32Array(n)]
  const wet = new Float32Array(n)

  // One note, mixed straight into the loop; whatever rings past the end wraps round to the start.
  const voice = (type, note, at, dur, gain, { attack = 0.005, decay = dur, pan = 0, wet: echo = true, cut = 0, vibrato = 0, slide = 0 } = {}) => {
    const start = Math.floor(at * beat * RATE)
    const tail = (decay * beat) / 3
    const count = Math.min(n, Math.floor((attack + tail * 6.5) * RATE))
    const f = midi(note)
    const l = gain * Math.cos(((pan + 1) * Math.PI) / 4)
    const r = gain * Math.sin(((pan + 1) * Math.PI) / 4)
    const k = cut ? 1 - Math.exp((-TAU * cut) / RATE) : 1
    const fall = Math.exp(-1 / (tail * RATE))
    const rise = Math.floor(attack * RATE)
    let phase = 0
    let low = 0
    let env = 1
    for (let i = 0; i < count; i++) {
      const t = i / RATE
      let hz = f
      if (slide && t < 0.12) hz *= 2 ** ((slide * (1 - t / 0.12)) / 12)
      if (vibrato) hz += vibrato * Math.sin(TAU * 5.4 * t)
      phase += hz / RATE
      phase -= Math.floor(phase)
      let v = type === 'sine' ? Math.sin(TAU * phase) : type === 'triangle' ? 1 - 4 * Math.abs(phase - 0.5) : phase < 0.5 ? 1 : -1
      low += (v - low) * k
      if (i >= rise) env *= fall
      v = low * (i < rise ? i / rise : env)
      const j = (start + i) % n
      dry[0][j] += v * l
      dry[1][j] += v * r
      if (echo) wet[j] += v * gain
    }
  }
  write(voice)

  // A small dark hall: three muffled, repeating echoes. Run round twice so they wrap as well.
  for (const [time, pan] of [[0.19, 0.2], [0.31, 0.8], [0.47, 0.5]]) {
    const d = Math.floor(time * RATE)
    const line = new Float32Array(d)
    let low = 0
    for (let i = 0, p = 0; i < n * 2; i++, p = p + 1 === d ? 0 : p + 1) {
      const j = i % n
      low += (line[p] - low) * 0.36
      line[p] = wet[j] * 0.3 + low * 0.45
      if (i < n) continue
      dry[0][j] += low * (1 - pan)
      dry[1][j] += low * pan
    }
  }
  let peak = 0
  for (const ch of dry) for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(ch[i]))
  for (const ch of dry) for (let i = 0; i < n; i++) ch[i] *= 0.8 / peak
  return { rate: RATE, left: dry[0], right: dry[1] }
}

const MUSIC = {
  // Tiptoeing in D minor: plucked bass, off-beat vibes, a music box that keeps hitting the wrong note,
  // and something singing far away.
  hub: () =>
    song(64, 104, (v) => {
      const chords = [[38, [62, 65, 69]], [38, [62, 65, 69]], [34, [58, 62, 65]], [33, [57, 61, 64]], [38, [62, 65, 69]], [43, [62, 67, 70]], [39, [63, 67, 70]], [33, [57, 61, 67]]]
      for (let bar = 0; bar < 16; bar++) {
        const [root, triad] = chords[bar % 8]
        const b = bar * 4
        for (const [at, up] of [[0, 0], [1.5, 7], [2, 0], [3, 12], [3.5, 6]]) v('triangle', root + up, b + at, 0.4, 0.42, { decay: 0.55, cut: 900, wet: false })
        for (const at of [1, 3]) triad.forEach((n, i) => v('sine', n + 12, b + at, 0.3, 0.075, { decay: 0.6, pan: (i - 1) * 0.35 }))
        for (const at of [0.5, 1.5, 2.5, 3.5]) v('square', 104 + (at % 1), b + at, 0.03, 0.012, { decay: 0.06, pan: 0.4, wet: false })
      }
      const tune = [
        [0, 74], [0.5, 77], [1, 81], [2, 80], [2.5, 77], [3, 74], [4.5, 73], [5, 74], [6, 69], [8, 70], [8.5, 74], [9, 77], [10, 76], [10.5, 74], [11, 70], [12, 73], [12.5, 76], [13, 79], [14, 78], [15, 73],
        [16, 74], [16.5, 77], [17, 81], [18, 82], [18.5, 81], [19, 77], [20, 79], [21, 82], [21.5, 79], [22, 74], [24, 75], [24.5, 79], [25, 82], [26, 81], [26.5, 79], [27, 75], [28, 73], [29, 67], [29.5, 68], [30, 69],
      ]
      for (const [at, n] of tune) {
        v('sine', n + 12, at, 0.5, 0.15, { decay: 0.8, pan: -0.25 })
        v('sine', n + 24, at, 0.2, 0.04, { decay: 0.3, pan: -0.25 })
      }
      for (const [at, n, d] of [[32, 81, 3], [35, 80, 1], [36, 77, 3], [40, 74, 2], [42, 77, 2], [44, 76, 3.5], [48, 81, 2], [50, 86, 2], [52, 82, 3.5], [56, 79, 2], [58, 75, 2], [60, 73, 3]]) v('sine', n, at, d, 0.085, { attack: 0.18, decay: d * 1.5, pan: 0.3, vibrato: 7, slide: -1 })
      for (const [at, n] of tune.filter((_, i) => i % 3 === 0)) v('sine', n + 12, at + 32, 0.4, 0.07, { decay: 0.7, pan: -0.45 })
    }),
  // Slower and emptier, for the waiting screen.
  waiting: () =>
    song(32, 76, (v) => {
      for (const [i, [root, triad]] of [[38, [62, 65, 69]], [34, [58, 62, 65]], [31, [58, 62, 67]], [33, [57, 61, 64]], [38, [62, 65, 69]], [36, [60, 64, 67]], [34, [58, 62, 65]], [33, [57, 61, 64]]].entries()) {
        v('triangle', root, i * 4, 3.5, 0.3, { attack: 0.05, decay: 5, cut: 500 })
        triad.forEach((n, j) => {
          v('triangle', n, i * 4, 3.8, 0.05, { attack: 0.6, decay: 6, cut: 1100, pan: (j - 1) * 0.5 })
          v('sine', n + 24, i * 4 + 0.5 + j, 0.5, 0.08, { decay: 1, pan: (j - 1) * 0.4 })
        })
      }
    }),
}

self.onmessage = ({ data: id }) => {
  const s = MUSIC[id]()
  self.postMessage({ id, ...s }, [s.left.buffer, s.right.buffer])
}
