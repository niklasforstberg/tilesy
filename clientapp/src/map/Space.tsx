import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { random } from './brush'
import { sky, updateSky } from './sun'

export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches

// Klockan för datapaketen mellan regionerna, det enda som rör sig av sig självt.
export const time = { value: 0 }
export function Clock() {
  useFrame((_, dt) => {
    if (!calm) time.value += Math.min(dt, 0.1)
  })
  return null
}

const HASH = 'float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }'
// Himlens färg i en riktning. Används även som dis på staden, så att allt följer dygnet.
const VOID = `uniform vec3 sun, sunlight; uniform float day, golden;
  vec3 haze(vec3 d) {
    float toward = dot(normalize(d.xz + 1e-5), normalize(sun.xz + 1e-5)) * 0.5 + 0.5;
    vec3 low = mix(vec3(0.008, 0.014, 0.052), vec3(0.13, 0.27, 0.46), day);
    vec3 high = mix(vec3(0.002, 0.003, 0.014), vec3(0.03, 0.095, 0.25), day);
    vec3 c = mix(low, high, smoothstep(-0.02, 0.45, d.y));
    float band = exp(-abs(d.y) * 7.0);
    c += golden * band * mix(vec3(0.16, 0.05, 0.26), vec3(1.0, 0.34, 0.10), toward * toward) * 0.75;
    return c + (1.0 - day) * exp(-abs(d.y) * 13.0) * vec3(0.05, 0.03, 0.12);
  }`

// Himlen följer klockan och räknas om en gång i minuten.
export function SkyLights() {
  const key = useRef<THREE.DirectionalLight>(null)
  const fill = useRef<THREE.HemisphereLight>(null)
  useEffect(() => {
    const update = () => {
      updateSky()
      const { sun, sunlight, day } = sky
      fill.current!.intensity = 1.2 + day.value * 1.8
      key.current!.color.copy(sunlight.value)
      key.current!.intensity = 4.5
      key.current!.position.copy(sun.value).multiplyScalar(40)
    }
    update()
    const timer = setInterval(update, 60_000)
    return () => clearInterval(timer)
  }, [])
  return (
    <>
      <hemisphereLight ref={fill} args={['#9fb4ff', '#1a1040']} />
      <directionalLight ref={key} />
      {/* Svagt månljus så att byggnaderna får form även på natten. */}
      <directionalLight position={[6, 12, 8]} intensity={1} color="#8fa8ff" />
    </>
  )
}

