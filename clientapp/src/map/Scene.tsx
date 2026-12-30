import { PerformanceMonitor } from '@react-three/drei'
import { Canvas, useFrame } from '@react-three/fiber'
import { Bloom, EffectComposer, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import * as THREE from 'three'
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js'
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js'
import { buildLandmark, buildWorld, energy, neon } from './build'
import { CameraRig, type Trip } from './CameraRig'
import { towerHeight } from './designs'
import { Circuits, City, Clock, hologram, SkyLights, Void } from './Space'
import { Signs } from './Signs'
import { projects, regions, type Project } from './world'

type Pointing = { hovered: Project | null; selected: Project | null; onHover: (p: Project | null) => void; onSelect: (p: Project | null) => void }

function World() {
  const [world, wires] = useMemo(() => {
    const w = buildWorld()
    return [w, new LineSegments2(w.wires, new LineMaterial({ vertexColors: true, linewidth: 1.5 }))]
  }, [])
  useEffect(() => () => wires.geometry.dispose(), [wires])
  return (
    <>
      <mesh geometry={world.body}>
        <meshStandardMaterial vertexColors roughness={0.35} metalness={0.4} polygonOffset polygonOffsetFactor={1} polygonOffsetUnits={1} />
      </mesh>
      <primitive object={wires} />
      <mesh geometry={world.glow}>
        <meshBasicMaterial vertexColors />
      </mesh>
      <Circuits tops={world.tops} links={world.links} />
    </>
  )
}

// Projektens landmärken som hologram. De står stilla: rörelse på varje projekt gör kartan orolig.
function Holograms() {
  const connected = useMemo(() => projects.filter((p) => p.data).map((p) => ({ p, geometry: buildLandmark(p), material: hologram(neon(p), energy(p)) })), [])
  return connected.map(({ p, geometry, material }) => (
    <mesh key={p.id} geometry={geometry} material={material} position={[p.x, towerHeight(p) + 0.1, p.z]} scale={0.78} />
  ))
}

const hexRing = new THREE.TorusGeometry(1, 0.022, 4, 6).rotateX(Math.PI / 2)
const coreBeam = new THREE.CylinderGeometry(0.16, 0.3, 3.4, 6, 1, true).translate(0, 1.7, 0)
const beamShape = new THREE.CylinderGeometry(0.72, 0.8, 4.2, 6, 1, true).translate(0, 2.1, 0)
const beam = (color: THREE.Color, strength: number) =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: { color: { value: color }, strength: { value: strength } },
    vertexShader: 'varying float h; void main() { h = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying float h; uniform float strength; uniform vec3 color; void main() { gl_FragColor = vec4(color * pow(clamp(1.0 - h, 0.0, 1.0), 1.8) * strength * 0.8, 1.0); }',
  })

// Regionens kärna: ringar i regionens färg runt en ljusstråle.
function Cores() {
  const materials = useMemo(() => regions.map((r) => [beam(new THREE.Color(r.color), 0.5), new THREE.MeshBasicMaterial({ color: new THREE.Color(r.color).multiplyScalar(1.5) })]), [])
  return regions.map((r, i) => (
    <group key={r.id} position={[r.x, 0, r.z]}>
      <mesh geometry={coreBeam} material={materials[i][0]} />
      {[0.62, 0.44, 0.27].map((s, j) => (
        <mesh key={s} geometry={hexRing} material={materials[i][1]} position-y={0.12 + j * 0.2} scale={[s, 1, s]} />
      ))}
    </group>
  ))
}

const AMBER = new THREE.Color('#ffae1a')
const amberBeam = beam(AMBER, 0.42)
const gem = new THREE.OctahedronGeometry(0.17, 0).scale(1, 1.5, 1)

// Bärnstensfärgad ljuspelare och kristall där ett beslut väntar. Ingen region har den färgen.
function Beacons() {
  return projects
    .filter((p) => p.decisions.length)
    .map((p) => (
      <group key={p.id} position={[p.x, 0.02, p.z]}>
        <mesh geometry={beamShape} material={amberBeam} />
        <mesh geometry={gem} position-y={towerHeight(p) + 1.45}>
          <meshStandardMaterial color="#ffae1a" emissive="#ff9d00" emissiveIntensity={0.75} roughness={0.4} flatShading />
        </mesh>
      </group>
    ))
}

const tile = new THREE.CylinderGeometry(1, 1, 1, 6).translate(0, 0.5, 0)
const frame = new THREE.RingGeometry(0.88, 0.96, 6, 1, Math.PI / 6).rotateX(-Math.PI / 2)

