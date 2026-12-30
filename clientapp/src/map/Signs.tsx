import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { energy, neon } from './build'
import { projects, type Project } from './world'

const FONT = '700 96px "Chakra Petch"'
const TEXT = 0.25 // bokstävernas storlek på kartan, där plattans radie är 1
const WIDEST = 1.85
const READABLE = 15 // minsta textstorlek i bildpunkter på en skylt som måste gå att läsa
const REACH = 1.04 // cirkeln som skylten glider längs, precis utanför plattans hörn

// Skylten ritas i vitt på mörk botten. Materialets färg ger den sedan neonljuset.
function board(name: string) {
  const canvas = document.createElement('canvas')
  const c = canvas.getContext('2d')!
  c.font = FONT
  canvas.width = Math.ceil(c.measureText(name).width) + 72
  canvas.height = 136
  c.fillStyle = '#262626'
  c.fillRect(0, 0, canvas.width, canvas.height)
  c.strokeStyle = '#8c8c8c'
  c.lineWidth = 6
  c.strokeRect(3, 3, canvas.width - 6, canvas.height - 6)
  c.font = FONT
  c.textAlign = 'center'
  c.textBaseline = 'alphabetic'
  c.fillStyle = '#fff'
  c.fillText(name, canvas.width / 2, 100)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  const k = Math.min(TEXT / 96, WIDEST / canvas.width)
  return { map, width: canvas.width * k, height: canvas.height * k, text: 96 * k }
}

// En släckt skylt går inte att peka på. En tänd vinner över osynliga träffytor framför den.
function raycast(this: THREE.Mesh, ray: THREE.Raycaster, hits: THREE.Intersection[]) {
  if (!this.userData.lit) return
  const before = hits.length
  THREE.Mesh.prototype.raycast.call(this, ray, hits)
  for (const hit of hits.slice(before)) hit.distance = 0
}

const plate = new THREE.PlaneGeometry(1, 1)

type Props = { hovered: Project | null; selected: Project | null; onHover: (p: Project | null) => void; onSelect: (p: Project) => void }

// Projektens namn som neonskyltar som glider runt plattan och alltid är vända mot kameran.
export function Signs({ hovered, selected, onHover, onSelect }: Props) {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    document.fonts.load(FONT).finally(() => setReady(true))
  }, [])
  const signs = useMemo(
    () =>
      ready
        ? projects.map((p) => {
            const color = p.decisions.length ? new THREE.Color('#ffae1a') : neon(p).lerp(new THREE.Color('#fff'), 0.3)
            const material = new THREE.MeshBasicMaterial({ transparent: true, side: THREE.DoubleSide })
            const b = board(p.name)
            material.map = b.map
            return { p, ...b, color, material, power: p.decisions.length ? 1.25 : 0.4 + energy(p) * 0.8 }
          })
        : [],
    [ready],
  )
  useEffect(() => () => signs.forEach(({ map }) => map.dispose()), [signs])
  const group = useRef<THREE.Group>(null)

  useFrame(({ camera, size }) => {
    const e = camera.matrixWorld.elements
    const turn = Math.atan2(e[8], e[10])
    const tan = Math.tan(((camera as THREE.PerspectiveCamera).fov * Math.PI) / 360)
    signs.forEach(({ p, width, height, text, color, material, power }, i) => {
      const mesh = group.current!.children[i] as THREE.Mesh
      const pointed = p === hovered || p === selected
      const urgent = pointed || p.decisions.length > 0
      const x = p.x + Math.sin(turn) * REACH
      const z = p.z + Math.cos(turn) * REACH
      const pixels = size.height / (2 * tan * camera.position.distanceTo(mesh.position.set(x, 0, z)))
      const lit = urgent ? 1 : THREE.MathUtils.smoothstep(pixels, 42, 62)
      const scale = urgent ? Math.max(1, READABLE / (text * pixels)) : 1
      mesh.position.y = 0.1 - (height * scale) / 2
      mesh.rotation.set(-0.3, turn, 0, 'YXZ')
      mesh.scale.set(width * scale, height * scale, 1)
      mesh.renderOrder = pointed ? 3 : urgent ? 2 : 1
      mesh.userData.lit = lit > 0.3
      material.color.copy(color).multiplyScalar(0.12 + (pointed ? 1.4 : power) * lit)
      // Det som väntar på beslut ska synas även bakom en annan byggnad.
      material.depthTest = !urgent
    })
  })

  return (
    <group ref={group}>
      {signs.map(({ p, material }) => (
        <mesh
          key={p.id}
          geometry={plate}
          material={material}
          raycast={raycast}
          onClick={(e) => {
            e.stopPropagation()
            if (e.delta < 5) onSelect(p)
          }}
          onPointerOver={(e) => {
            e.stopPropagation()
            if (e.pointerType !== 'touch' && !e.buttons) onHover(p)
          }}
          onPointerOut={() => onHover(null)}
        />
      ))}
    </group>
  )
}
