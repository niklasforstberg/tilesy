import { MapControls } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useCallback, useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { MapControls as Controls } from 'three-stdlib'
import { calm } from './Space'
import type { Project, Region } from './world'

// Kamerans lutning: 0 är rakt uppifrån, 1,57 är i höjd med marken.
const LOW = 1.36 // hela kartan, så lågt att vintersolen kommer med i bild
const CLOSE = 1.0 // en region
const STEEP = 0.8 // stående skärm, där kartan behöver höjden
const KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight'])

// Vart kameran ska: hela kartan eller en region. Ett nytt objekt betyder en ny resa, även till samma plats.
export type Trip = { region: Region | null }
type Props = { target: Project | null; trip: Trip; onTurn: (radians: number) => void; onGrab: () => void }

export function CameraRig({ target, trip, onTurn, onGrab }: Props) {
  const { camera, size, gl } = useThree()
  // Hela kartytan, så att det går att dra och zooma även när pekaren står på en skylt.
  const surface = useMemo(() => gl.domElement.closest<HTMLElement>('.map')!, [gl])
  const controls = useRef<Controls>(null)
  const goal = useRef<{ at: THREE.Vector3; radius: number; phi: number; theta: number } | null>(null)
  const started = useRef(false)
  const pressed = useRef(new Set<string>())
  const speed = useRef(new THREE.Vector3())
  const tmp = useMemo(() => ({ s: new THREE.Spherical(), v: new THREE.Vector3() }), [])

  // På en stående skärm visas kartan från sidan, annars blir den för liten.
  const upright = size.width / size.height < 0.8
  const [north, overview, near] = useMemo(() => {
    const tan = Math.tan(((camera as THREE.PerspectiveCamera).fov * Math.PI) / 360)
    const aspect = size.width / size.height
    const [w, d] = upright ? [18, 40] : [39, 16]
    return [upright ? Math.PI / 2 : 0, Math.max(w / (2 * tan * aspect), d / (2 * tan)) + 3, Math.max(8.6 / (2 * tan * aspect), 8 / (2 * tan)) + 2]
  }, [camera, size.width, size.height, upright])

  useEffect(() => {
    const r = trip.region
    // Hela kartan siktas lite ovanför plattorna, så att horisonten kommer med i bild.
    goal.current = r
      ? { at: new THREE.Vector3(r.x, 0.2, r.z + 0.3), radius: near, phi: upright ? STEEP : CLOSE, theta: north }
      : { at: new THREE.Vector3(0, upright ? 0 : 4.6, 0.4), radius: overview, phi: upright ? STEEP : LOW, theta: north }
    if (!started.current) {
      started.current = true
      controls.current!.target.copy(goal.current.at)
      camera.position.setFromSphericalCoords(overview * (calm ? 1 : 1.45), goal.current.phi, north - (calm ? 0 : 0.45)).add(goal.current.at)
    }
  }, [trip, overview, near, north, upright, camera])

  useEffect(() => {
    if (!target) return
    const c = controls.current!
    tmp.s.setFromVector3(tmp.v.copy(camera.position).sub(c.target))
    const radius = THREE.MathUtils.clamp(tmp.s.radius, 9, 14)
    // Panelen täcker högerkanten på dator och nedre delen på mobil, så målet förskjuts i bild.
    const phone = size.width < 700
    const [right, down] = phone ? [0, radius * 0.16] : [radius * 0.12, 0]
    const { theta } = tmp.s
    goal.current = {
      at: new THREE.Vector3(target.x + Math.cos(theta) * right + Math.sin(theta) * down, 0.4, target.z - Math.sin(theta) * right + Math.cos(theta) * down),
      radius,
      phi: Math.min(tmp.s.phi, 1.05),
      theta,
    }
    // Bara ett nytt projekt ska flytta kameran, inte ny data om samma projekt.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target?.id, camera, size.width, tmp])

  useEffect(() => {
    const keys = pressed.current
    const down = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || !KEYS.has(e.code)) return
      keys.add(e.code)
      goal.current = null
    }
    const up = (e: KeyboardEvent) => keys.delete(e.code)
    const clear = () => keys.clear()
    addEventListener('keydown', down)
    addEventListener('keyup', up)
    addEventListener('blur', clear)
    return () => {
      removeEventListener('keydown', down)
      removeEventListener('keyup', up)
      removeEventListener('blur', clear)
    }
  }, [])

  // Måste vara samma funktion hela tiden: byts den kopplas kontrollerna om, och mitt i ett drag slutar de då att fungera.
  const grab = useCallback(() => {
    goal.current = null
    onGrab()
  }, [onGrab])

  useFrame((_, delta) => {
    const c = controls.current
    if (!c) return
    const dt = Math.min(delta, 0.05)
    const { s, v } = tmp
    s.setFromVector3(v.copy(camera.position).sub(c.target))

    const g = goal.current
    if (g) {
      const k = calm ? 1 : 1 - Math.exp(-3.8 * dt)
      const turn = Math.atan2(Math.sin(g.theta - s.theta), Math.cos(g.theta - s.theta))
      c.target.lerp(g.at, k)
      s.set(THREE.MathUtils.lerp(s.radius, g.radius, k), THREE.MathUtils.lerp(s.phi, g.phi, k), s.theta + turn * k)
      camera.position.setFromSpherical(s).add(c.target)
      if (c.target.distanceTo(g.at) < 0.005 && Math.abs(s.radius - g.radius) < 0.01 && Math.abs(turn) < 0.002) goal.current = null
    }

    // WASD går i den riktning man tittar, mjukt i start och stopp.
    const on = (...codes: string[]) => (codes.some((code) => pressed.current.has(code)) ? 1 : 0)
    v.set(on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft'), on('KeyE') - on('KeyQ'), on('KeyS', 'ArrowDown') - on('KeyW', 'ArrowUp'))
    speed.current.lerp(v, 1 - Math.exp(-10 * dt))
    const { x, y, z } = speed.current
    if (Math.abs(x) + Math.abs(y) + Math.abs(z) > 0.002) {
      const pace = s.radius * 0.75 * dt
      const { theta } = s
      c.target.x = THREE.MathUtils.clamp(c.target.x + (Math.cos(theta) * x + Math.sin(theta) * z) * pace, -20, 20)
      c.target.z = THREE.MathUtils.clamp(c.target.z + (-Math.sin(theta) * x + Math.cos(theta) * z) * pace, -10, 10)
      s.theta += y * 1.7 * dt
      camera.position.setFromSpherical(s).add(c.target)
    }
    onTurn(s.theta)
  })

  return (
    <MapControls
      ref={controls}
      domElement={surface}
      enableDamping
      dampingFactor={0.12}
      minDistance={5}
      maxDistance={overview * 1.25}
      minPolarAngle={0.15}
      maxPolarAngle={1.42}
      zoomSpeed={0.8}
      onStart={grab}
    />
  )
}