function Targets({ hovered, selected, onHover, onSelect }: Pointing) {
  return (
    <>
      {projects.map((p) => (
        <mesh
          key={p.id}
          geometry={tile}
          position={[p.x, 0, p.z]}
          scale={[1, towerHeight(p) + 1, 1]}
          visible={false}
          onClick={(e) => {
            e.stopPropagation()
            if (e.delta < 5) onSelect(p)
          }}
          onPointerOver={(e) => {
            e.stopPropagation()
            // Inget kort medan man drar i kartan.
            if (e.pointerType !== 'touch' && !e.buttons) onHover(p)
          }}
          onPointerOut={() => onHover(null)}
        />
      ))}
      {[selected, hovered].map(
        (p, i) =>
          p && (
            <mesh key={i} geometry={frame} position={[p.x, 0.02, p.z]}>
              <meshBasicMaterial color={i ? [1, 1, 1] : [2, 2, 2]} transparent opacity={i ? 0.7 : 1} />
            </mesh>
          ),
      )}
    </>
  )
}

// Placerar kortet och de osynliga knapparna som gör kartan åtkomlig med tangentbord och skärmläsare.
function PlaceHtml({ layer, card, hovered }: { layer: RefObject<HTMLDivElement | null>; card: RefObject<HTMLDivElement | null>; hovered: Project | null }) {
  const v = useMemo(() => new THREE.Vector3(), [])
  useFrame(({ camera, size }) => {
    if (!layer.current) return
    const tan = Math.tan(((camera as THREE.PerspectiveCamera).fov * Math.PI) / 360)
    projects.forEach((p, i) => {
      v.set(p.x, 0, p.z).project(camera)
      const button = layer.current!.children[i] as HTMLElement
      button.style.transform = `translate(${(((v.x + 1) / 2) * size.width).toFixed(1)}px, ${(((1 - v.y) / 2) * size.height).toFixed(1)}px) translate(-50%, -50%)`
    })
    if (hovered && card.current) {
      // Kortet står bredvid rutan så att varken rutan eller knapparna täcks.
      const { offsetWidth: w, offsetHeight: h } = card.current
      const gap = size.height / (2 * tan * camera.position.distanceTo(v.set(hovered.x, 0, hovered.z))) + 24
      v.set(hovered.x, 0.6, hovered.z).project(camera)
      const x = ((v.x + 1) / 2) * size.width
      const y = ((1 - v.y) / 2) * size.height
      const left = x + gap + w < size.width - 12 ? x + gap : x - gap - w
      card.current.style.transform = `translate(${Math.max(12, left)}px, ${THREE.MathUtils.clamp(y - h / 2, 12, Math.max(12, size.height - h - 90))}px)`
      card.current.style.opacity = '1'
    }
  })
  return null
}

type Props = Pointing & {
  version: number
  trip: Trip
  onTurn: (radians: number) => void
  card: RefObject<HTMLDivElement | null>
}

export function Scene({ version, trip, onTurn, card, ...pointing }: Props) {
  const { hovered, selected, onHover, onSelect } = pointing
  const layer = useRef<HTMLDivElement>(null)
  const [sharpness, setSharpness] = useState(Math.min(devicePixelRatio, 2))
  const onGrab = useCallback(() => onHover(null), [onHover])
  return (
    <>
      <Canvas
        dpr={sharpness}
        camera={{ fov: 44, near: 0.5, far: 700 }}
        gl={{ antialias: false, powerPreference: 'high-performance' }}
        style={{ cursor: hovered ? 'pointer' : 'grab' }}
        onPointerMissed={(e) => e.button === 0 && onSelect(null)}
      >
        <PerformanceMonitor onDecline={() => setSharpness((s) => Math.max(1, s - 0.5))} />
        <Clock />
        <Void />
        <City />
        <SkyLights />
        {/* Allt som byggs av data. Ny version, nya byggnader. Kameran står kvar. */}
        <Fragment key={version}>
          <World />
          <Holograms />
          <Cores />
          <Beacons />
          <Targets {...pointing} />
          <Signs {...pointing} />
        </Fragment>
        <CameraRig target={selected} trip={trip} onTurn={onTurn} onGrab={onGrab} />
        <PlaceHtml layer={layer} card={card} hovered={hovered} />
        <EffectComposer multisampling={4}>
          <Bloom mipmapBlur luminanceThreshold={0.55} luminanceSmoothing={0.35} intensity={0.85} radius={0.68} />
          <ToneMapping mode={ToneMappingMode.NEUTRAL} />
          <Vignette offset={0.3} darkness={0.55} />
        </EffectComposer>
      </Canvas>
      <div className="signs" ref={layer}>
        {projects.map((p) => (
          <button
            key={p.id}
            className="tile-label"
            onClick={() => onSelect(p)}
            onFocus={(e) => e.target.matches(':focus-visible') && onHover(p)}
            onBlur={() => onHover(null)}
          >
            {p.name}
          </button>
        ))}
      </div>
    </>
  )
}
