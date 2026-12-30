// Takes pictures of 3D models with the game's own renderer: menu icons and the door posters.
import { AmbientLight, DirectionalLight, Mesh, OrthographicCamera, PerspectiveCamera, Scene, Vector3, WebGLRenderTarget } from 'three'
import { itemGeometry, itemMaterial } from './items.js'
import { wormHead } from './worm.js'
import { Model, ball, box } from './bake.js'

const toByte = new Uint8Array(256)
for (let i = 0; i < 256; i++) {
  const v = i / 255
  toByte[i] = Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055))
}

// Renders `scene` on a transparent background into a new canvas.
function shoot(renderer, scene, camera, w, h) {
  const target = new WebGLRenderTarget(w, h, { samples: 4 })
  const alpha = renderer.getClearAlpha()
  const before = renderer.getRenderTarget()
  renderer.setRenderTarget(target)
  renderer.setClearAlpha(0)
  renderer.clear()
  renderer.render(scene, camera)
  const px = new Uint8Array(w * h * 4)
  renderer.readRenderTargetPixels(target, 0, 0, w, h, px)
  renderer.setRenderTarget(before)
  renderer.setClearAlpha(alpha)
  target.dispose()
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h })
  const ctx = c.getContext('2d')
  const img = ctx.createImageData(w, h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const a = ((h - 1 - y) * w + x) * 4
      const b = (y * w + x) * 4
      const al = px[a + 3]
      const k = al ? 255 / al : 0 // targets hold premultiplied, linear colour
      for (let i = 0; i < 3; i++) img.data[b + i] = toByte[Math.min(255, Math.round(px[a + i] * k))]
      img.data[b + 3] = al
    }
  }
  ctx.putImageData(img, 0, 0)
  return c
}

function studio(color = '#ffffff', power = 1) {
  const scene = new Scene()
  scene.add(new AmbientLight(color, 1.5 * power))
  const key = new DirectionalLight(color, 2.6 * power)
  key.position.set(-1.5, 2.5, 3)
  scene.add(key)
  return scene
}

const icons = new Map()
// Data URL of an item's picture, made the first time it is asked for.
export function icon(renderer, id, size = 144) {
  let url = icons.get(id)
  if (url) return url
  const geometry = itemGeometry(id)
  if (!geometry) return ''
  const scene = studio()
  const mesh = new Mesh(geometry, itemMaterial)
  mesh.rotation.set(0.32, -0.5, ['flashlight', 'flare', 'noodle', 'launcher', 'trident'].includes(id) ? -0.6 : 0.06)
  mesh.updateMatrixWorld()
  // Frame it: fit the turned model's points into the square.
  const a = geometry.attributes.position
  const v = new Vector3()
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9
  for (let i = 0; i < a.count; i++) {
    v.fromBufferAttribute(a, i).applyMatrix4(mesh.matrixWorld)
    x0 = Math.min(x0, v.x)
    x1 = Math.max(x1, v.x)
    y0 = Math.min(y0, v.y)
    y1 = Math.max(y1, v.y)
  }
  const half = (Math.max(x1 - x0, y1 - y0) / 2) * 1.12
  const cx = (x0 + x1) / 2
  const cy = (y0 + y1) / 2
  const camera = new OrthographicCamera(cx - half, cx + half, cy + half, cy - half, 0.1, 40)
  camera.position.z = 15
  scene.add(mesh)
  const shot = shoot(renderer, scene, camera, size, size)
  // A dark cartoon outline.
  const c = Object.assign(document.createElement('canvas'), { width: size, height: size })
  const ctx = c.getContext('2d')
  ctx.filter = 'brightness(0)'
  const o = size / 48
  for (let i = 0; i < 12; i++) ctx.drawImage(shot, Math.cos((i / 6) * Math.PI) * o, Math.sin((i / 6) * Math.PI) * o)
  ctx.filter = 'none'
  ctx.drawImage(shot, 0, 0)
  url = c.toDataURL()
  icons.set(id, url)
  return url
}

