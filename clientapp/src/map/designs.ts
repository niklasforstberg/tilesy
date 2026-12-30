// Arkitekturen: en stil per region och en egen variant per projekt, så att grannar aldrig ser likadana ut.
import { random, type Shape, type V3 } from './brush'
import { projects, type Project } from './world'

export type Piece = { light: number; shape: Shape; p: V3; s: V3; r: V3 }

class Plan {
  pieces: Piece[] = []
  top = 0

  // Block med basen i y. Höjden på det som står i mitten avgör var landmärket hamnar.
  block(shape: Shape, x: number, y: number, z: number, w: number, h: number, d = w, turn = 0) {
    this.pieces.push({ light: 0, shape, p: [x, shape === 'roof' || shape === 'dome' ? y : y + h / 2, z], s: [w, h, d], r: [0, turn, 0] })
    if (Math.hypot(x, z) < 0.12) this.top = Math.max(this.top, y + (shape === 'dome' ? h / 2 : h))
    return this
  }

  light(shape: Shape, x: number, y: number, z: number, w: number, h: number, d = w, strength = 1, turn = 0) {
    this.pieces.push({ light: strength, shape, p: [x, y, z], s: [w, h, d], r: [0, turn, 0] })
    return this
  }

  // Block med lysande våningsband.
  storeys(shape: Shape, x: number, y: number, z: number, w: number, h: number, d = w, turn = 0, gap = 0.16) {
    this.block(shape, x, y, z, w, h, d, turn)
    for (let b = y + gap * 0.6; b < y + h - 0.03; b += gap) this.light(shape, x, b, z, w * 1.012, 0.018, d * 1.012, 0.9, turn)
    return this
  }
}

type Style = (plan: Plan, h: number, variant: number, rnd: () => number) => void

const around = (count: number, r: number, place: (x: number, z: number, angle: number, i: number) => void, start = 0) => {
  for (let i = 0; i < count; i++) {
    const a = start + (i / count) * Math.PI * 2
    place(Math.sin(a) * r, Math.cos(a) * r, a, i)
  }
}

function house(plan: Plan, x: number, z: number, w: number, d: number, h: number, turn = 0) {
  plan.block('box', x, 0, z, w, h, d, turn).block('roof', x, h, z, w * 1.1, d * 0.6, d * 1.12, turn)
  const [c, s] = [Math.cos(turn), Math.sin(turn)]
  for (let y = 0.12; y < h; y += 0.17)
    for (const u of [-0.28, 0, 0.28])
      for (const side of [-1, 1]) {
        const [lx, lz] = [u * w, (side * d) / 2]
        plan.light('box', x + lx * c + lz * s, y, z - lx * s + lz * c, w * 0.15, 0.075, 0.02, 1.3, turn)
      }
}

