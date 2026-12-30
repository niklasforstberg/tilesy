// Samlar allt som inte rör sig i några få stora geometrier i stället för tusentals objekt.
import * as THREE from 'three'
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js'

export type Shape = 'box' | 'cyl' | 'cone' | 'ball' | 'ring' | 'roof' | 'hex' | 'tri' | 'dome'
export type V3 = [number, number, number]

const roof = new THREE.CylinderGeometry(0.577, 0.577, 1, 3).rotateX(-Math.PI / 2).rotateY(Math.PI / 2)
{
  // Taket normaliseras till 1 x 1 x 1 med basen i y = 0 och nocken längs x.
  roof.computeBoundingBox()
  const b = roof.boundingBox!
  roof.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2)
  roof.scale(1 / (b.max.x - b.min.x), 1 / (b.max.y - b.min.y), 1 / (b.max.z - b.min.z))
}

function prepare(geometry: THREE.BufferGeometry, outline = geometry, angle = 25) {
  const g = geometry.toNonIndexed()
  return {
    position: g.attributes.position.array,
    normal: g.attributes.normal.array,
    count: g.attributes.position.count,
    edges: new THREE.EdgesGeometry(outline, angle).attributes.position.array,
  }
}

const shapes: Record<Shape, ReturnType<typeof prepare>> = {
  box: prepare(new THREE.BoxGeometry(1, 1, 1)),
  cyl: prepare(new THREE.CylinderGeometry(0.5, 0.5, 1, 24)),
  cone: prepare(new THREE.ConeGeometry(0.5, 1, 24), new THREE.ConeGeometry(0.5, 1, 8)),
  ball: prepare(new THREE.SphereGeometry(0.5, 24, 16), new THREE.IcosahedronGeometry(0.5, 1)),
  ring: prepare(new THREE.TorusGeometry(0.46, 0.05, 8, 36), new THREE.TorusGeometry(0.46, 0.05, 4, 18)),
  roof: prepare(roof),
  hex: prepare(new THREE.CylinderGeometry(0.5, 0.5, 1, 6)),
  tri: prepare(new THREE.CylinderGeometry(0.5, 0.5, 1, 3)),
  dome: prepare(new THREE.SphereGeometry(0.5, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2), undefined, 12),
}

const v = new THREE.Vector3()
const local = new THREE.Matrix4()
const normalMatrix = new THREE.Matrix3()

export class Brush {
  private position: number[] = []
  private normal: number[] = []
  private color: number[] = []
  private lines: number[] = []
  private lineColor: number[] = []

  private place(origin: V3, turn: number, p: V3, s: V3, r: V3) {
    local.compose(v.set(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(...s))
    return local.premultiply(new THREE.Matrix4().makeRotationY(turn).setPosition(...origin))
  }

  solid(shape: Shape, color: THREE.Color, origin: V3, p: V3, s: V3, r: V3 = [0, 0, 0], turn = 0) {
    const { position, normal, count } = shapes[shape]
    const m = this.place(origin, turn, p, s, r)
    normalMatrix.getNormalMatrix(m)
    for (let i = 0; i < count; i++) {
      v.fromArray(position, i * 3).applyMatrix4(m)
      this.position.push(v.x, v.y, v.z)
      v.fromArray(normal, i * 3).applyMatrix3(normalMatrix).normalize()
      this.normal.push(v.x, v.y, v.z)
      this.color.push(color.r, color.g, color.b)
    }
  }

  outline(shape: Shape, color: THREE.Color, origin: V3, p: V3, s: V3, r: V3 = [0, 0, 0], turn = 0) {
    const { edges } = shapes[shape]
    const m = this.place(origin, turn, p, s, r)
    for (let i = 0; i < edges.length; i += 3) {
      v.fromArray(edges, i).applyMatrix4(m)
      this.lines.push(v.x, v.y, v.z)
      this.lineColor.push(color.r, color.g, color.b)
    }
  }

  mesh() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normal, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.color, 3))
    return g
  }

  wires() {
    return new LineSegmentsGeometry().setPositions(this.lines).setColors(this.lineColor)
  }
}

// Slump med frö: samma värld varje gång.
export function random(seed: string) {
  let h = 2166136261
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  return () => {
    h = (h + 0x6d2b79f5) | 0
    let t = Math.imul(h ^ (h >>> 15), 1 | h)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