// The picture on a door's sign: our worm looming behind a panicking swimmer. Red and dark, with a
// flare, for Lights Out.
export function poster(renderer, lightsOut, w = 384, h = 216) {
  const scene = studio(lightsOut ? '#ff3020' : '#ffffff', lightsOut ? 0.95 : 1)
  const m = new Model()
  wormHead(m)
  for (const g of m.parts) {
    g.scale(1.75, 1.75, 1.75)
    g.rotateZ(-0.16)
    g.rotateY(-0.12)
    g.translate(1.05, 0.55, -1.6)
  }
  // The swimmer: a blocky original little fellow with ginger hair, arms up.
  const add = (g, o) => m.add(g, { ...o, at: [o.at[0], o.at[1] + 0.62, o.at[2]] })
  const sx = lightsOut ? -1.5 : -0.55
  add(box(0.14), { at: [sx, -1.0, 1], size: [0.95, 0.95, 0.9], color: '#f4c89a' })
  add(ball(14, 10), { at: [sx, -0.5, 0.95], size: [1.2, 0.72, 1.12], color: '#d9632a' })
  for (let i = 0; i < 6; i++) add(ball(9, 7), { at: [sx - 0.5 + i * 0.2, -0.42 + (i % 2) * 0.1, 1.38], size: 0.36, color: i % 2 ? '#e87a35' : '#d9632a' })
  for (const x of [-0.2, 0.2]) {
    add(ball(12, 9), { at: [sx + x, -0.94, 1.46], size: [0.3, 0.36, 0.14], color: '#ffffff' })
    add(ball(8, 6), { at: [sx + x, -0.94, 1.53], size: 0.11, color: '#101018' })
  }
  add(ball(12, 9), { at: [sx, -1.26, 1.46], size: [0.36, 0.26, 0.12], color: '#5a1626' })
  for (const s of lightsOut ? [-1] : [-1, 1]) add(box(0.16), { at: [sx + s * 0.95, -1.15, 1.1], size: [0.34, 1.1, 0.36], rot: [0, 0, -s * 0.5], color: '#f4c89a' })
  if (lightsOut) {
    add(box(0.16), { at: [sx + 0.85, -0.95, 1.2], size: [0.34, 1.2, 0.36], rot: [0, 0, -0.35], color: '#f4c89a' })
    add(box(0.1), { at: [sx + 1.15, -0.1, 1.3], size: [0.16, 0.7, 0.16], rot: [0, 0, -0.25], color: '#ffffff' })
  }
  const geometry = m.geometry()
  scene.add(new Mesh(geometry, itemMaterial))
  const camera = new PerspectiveCamera(34, w / h, 0.1, 50)
  camera.position.set(0, -0.1, 9)
  camera.lookAt(0, 0, 0)
  const shot = shoot(renderer, scene, camera, w, h)
  geometry.dispose()

  const c = Object.assign(document.createElement('canvas'), { width: w, height: h })
  const ctx = c.getContext('2d')
  const bg = ctx.createLinearGradient(0, 0, 0, h)
  for (const [at, col] of lightsOut ? [[0, '#050102'], [1, '#2c0505']] : [[0, '#0a2c63'], [0.5, '#0f6fb5'], [1, '#23b7e8']]) bg.addColorStop(at, col)
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, w, h)
  // Water light
  ctx.lineWidth = 2.5
  ctx.strokeStyle = lightsOut ? 'rgba(255,60,30,0.14)' : 'rgba(190,240,255,0.38)'
  for (let y = 20; y < h; y += 17) {
    ctx.beginPath()
    for (let x = -10; x <= w; x += 10) ctx.lineTo(x, y + Math.sin(x * 0.05 + y) * 6 + Math.sin(x * 0.13 + y * 2) * 3)
    ctx.stroke()
  }
  ctx.drawImage(shot, 0, 0)
  if (lightsOut) {
    const [fx, fy] = [w * 0.445, h * 0.24]
    const g = ctx.createRadialGradient(fx, fy, 2, fx, fy, 84)
    g.addColorStop(0, 'rgba(255,250,220,1)')
    g.addColorStop(0.15, 'rgba(255,170,60,0.85)')
    g.addColorStop(1, 'rgba(255,40,10,0)')
    ctx.globalCompositeOperation = 'lighter'
    ctx.fillStyle = g
    ctx.fillRect(0, 0, w, h)
    ctx.globalCompositeOperation = 'source-over'
  } else {
    // Splash along the bottom
    ctx.fillStyle = 'rgba(232,250,255,0.92)'
    for (let i = 0; i < 46; i++) {
      const x = (i / 46) * w * 0.92 + 4
      const r = 5 + ((i * 7) % 9)
      ctx.beginPath()
      ctx.arc(x, h - 6 - ((i * 13) % 15), r, 0, 7)
      ctx.fill()
    }
    ctx.fillStyle = 'rgba(35,170,225,0.8)'
    ctx.fillRect(0, h - 9, w, 9)
  }
  return c
}