const styles: Record<string, Style> = {
  // Trähus med sadeltak.
  houses(plan, h, variant) {
    if (variant === 0) {
      house(plan, 0, 0, 0.66, 0.5, h * 0.72)
      house(plan, 0.5, 0.3, 0.32, 0.28, h * 0.3, Math.PI / 2)
      house(plan, -0.52, 0.28, 0.28, 0.26, h * 0.24, Math.PI / 2)
    } else if (variant === 1) {
      house(plan, 0, 0, 0.86, 0.36, h * 0.6)
      house(plan, 0, 0, 0.86, 0.36, h * 0.6, Math.PI / 2)
    } else if (variant === 2) {
      house(plan, 0, 0, 0.44, 0.3, h * 0.85, Math.PI / 2)
      house(plan, -0.38, 0, 0.44, 0.3, h * 0.55, Math.PI / 2)
      house(plan, 0.38, 0, 0.44, 0.3, h * 0.65, Math.PI / 2)
    } else {
      house(plan, 0, 0, 0.6, 0.6, h * 0.62)
      around(4, 0.62, (x, z, a) => house(plan, x, z, 0.24, 0.2, h * 0.22, a), 0.78)
    }
  },

  // Bankpalats och art deco: avsatser, pelare och fenor.
  banks(plan, h, variant) {
    if (variant === 0) {
      ;[0.94, 0.72, 0.5].forEach((w, i) => plan.storeys('cyl', 0, (h * i) / 3, 0, w, h / 3, w, 0, 0.11))
    } else if (variant === 1) {
      ;[0.9, 0.66, 0.44].forEach((w, i) => plan.storeys('box', 0, [0, 0.42, 0.75][i] * h, 0, w, [0.42, 0.33, 0.25][i] * h, w))
      around(4, 0.62, (x, z) => plan.block('box', x, 0, z, 0.13, h * 0.62).light('box', x, h * 0.63, z, 0.09, 0.02, 0.09, 2), Math.PI / 4)
    } else if (variant === 2) {
      plan.storeys('box', 0, 0, 0, 0.42, h, 0.42)
      around(4, 0.33, (x, z, a) => plan.block('box', x, 0, z, 0.07, h * 0.78, 0.26, a).light('box', x * 1.42, h * 0.39, z * 1.42, 0.02, h * 0.7, 0.02, 1.2, a))
      plan.block('box', 0, 0, 0, 1.0, 0.09)
    } else {
      plan.block('box', 0, 0, 0, 1.16, 0.07, 0.96).block('box', 0, 0.07, 0, 1.04, 0.06, 0.84)
      plan.storeys('box', 0, 0.13, 0, 0.6, h - 0.27, 0.42)
      for (const z of [-0.33, 0.33]) for (const x of [-0.42, -0.21, 0, 0.21, 0.42]) plan.block('cyl', x, 0.13, z, 0.08, h - 0.29).light('cyl', x, 0.15, z, 0.11, 0.02, 0.11, 1.4)
      plan.block('box', 0, h - 0.14, 0, 1.06, 0.08, 0.84).block('box', 0, h - 0.06, 0, 0.7, 0.06, 0.5)
    }
  },

  // Kristaller som växer ur plattan.
  crystals(plan, h, variant, rnd) {
    const shard = (x: number, z: number, w: number, tall: number, turn: number) => plan.block('tri', x, 0, z, w, tall, w, turn).light('tri', x, tall + 0.005, z, w * 0.6, 0.012, w * 0.6, 1.5, turn)
    if (variant === 0) {
      const n = Math.max(3, Math.round(h / 0.22))
      for (let i = 0; i < n; i++) plan.storeys('tri', 0, (h * i) / n, 0, 0.95 - i * 0.06, h / n - 0.02, 0.95 - i * 0.06, i * 0.3, 0.3)
      around(3, 0.66, (x, z) => shard(x, z, 0.2, h * (0.2 + rnd() * 0.2), rnd() * 2), 0.5)
    } else if (variant === 1) {
      plan.storeys('tri', 0, 0, 0, 0.56, h, 0.56, 0.3, 0.2)
      around(7, 0.52, (x, z, _, i) => shard(x, z, 0.32 - (i % 3) * 0.05, h * [0.72, 0.36, 0.55][i % 3], i * 0.9))
    } else {
      // Arkivhyllor: tunna skivor i förskjutna lager.
      const n = Math.round(h / 0.105)
      for (let i = 0; i < n; i++) plan.block('tri', 0, i * 0.105, 0, 1.05, 0.055, 1.05, i % 2 ? 0 : Math.PI / 3).light('tri', 0, i * 0.105 + 0.078, 0, 0.62, 0.03, 0.62, 0.55, i % 2 ? 0 : Math.PI / 3)
    }
  },

  // Serverhall: skåp med täta rader av lampor.
  servers(plan, h, variant) {
    const rack = (x: number, z: number, w: number, tall: number, d: number, turn = 0) => plan.storeys('box', x, 0, z, w, tall, d, turn, 0.065)
    if (variant === 0) {
      rack(-0.3, 0, 0.24, h * 1.25, 0.8)
      rack(0, 0, 0.24, h * 1.25, 0.8)
      rack(0.3, 0, 0.24, h * 1.25, 0.8)
    } else if (variant === 1) {
      rack(0, 0, 0.4, h * 1.4, 0.4)
      around(4, 0.54, (x, z) => rack(x, z, 0.24, h * 0.75, 0.24), Math.PI / 4)
    } else if (variant === 2) {
      for (const z of [-0.32, 0, 0.32]) rack(0, z, 1.0, h * 0.8, 0.16)
    } else {
      rack(0, 0, 0.7, h * 0.9, 0.34)
      for (const x of [-0.36, 0, 0.36]) plan.block('cyl', x, 0, 0.42, 0.27, h * 0.7).light('cyl', x, h * 0.7 + 0.006, 0.42, 0.19, 0.012, 0.19, 1.5)
      for (const x of [-0.36, 0, 0.36]) plan.block('cyl', x, 0, -0.42, 0.27, h * 0.7).light('cyl', x, h * 0.7 + 0.006, -0.42, 0.19, 0.012, 0.19, 1.5)
    }
  },

  // Glasskrapor.
  glass(plan, h, variant) {
    if (variant === 0) {
      plan.storeys('box', -0.27, 0, 0, 0.26, h * 1.5, 0.62).storeys('box', 0.27, 0, 0, 0.26, h * 1.2, 0.62)
      plan.block('box', 0, h * 0.6, 0, 0.3, 0.12, 0.3)
    } else {
      const n = 7
      for (let i = 0; i < n; i++) plan.storeys('box', 0, (h * 1.4 * i) / n, 0, 0.62 - i * 0.03, (h * 1.4) / n - 0.012, 0.62 - i * 0.03, i * 0.16, 0.3)
    }
  },

  // Runda, mjuka former: kupoler, svampar och kapslar.
  domes(plan, h, variant) {
    const pod = (x: number, z: number, w: number, tall: number) => plan.storeys('cyl', x, 0, z, w, tall, w, 0, 0.17).block('dome', x, tall, z, w, w, w)
    if (variant === 0) {
      pod(0, 0, 0.56, h * 0.8)
      around(3, 0.52, (x, z, _, i) => pod(x, z, 0.32, h * [0.45, 0.28, 0.58][i]), 0.6)
    } else if (variant === 1) {
      plan.storeys('cyl', 0, 0, 0, 0.26, h * 0.8, 0.26, 0, 0.2).block('dome', 0, h * 0.72, 0, 0.92, 0.56).light('cyl', 0, h * 0.72, 0, 0.93, 0.02, 0.93, 1.3)
      for (const [x, z, k] of [[0.5, 0.36, 0.42], [-0.52, 0.3, 0.3], [0.1, -0.6, 0.36]]) plan.block('cyl', x, 0, z, 0.1, h * k).block('dome', x, h * k * 0.9, z, 0.36, 0.26).light('cyl', x, h * k * 0.9, z, 0.37, 0.016, 0.37, 1.2)
    } else if (variant === 2) {
      const n = Math.max(3, Math.round(h / 0.25))
      for (let i = 0; i < n; i++) {
        const w = [1.05, 0.72][i % 2] - i * 0.05
        plan.block('cyl', 0, (h * i) / n, 0, w, h / n - 0.05).light('cyl', 0, (h * (i + 1)) / n - 0.025, 0, w * 0.72, 0.05, w * 0.72, 0.8)
      }
    } else if (variant === 3) {
      const n = Math.max(3, Math.round(h / 0.27))
      plan.block('cyl', 0, 0, 0, 0.2, h)
      for (let i = 0; i < n; i++) {
        const a = i * 2.1
        plan.storeys('cyl', Math.sin(a) * 0.26, 0.04 + (h * i) / n, Math.cos(a) * 0.26, 0.56, h / n - 0.06, 0.56, 0, 0.2)
      }
    } else {
      plan.block('cyl', 0, 0, 0, 1.12, 0.08).light('cyl', 0, 0.09, 0, 1.0, 0.02, 1.0, 1.3).block('dome', 0, 0.09, 0, 0.96, h * 1.1)
      around(5, 0.64, (x, z) => plan.block('dome', x, 0, z, 0.2, 0.2), 0.3)
    }
  },

  // Verkstäder: skorstenar, sågtandstak, tankar, kugghjul och ställningar.
  workshops(plan, h, variant) {
    const chimney = (x: number, z: number, tall: number) => plan.block('cyl', x, 0, z, 0.12, tall).light('cyl', x, tall - 0.06, z, 0.128, 0.03, 0.128, 1.6)
    if (variant === 0) {
      plan.storeys('hex', 0, 0, 0, 0.86, h * 0.55).storeys('hex', 0, h * 0.55, 0, 0.6, h * 0.45, 0.6, Math.PI / 6)
      chimney(0.56, -0.24, h * 0.95)
      chimney(0.6, 0.12, h * 0.7)
    } else if (variant === 1) {
      plan.storeys('box', 0, 0, 0, 1.1, h * 0.5, 0.66)
      for (const x of [-0.37, 0, 0.37]) plan.block('roof', x, h * 0.5, 0, 0.66, 0.24, 0.35, Math.PI / 2).light('box', x, h * 0.5 + 0.06, 0.335, 0.16, 0.06, 0.015, 1.5)
      chimney(-0.4, -0.45, h * 1.05)
    } else if (variant === 2) {
      for (const [x, z, w, k] of [[0, 0, 0.5, 1], [-0.45, 0.28, 0.38, 0.6], [0.45, 0.28, 0.38, 0.72], [0.1, -0.52, 0.34, 0.5]]) {
        plan.block('cyl', x, 0.06, z, w, h * k - 0.06).light('cyl', x, h * k * 0.8, z, w * 1.012, 0.02, w * 1.012, 1.3)
        plan.light('box', x / 2, 0.1, z / 2, 0.035, 0.035, Math.hypot(x, z), 0.9, Math.atan2(x, z))
      }
    } else if (variant === 3) {
      const n = Math.max(2, Math.round(h / 0.24))
      for (let i = 0; i < n; i++) {
        const [w, y] = [1.0 - i * 0.2, (h * i) / n]
        plan.block('cyl', 0, y, 0, w, h / n - 0.06).light('cyl', 0, y + h / n - 0.03, 0, w * 0.6, 0.05, w * 0.6, 0.9)
        around(8, w / 2, (x, z, a) => plan.block('box', x, y, z, 0.12, h / n - 0.06, 0.13, a), i * 0.2)
      }
    } else {
      plan.storeys('hex', 0, 0, 0, 0.46, h)
      for (const x of [-0.45, 0.45]) for (const z of [-0.4, 0.4]) plan.block('box', x, 0, z, 0.06, h * 1.1)
      for (const z of [-0.4, 0.4]) plan.block('box', 0, h * 1.04, z, 0.96, 0.06, 0.06).light('box', 0, h * 1.02, z, 0.8, 0.02, 0.02, 1.4)
    }
  },

  // Terrasser, arenor och valv.
  terraces(plan, h, variant) {
    if (variant === 0) {
      plan.block('cyl', 0, 0, 0, 0.2, h * 1.3)
      const n = 5
      for (let i = 0; i < n; i++) {
        const a = i * 1.26
        const y = (h * 1.25 * (i + 0.6)) / n
        plan.block('hex', Math.sin(a) * 0.3, y, Math.cos(a) * 0.3, 0.56 - i * 0.04, 0.05).light('hex', Math.sin(a) * 0.3, y - 0.012, Math.cos(a) * 0.3, 0.5 - i * 0.04, 0.02, 0.5 - i * 0.04, 1.3)
      }
    } else if (variant === 1) {
      around(12, 0.56, (x, z, a) => plan.block('box', x, 0, z, 0.2, h * 0.7, 0.12, a).light('box', x, h * 0.72, z, 0.2, 0.02, 0.05, 1.2, a))
      plan.block('cyl', 0, 0, 0, 0.62, 0.08)
    } else if (variant === 2) {
      ;[1.2, 0.92, 0.64, 0.4].forEach((w, i) => plan.block('hex', 0, (h * 1.1 * i) / 4, 0, w, (h * 1.1) / 4).light('hex', 0, (h * 1.1 * (i + 1)) / 4 - 0.02, 0, w * 1.012, 0.016, w * 1.012, 1.2))
    } else if (variant === 3) {
      for (const x of [-0.4, 0.4]) plan.storeys('box', x, 0, 0, 0.24, h * 0.78, 0.5)
      plan.block('box', 0, h * 0.78, 0, 1.06, h * 0.22, 0.52).light('box', 0, h * 0.77, 0, 0.54, 0.02, 0.46, 1.6)
      around(4, 0.66, (x, z) => plan.block('hex', x, 0, z, 0.12, 0.16), Math.PI / 4)
    } else {
      // Vita hus som klättrar uppför en sluttning.
      for (let i = 0; i < 11; i++) {
        const a = i * 0.98
        const r = 0.66 - i * 0.062
        const base = (h * 0.8 * i) / 10
        const [x, z] = [Math.sin(a) * r, Math.cos(a) * r]
        plan.block('box', x, 0, z, 0.26, base + 0.16, 0.26, a).light('box', x * 1.21 + Math.sin(a) * 0.01, base + 0.08, z * 1.21 + Math.cos(a) * 0.01, 0.07, 0.07, 0.02, 1.5, a)
        if (i % 3 === 0) plan.block('dome', x, base + 0.16, z, 0.2, 0.2, 0.2)
      }
    }
  },
}

const plans = new WeakMap<Project, Plan>()

function planFor(p: Project) {
  let plan = plans.get(p)
  if (!plan) {
    plan = new Plan()
    const variant = projects.filter((q) => q.region === p.region).indexOf(p)
    const style = styles[p.style] ?? styles.houses
    style(plan, 0.22 + (p.data ? p.floors : 1.5) * 0.22, variant, random(p.id))
    plans.set(p, plan)
  }
  return plan
}

export const piecesFor = (p: Project) => planFor(p).pieces
export const towerHeight = (p: Project) => planFor(p).top