export function Void() {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: sky,
        vertexShader: 'varying vec3 dir; void main() { dir = (modelMatrix * vec4(position, 1.0)).xyz - cameraPosition; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `varying vec3 dir; ${HASH} ${VOID}
          void main() {
            vec3 d = normalize(dir);
            vec2 g = vec2(atan(d.z, d.x) * 60.0, d.y * 60.0);
            float r = hash(floor(g));
            float star = step(0.975, r) * smoothstep(0.12, 0.0, length(fract(g) - 0.5)) * smoothstep(0.03, 0.2, d.y);
            float near = dot(d, sun);
            vec3 disc = sunlight * (smoothstep(0.9988, 0.9992, near) * 5.0 + pow(max(near, 0.0), 350.0) * 0.8 + pow(max(near, 0.0), 24.0) * 0.16);
            gl_FragColor = vec4(haze(d) + star * (1.0 - day) * vec3(0.7, 0.85, 1.2) + disc * smoothstep(-0.02, 0.01, d.y), 1.0);
          }`,
      }),
    [],
  )
  return (
    <mesh material={material} frustumCulled={false}>
      <sphereGeometry args={[320, 32, 24]} />
    </mesh>
  )
}

// En oändlig stad av data långt under nätet.
const GROUND = -24
const BLOCK = 3
export function City() {
  const [towers, towerMaterial, streetMaterial] = useMemo(() => {
    const rnd = random('stad')
    const n = 76
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), undefined, n * n)
    const o = new THREE.Object3D()
    let i = 0
    for (let x = 0; x < n; x++)
      for (let z = 0; z < n; z++) {
        const [px, pz] = [(x - n / 2 + 0.5) * BLOCK, (z - n / 2 + 0.5) * BLOCK]
        // Lågt mitt under öarna, högre utåt, så att staden ramar in dem.
        const far = THREE.MathUtils.smoothstep(Math.hypot(px, pz * 1.3), 24, 80)
        const h = 0.6 + Math.pow(rnd(), 3) * (6 + far * 24)
        o.position.set(px, GROUND + h / 2, pz)
        o.scale.set(1.3 + rnd() * 0.9, h, 1.3 + rnd() * 0.9)
        o.updateMatrix()
        mesh.setMatrixAt(i++, o.matrix)
      }
    const shared = `${HASH} ${VOID}
      vec3 fade(vec3 c, vec3 at) { vec3 d = at - cameraPosition; float l = length(d); return mix(c, haze(d / l), 1.0 - exp(-(l * l) / 9025.0)); }
      const vec3 HUE = vec3(0.10, 0.36, 0.85);
      // Dagsljus på staden, med en ljusfläck på den sida där solen står.
      vec3 daylight(vec3 n, vec3 at) {
        vec2 spot = (at.xz - normalize(sun.xz + 1e-5) * vec2(40.0, 14.0)) * vec2(1.0, 0.8);
        float pool = exp(-dot(spot, spot) / 800.0);
        return vec3(0.03, 0.075, 0.15) * day * (0.78 + 0.22 * n.y) + sunlight * (0.022 * max(dot(n, sun), 0.0) + (0.07 + 0.3 * golden) * pool * max(n.y, 0.6));
      }`
    return [
      mesh,
      new THREE.ShaderMaterial({
        uniforms: sky,
        vertexShader: `varying vec3 at, n; varying float seed, top;
          void main() {
            vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
            at = w.xyz; n = normal; top = position.y + 0.5;
            seed = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9, 78.2))) * 4375.5);
            gl_Position = projectionMatrix * viewMatrix * w;
          }`,
        fragmentShader: `varying vec3 at, n; varying float seed, top; ${shared}
          void main() {
            vec3 c = vec3(0.006, 0.010, 0.032);
            if (abs(n.y) < 0.5) {
              vec2 p = vec2(abs(n.x) > 0.5 ? at.z : at.x, at.y) * vec2(3.2, 2.6);
              vec2 f = fract(p);
              // Fönstren jämnas ut på håll så att de inte flimrar.
              float blur = clamp(max(fwidth(p.x), fwidth(p.y)) * 1.4, 0.0, 1.0);
              float lamp = step(0.86, hash(floor(p) + seed * 91.0));
              float box = step(0.22, f.x) * step(f.x, 0.8) * step(0.3, f.y) * step(f.y, 0.7);
              c += HUE * mix(lamp * box, 0.03, blur) * (0.28 - 0.18 * day) * (0.25 + top * 0.9);
            } else c += HUE * 0.012;
            c += daylight(n, at);
            gl_FragColor = vec4(fade(c, at), 1.0);
          }`,
      }),
      new THREE.ShaderMaterial({
        uniforms: sky,
        vertexShader: 'varying vec3 at; void main() { vec4 w = modelMatrix * vec4(position, 1.0); at = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: `varying vec3 at; ${shared}
          float lane(float across) {
            float d = abs(across - floor(across / 3.0 + 0.5) * 3.0);
            return 0.05 * smoothstep(max(0.05, fwidth(across) * 1.2) + 0.07, 0.03, d);
          }
          void main() {
            vec3 c = vec3(0.004, 0.008, 0.028) + HUE * (lane(at.x) + lane(at.z)) + daylight(vec3(0, 1, 0), at);
            gl_FragColor = vec4(fade(c, at), 1.0);
          }`,
      }),
    ]
  }, [])
  return (
    <>
      <primitive object={towers} material={towerMaterial} frustumCulled={false} />
      <mesh material={streetMaterial} position-y={GROUND} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[620, 620]} />
      </mesh>
    </>
  )
}

export function Circuits({ tops, links }: { tops: THREE.BufferGeometry; links: THREE.BufferGeometry }) {
  const [topMaterial, linkMaterial] = useMemo(
    () => [
      new THREE.ShaderMaterial({
        vertexShader: 'attribute vec3 color, spot; varying vec3 c, s; varying vec2 w; void main() { c = color; s = spot; w = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `varying vec3 c, s; varying vec2 w; ${HASH}
          void main() {
            vec2 g = w * 6.0; vec2 id = floor(g); vec2 f = fract(g) - 0.5;
            float r = hash(id + 17.0);
            float d = r < 0.36 ? abs(f.y) : r < 0.72 ? abs(f.x) : r < 0.9 ? abs(abs(f.x + f.y) - 0.0) * 0.7 : abs(length(f) - 0.22);
            float soft = fwidth(g.x);
            float trace = smoothstep(0.07 + soft, 0.03, d);
            float dist = length(s.xy);
            vec3 col = vec3(0.008, 0.011, 0.034) + c * (0.03 + 0.05 * (1.0 - dist));
            col += c * trace * (0.05 + s.z * (0.42 - 0.24 * dist));
            gl_FragColor = vec4(col, 1.0);
          }`,
      }),
      new THREE.ShaderMaterial({
        uniforms: { time },
        side: THREE.DoubleSide,
        // Ritas efter plattorna men före skyltarna, så att ledningarna inte går över namnen.
        transparent: true,
        depthWrite: false,
        vertexShader: 'attribute vec3 color; attribute vec2 along; varying vec3 c; varying vec2 a; void main() { c = color; a = along; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `varying vec3 c; varying vec2 a; uniform float time;
          void main() {
            float way = sin(a.y * 40.0) > 0.0 ? 1.0 : -1.0;
            float packet = pow(fract(a.x * 0.16 * way - time * 0.12), 10.0);
            gl_FragColor = vec4(c * (0.28 + packet * 1.6), 1.0);
          }`,
      }),
    ],
    [],
  )
  return (
    <>
      <mesh geometry={tops} material={topMaterial} />
      <mesh geometry={links} material={linkMaterial} />
    </>
  )
}

// Hologrammet: projektets egna färger, med skannlinjer och lysande kant. Svagare när strömmen är låg.
export function hologram(rim: THREE.Color, power: number) {
  return new THREE.ShaderMaterial({
    uniforms: { rim: { value: rim }, power: { value: power } },
    vertexShader: `attribute vec3 color; varying vec3 c, n, at;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        c = color; at = w.xyz; n = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `varying vec3 c, n, at; uniform float power; uniform vec3 rim;
      void main() {
        vec3 eye = normalize(cameraPosition - at);
        float edge = pow(clamp(1.0 - abs(dot(normalize(n + 1e-5), eye)), 0.0, 1.0), 2.2);
        float light = 0.42 + 0.58 * max(dot(normalize(n + 1e-5), normalize(vec3(0.3, 1.0, 0.55))), 0.0);
        float grey = dot(c, vec3(0.3, 0.5, 0.2));
        vec3 col = mix(vec3(grey) * vec3(0.45, 0.6, 1.0), c, 0.25 + power * 0.75) * light * (0.35 + power * 0.75);
        col *= 0.86 + 0.14 * sin(at.y * 95.0);
        gl_FragColor = vec4(col + rim * edge * (0.35 + power * 0.9), 1.0);
      }`,
  })
}
