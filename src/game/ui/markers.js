// A name and hearts over every other player in the hall; for your own party also an arrow at the
// edge of the screen when they are out of view.
import { Vector3 } from 'three'
import { h } from '../../ui/dom.js'

const v = new Vector3()
export function createMarkers(root) {
  const layer = h('div.g-marks')
  root.prepend(layer)
  const marks = new Map()
  const make = () => {
    const hearts = h('i')
    const name = h('span')
    const arrow = h('u', { html: '<svg viewBox="0 0 20 20"><path d="M10 1 18 16 10 12 2 16z"/></svg>' })
    const chat = h('p', { hidden: true })
    const el = h('div.g-mark', {}, chat, arrow, name, hearts)
    layer.append(el)
    return { el, name, hearts, arrow, chat, until: 0, text: '', n: -1 }
  }
  return {
    // What somebody said in Boxity's chat, over their head (already filtered by Boxity).
    say(id, text, seconds) {
      if (!marks.has(id)) marks.set(id, make())
      const k = marks.get(id)
      k.chat.textContent = text
      k.chat.hidden = false
      k.until = performance.now() + seconds * 1000
    },
    update(mates, party, camera, hidden) {
      const w = innerWidth
      const hh = innerHeight
      for (const m of mates.values()) {
        let k = marks.get(m.id)
        const friend = !!party && m.party === party
        const d = Math.hypot(m.body.x - camera.position.x, m.body.z - camera.position.z)
        if (hidden || !m.seen || (!friend && d > 38)) {
          if (k) k.el.hidden = true
          continue
        }
        if (!k) marks.set(m.id, (k = make()))
        v.set(m.body.x, m.body.y + 2.15, m.body.z).project(camera)
        const behind = v.z > 1
        let x = ((behind ? -v.x : v.x) * 0.5 + 0.5) * w
        let y = (0.5 - v.y * 0.5) * hh
        const out = behind || x < 20 || x > w - 20 || y < 20 || y > hh - 20
        if (out && !friend) {
          k.el.hidden = true
          continue
        }
        k.el.hidden = false
        if (out) {
          const dx = x - w / 2
          const dy = behind ? hh : y - hh / 2
          const s = Math.min((w / 2 - 46) / Math.max(1, Math.abs(dx)), (hh / 2 - 118) / Math.max(1, Math.abs(dy)))
          x = w / 2 + dx * s
          y = hh / 2 + dy * s
          k.arrow.style.transform = `rotate(${Math.atan2(dy, dx) + Math.PI / 2}rad)`
        }
        k.el.classList.toggle('out', out)
        k.el.classList.toggle('friend', friend)
        k.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`
        k.el.style.opacity = friend ? 1 : Math.min(1, (40 - d) / 12).toFixed(2)
        if (!k.chat.hidden && performance.now() > k.until) k.chat.hidden = true
        const text = d > 12 && friend ? `${m.name} ${Math.round(d)}m` : m.name
        if (k.text !== text) k.name.textContent = k.text = text
        if (k.n !== m.hearts) {
          k.n = m.hearts
          k.hearts.textContent = '\u2665'.repeat(Math.max(0, m.hearts))
        }
      }
      for (const [id, k] of marks) {
        if (mates.has(id)) continue
        k.el.remove()
        marks.delete(id)
      }
    },
  }
}
