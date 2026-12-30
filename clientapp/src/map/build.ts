import * as THREE from 'three'
import { Brush, random, type V3 } from './brush'
import { piecesFor, towerHeight } from './designs'
import { projects, regions, STEP_X, STEP_Z, type Project } from './world'

// Hur mycket ström projektet har: 1 för det som lever, lägre ju längre det legat stilla.
export const energy = (p: Project) => (p.data ? 1 - p.decay * 0.82 : 0.3)

const GREY = new THREE.Color('#5d6f9c')
export const neon = (p: Project) => new THREE.Color(p.color).lerp(GREY, p.data ? p.decay * 0.75 : 0.7)

function building(body: Brush, glow: Brush, p: Project) {
  const at: V3 = [p.x, 0, p.z]
  const power = energy(p)
  const color = neon(p)
  const dark = new THREE.Color('#0a0e26').lerp(color, 0.04)
  const line = color.clone().multiplyScalar(p.data ? 0.2 + power * 0.75 : 0.3)

  for (const { light, shape, p: pos, s, r } of piecesFor(p)) {
    if (!light) {
      // Inte ansluten: bara konturen.
      if (p.data) body.solid(shape, dark, at, pos, s, r)
      body.outline(shape, line, at, pos, s, r)
    } else if (p.data) glow.solid(shape, color.clone().multiplyScalar(light * power), at, pos, s, r)
  }
  if (!p.data) for (const [shape, , pos, size, turn] of p.landmark) body.outline(shape, line, at, scaled(pos, 0.78, towerHeight(p) + 0.1), scaled(size, 0.78), turn)
}

const scaled = (p: V3, k: number, lift = 0): V3 => [p[0] * k, p[1] * k + lift, p[2] * k]

// Landmärket som hologram ovanpå tornet.
export function buildLandmark(p: Project) {
  const b = new Brush()
  for (const [shape, color, pos, size, turn] of p.landmark) b.solid(shape, new THREE.Color(color), [0, 0, 0], pos, size, turn)
  return b.mesh()
}

// Plattornas ovansidor, med läge och färg till kretsmönstret i shadern.
function padTops() {
  const position: number[] = []
  const color: number[] = []
  const spot: number[] = []
  const hex = new THREE.CircleGeometry(0.97, 6, Math.PI / 6).rotateX(-Math.PI / 2).toNonIndexed().attributes.position.array
  for (const r of regions)
    for (const t of r.tiles) {
      const p = projects.find((q) => q.region === r.id && q.col === t.col && q.row === t.row)
      const c = p ? neon(p) : new THREE.Color(r.color)
      for (let i = 0; i < hex.length; i += 3) {
        position.push(t.x + hex[i], 0.002, t.z + hex[i + 2])
        color.push(c.r, c.g, c.b)
        spot.push(hex[i], hex[i + 2], t.core ? 1 : p ? energy(p) : 0.12)
      }
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3))
  g.setAttribute('spot', new THREE.Float32BufferAttribute(spot, 3))
  return g
}

// Datavägar mellan regionerna: raka ledningar med 45-gradershörn, som på ett kretskort.
function links() {
  const position: number[] = []
  const color: number[] = []
  const along: number[] = []
  const add = (points: [number, number][], from: string, to: string) => {
    const [a, b] = [new THREE.Color(from), new THREE.Color(to)]
    for (const lane of [-0.2, -0.07, 0.07, 0.2]) {
      let length = lane * 9
      for (let i = 1; i < points.length; i++) {
        const [[x0, z0], [x1, z1]] = [points[i - 1], points[i]]
        const d = Math.hypot(x1 - x0, z1 - z0)
        if (!d) continue
        const [nx, nz] = [-(z1 - z0) / d, (x1 - x0) / d]
        const corner = (end: number, w: number) => {
          const [x, z] = end ? [x1, z1] : [x0, z0]
          position.push(x + nx * (lane + w), -0.1, z + nz * (lane + w))
          const c = a.clone().lerp(b, (i - 1 + end) / (points.length - 1))
          color.push(c.r, c.g, c.b)
          along.push(length + end * d, lane)
        }
        for (const [end, w] of [[0, -0.02], [0, 0.02], [1, 0.02], [0, -0.02], [1, 0.02], [1, -0.02]]) corner(end, w)
        length += d
      }
    }
  }
  const row = (n: number) => regions.slice(n * 4, n * 4 + 4)
  for (const r of [row(0), row(1)])
    for (let i = 0; i < 3; i++) {
      const [a, b] = [r[i], r[i + 1]]
      const [x0, x1] = [a.x + STEP_X + 0.86, b.x - STEP_X - 0.86]
      const [mid, half] = [(x0 + x1) / 2, Math.abs(b.z - a.z) / 2]
      add([[x0, a.z], [mid - half, a.z], [mid + half, b.z], [x1, b.z]], a.color, b.color)
    }
  for (let i = 0; i < 4; i++) {
    const [a, b] = [row(0)[i], row(1)[i]]
    for (const side of [-1, 1]) add([[a.x + (side * STEP_X) / 2, a.z + STEP_Z + 0.98], [b.x + (side * STEP_X) / 2, b.z - STEP_Z - 0.98]], a.color, b.color)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3))
  g.setAttribute('along', new THREE.Float32BufferAttribute(along, 2))
  return g
}

export function buildWorld() {
  const body = new Brush()
  const glow = new Brush()
  const slab = new THREE.Color('#090c20')
  for (const r of regions) {
    const rnd = random(r.id)
    const base = new THREE.Color(r.color)
    for (const t of r.tiles) {
      const at: V3 = [t.x, 0, t.z]
      const p = projects.find((q) => q.region === r.id && q.col === t.col && q.row === t.row)
      const color = p ? neon(p) : base
      const k = t.core ? 1.2 : p ? 0.3 + energy(p) * 1.1 : 0.22
      body.solid('hex', slab, at, [0, -0.13, 0], [2, 0.26, 2])
      body.outline('hex', color.clone().multiplyScalar(k), at, [0, -0.13, 0], [2, 0.26, 2])
      // Smalare stomme under plattan, med hängande ledningar.
      body.solid('hex', slab, at, [0, -0.42, 0], [1.3, 0.32, 1.3])
      body.outline('hex', color.clone().multiplyScalar(k * 0.35), at, [0, -0.42, 0], [1.3, 0.32, 1.3])
      for (let i = 0; i < 5; i++) {
        const a = rnd() * Math.PI * 2
        const [x, z, h] = [Math.sin(a) * rnd() * 0.55, Math.cos(a) * rnd() * 0.55, 0.5 + rnd() * rnd() * 3]
        body.solid('box', slab, at, [x, -0.55 - h / 2, z], [0.035, h, 0.035])
        glow.solid('box', color.clone().multiplyScalar(k * 1.6), at, [x, -0.57 - h, z], [0.05, 0.05, 0.05])
      }
      // Kontakterna mellan kärnan och plattorna runt om.
      if (!t.core) {
        const a = Math.atan2(r.x - t.x, r.z - t.z)
        for (const o of [-0.16, 0, 0.16]) glow.solid('box', color.clone().multiplyScalar(k), [t.x, 0, t.z], [o, -0.05, 0.97], [0.03, 0.02, 0.3], [0, 0, 0], a)
      }
      if (p) building(body, glow, p)
    }
  }
  return { body: body.mesh(), wires: body.wires(), glow: glow.mesh(), tops: padTops(), links: links() }
}
