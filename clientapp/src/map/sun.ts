// Solens verkliga läge över platsen i databasen, uträknat i webbläsaren. Kartan ses mot söder: söder är uppåt (minus z) och öster åt vänster.
import * as THREE from 'three'
import { place } from './world'

const RAD = Math.PI / 180

export function sunAt(date: Date) {
  const d = date.getTime() / 86_400_000 - 10957.5 // dygn sedan 2000-01-01 12:00 UTC
  const anomaly = (357.529 + 0.98560028 * d) * RAD
  const longitude = (280.459 + 0.98564736 * d + 1.915 * Math.sin(anomaly) + 0.02 * Math.sin(2 * anomaly)) * RAD
  const tilt = 23.439 * RAD
  const declination = Math.asin(Math.sin(tilt) * Math.sin(longitude))
  const ascension = Math.atan2(Math.cos(tilt) * Math.sin(longitude), Math.cos(longitude))
  const hour = (280.46061837 + 360.98564736629 * d + place.longitude) * RAD - ascension
  const lat = place.latitude * RAD
  const up = Math.sin(lat) * Math.sin(declination) + Math.cos(lat) * Math.cos(declination) * Math.cos(hour)
  const east = -Math.cos(declination) * Math.sin(hour)
  const north = Math.cos(lat) * Math.sin(declination) - Math.sin(lat) * Math.cos(declination) * Math.cos(hour)
  return { direction: new THREE.Vector3(-east, up, north), elevation: Math.asin(up) / RAD }
}

// Delas av alla shaders som påverkas av tiden på dygnet.
export const sky = {
  sun: { value: new THREE.Vector3(0, 1, 0) },
  sunlight: { value: new THREE.Color() },
  day: { value: 0 }, // 0 = natt, 1 = dag
  golden: { value: 0 }, // 1 = solen vid horisonten
}

// ?tid=08:30 eller ?tid=2026-06-21T22:00 visar kartan vid en annan tidpunkt.
const asked = new URLSearchParams(location.search).get('tid')
function now() {
  if (!asked) return new Date()
  const today = new Date().toLocaleDateString('sv-SE')
  const date = new Date(asked.includes('T') ? asked : `${today}T${asked.padStart(5, '0')}`)
  return Number.isNaN(date.getTime()) ? new Date() : date
}

export function updateSky() {
  const { direction, elevation } = sunAt(now())
  const step = THREE.MathUtils.smoothstep
  sky.sun.value.copy(direction)
  sky.day.value = step(elevation, -8, 8)
  sky.golden.value = Math.exp(-(((elevation + 0.5) / 5.5) ** 2))
  sky.sunlight.value.set('#ff7a35').lerp(new THREE.Color('#fff1dc'), step(elevation, 1, 16)).multiplyScalar(step(elevation, -3, 3))
}
