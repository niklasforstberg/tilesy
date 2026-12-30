import type { WorldData } from '../api/world'

// Avstånd mellan plattornas mittpunkter. Plattorna har radien 1, så det blir luft emellan.
export const STEP_X = 2.22
export const STEP_Z = 1.92

// Varje region är sex plattor runt en kärna i mitten (kolumn 1, rad 1).
const buildRegions = (world: WorldData) => world.regions.map((r) => ({
  ...r,
  tiles: [2, 3, 2].flatMap((count, row) =>
    Array.from({ length: count }, (_, col) => ({
      col,
      row,
      core: row === 1 && col === 1,
      x: r.x + (col - (count - 1) / 2) * STEP_X,
      z: r.z + (row - 1) * STEP_Z,
    })),
  ),
}))

export type Region = ReturnType<typeof buildRegions>[number]

const buildProjects = (world: WorldData, regions: Region[]) => world.projects.map((p) => {
  const region = regions.find((r) => r.id === p.region)!
  const tile = region.tiles.find((t) => t.col === p.col && t.row === p.row)!
  const data = p.activity
  return {
    ...p,
    x: tile.x,
    z: tile.z,
    color: region.color,
    place: region.group ? `${region.group}, ${region.name.toLowerCase()}` : region.name,
    style: region.style,
    data,
    unsaved: data?.waiting ?? [],
    // Projekt växer på höjden: 1 till 6 våningar efter antal filer.
    floors: data ? Math.min(6, Math.max(1, Math.round(Math.log10(data.files + 1) * 2))) : 0,
    // 0 = levande, 1 = helt förfallen. Börjar synas efter två veckor.
    decay: data?.lastActive ? Math.min(1, Math.max(0, (days(data.lastActive) - 14) / 150)) : 0,
  }
})

export type Project = ReturnType<typeof buildProjects>[number]

// Kartan som visas just nu. Byts ut av setWorld när ny data kommer, och scenen byggs då om.
export let regions: Region[] = []
export let projects: Project[] = []
export let queue: Project[] = []
export let place = { latitude: 0, longitude: 0 }

export function setWorld(world: WorldData) {
  regions = buildRegions(world)
  projects = buildProjects(world, regions)
  // Senast aktiva projekt först: där är besluten mest akuta.
  queue = projects.filter((p) => p.decisions.length).sort((a, b) => (b.data?.lastActive ?? 0) - (a.data?.lastActive ?? 0))
  if (world.place) place = world.place
}

export function days(at: number) {
  const midnight = (t: number) => new Date(t).setHours(0, 0, 0, 0)
  return Math.round((midnight(Date.now()) - midnight(at)) / 86_400_000)
}

export function ago(at: number) {
  const d = days(at)
  if (d <= 0) return 'i dag'
  if (d === 1) return 'i går'
  if (d < 14) return `för ${d} dagar sedan`
  if (d < 60) return `för ${Math.round(d / 7)} veckor sedan`
  return `för ${Math.round(d / 30)} månader sedan`
}
