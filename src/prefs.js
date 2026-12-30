// Settings Boxity has no key for, kept in this browser.
const KEY = 'dont-swim-prefs'
const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
export const prefs = { sfx: 80, calm, autoQuality: true, captions: false } // captions: important sounds of the game also as words
try {
  const saved = JSON.parse(localStorage.getItem(KEY)) || {}
  for (const k in prefs) if (typeof saved[k] === typeof prefs[k]) prefs[k] = saved[k]
} catch {
  // Private browsing.
}
const listeners = new Set()
export function onPref(fn) {
  listeners.add(fn)
  for (const k in prefs) fn(k, prefs[k])
}
export function setPref(key, value) {
  prefs[key] = value
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs))
  } catch {
    // Ignore.
  }
  for (const fn of listeners) fn(key, value)
}
