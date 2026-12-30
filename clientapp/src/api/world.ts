import type { Shape, V3 } from '../map/brush'
import { apiFetch } from './client'

export type Activity = {
  files: number
  commits: number
  lastActive: number | null
  log: { at: number; subject: string }[]
  waiting: string[]
}
export type Decision = { id: number; question: string; options: string[] | null; source: string }
// En del av ett landmärke: form, färg, läge, storlek och vridning. Alla grundformer är 1 enhet stora.
export type Part = [Shape, string, V3, V3, V3?]
export type WorldData = {
  scannedAt: number | null
  place: { latitude: number; longitude: number } | null
  regions: { id: string; name: string; x: number; z: number; color: string; style: string; group: string | null }[]
  projects: {
    id: string
    name: string
    region: string
    col: number
    row: number
    paths: string[]
    about: string
    why: string | null
    recent: string | null
    recentAt: string | null
    landmark: Part[]
    decisions: Decision[]
    activity: Activity | null
  }[]
}

export const getWorld = () => apiFetch<WorldData>('/api/world')
