// Developer overlay: what a frame costs. ` toggles it.
export function createOverlay(renderer, root) {
  const el = document.createElement('pre')
  el.className = 'g-stats'
  el.hidden = true
  root.append(el)
  const N = 120
  const gaps = new Float32Array(N) // ms between frames
  const work = new Float32Array(N) // ms our own code took
  let at = 0
  let filled = 0
  let next = 0
  const last = { fps: 0, frame: 0, worst: 0, cpu: 0, calls: 0, triangles: 0, geometries: 0, textures: 0, heapMB: null }
  const sorted = new Float32Array(N)
  return {
    last,
    toggle: () => (el.hidden = !el.hidden),
    show: () => (el.hidden = false),
    frame(gap, cpu, extra) {
      gaps[at] = gap
      work[at] = cpu
      at = (at + 1) % N
      filled = Math.min(N, filled + 1)
      const now = performance.now()
      if (now < next) return
      next = now + 500
      let sum = 0
      let sumCpu = 0
      for (let i = 0; i < filled; i++) {
        sum += gaps[i]
        sumCpu += work[i]
      }
      sorted.set(gaps)
      sorted.subarray(0, filled).sort()
      const i = renderer.info
      last.frame = sum / filled
      last.fps = 1000 / last.frame
      last.worst = sorted[Math.floor((filled - 1) * 0.95)]
      last.cpu = sumCpu / filled
      last.calls = i.render.calls
      last.triangles = i.render.triangles
      last.geometries = i.memory.geometries
      last.textures = i.memory.textures
      last.heapMB = performance.memory ? performance.memory.usedJSHeapSize / 1048576 : null
      if (el.hidden) return
      el.textContent =
        `${last.fps.toFixed(0)} fps  ${last.frame.toFixed(1)} ms (95%: ${last.worst.toFixed(1)})\n` +
        `our code ${last.cpu.toFixed(2)} ms\n` +
        `${last.calls} calls  ${(last.triangles / 1000).toFixed(1)}k tris\n` +
        `${last.geometries} geo  ${last.textures} tex  ${last.heapMB ? `${last.heapMB.toFixed(0)} MB` : 'no heap info'}\n${extra()}`
    },
    dispose: () => el.remove(),
  }
}
