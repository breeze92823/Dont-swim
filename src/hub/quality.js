// Graphics level + automatic scaling. The chosen preset is a ceiling: when the frame rate stays low
// the resolution drops first, then the preset; both creep back after a long smooth stretch.
import { AUTO_QUALITY as A, graphicsPreset } from '../config.js'
import { prefs } from '../prefs.js'

const LEVELS = ['Low', 'Medium', 'High']

export function createQuality(renderer, apply) {
  let chosen = 'High'
  let level = 2
  let scale = 1
  let frames = 0
  let time = 0
  let smooth = 0
  let cooldown = 3 // s before judging: start-up is never smooth
  let fps = 0

  function use() {
    const preset = graphicsPreset(LEVELS[level])
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, preset.dpr) * scale)
    apply(preset, LEVELS[level])
  }
  return {
    get fps() {
      return fps
    },
    get label() {
      return `${LEVELS[level]} x${scale.toFixed(2)}`
    },
    set(name) {
      chosen = name === 'Ultra' ? 'High' : name
      level = Math.max(0, LEVELS.indexOf(chosen))
      scale = 1
      cooldown = 2
      use()
    },
    frame(dt) {
      frames++
      time += dt
      if (time < A.sampleSeconds) return
      fps = frames / time
      frames = time = 0
      if (cooldown > 0) return (cooldown -= A.sampleSeconds)
      if (!prefs.autoQuality || document.hidden) return
      if (fps < A.low) {
        smooth = 0
        if (scale > A.minScale + 0.01) scale = Math.max(A.minScale, scale - 0.2)
        else if (level > 0) {
          level--
          scale = 1
        } else return
        cooldown = 2
        use()
      } else if (fps >= A.high) {
        smooth += A.sampleSeconds
        if (smooth < A.upAfter) return
        smooth = 0
        if (scale < 0.99) scale = Math.min(1, scale + 0.2)
        else if (level < LEVELS.indexOf(chosen)) level++
        else return
        cooldown = 4
        use()
      }
    },
  }
}
