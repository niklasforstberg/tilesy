import { useQuery } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { getWorld, type WorldData } from '../api/world'
import Message from '../components/Message'
import type { Trip } from '../map/CameraRig'
import { Scene } from '../map/Scene'
import { ago, days, projects, queue, regions, setWorld, type Project, type Region } from '../map/world'

export default function Map() {
  const { data, error, refetch } = useQuery({ queryKey: ['world'], queryFn: getWorld, refetchInterval: 60_000 })
  if (data?.projects.length) return <Board data={data} />
  if (data) return <Message text="Kartan är tom. Fyll den med npm run tilesy seed." action="Ladda om" onAction={refetch} />
  return <Message text={error ? 'Kartan når inte servern.' : ''} action={error ? 'Försök igen' : undefined} onAction={refetch} />
}

let versions = 0

function Board({ data }: { data: WorldData }) {
  const version = useMemo(() => {
    setWorld(data)
    return ++versions
  }, [data])
  const { scannedAt } = data
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const selected = projects.find((p) => p.id === selectedId) ?? null
  const hovered = projects.find((p) => p.id === hoveredId) ?? null
  const setSelected = useCallback((p: Project | null) => setSelectedId(p?.id ?? null), [])
  const setHovered = useCallback((p: Project | null) => setHoveredId(p?.id ?? null), [])
  const [trip, setTrip] = useState<Trip>({ region: null })
  // Hur många som är genomgångna i den här omgången av Nästa drag.
  const [step, setStep] = useState(0)
  const left = queue.length - step
  const needle = useRef<SVGSVGElement>(null)
  const card = useRef<HTMLDivElement>(null)

  const onTurn = useCallback((radians: number) => {
    if (needle.current) needle.current.style.transform = `rotate(${radians + Math.PI}rad)`
  }, [])

  function go(region: Region | null) {
    setSelected(null)
    setTrip({ region })
  }

  function next() {
    if (left === 0) {
      setStep(0)
      go(null)
      return
    }
    setSelected(queue[step])
    setStep(step + 1)
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return
      if (e.key.toLowerCase() === 'n') next()
      if (e.key === 'Escape') go(null)
      if (regions[Number(e.key) - 1]) go(regions[Number(e.key) - 1])
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  })

  const peek = hovered && hovered !== selected ? hovered : null
  return (
    <>
      <main className="map">
        <Scene version={version} hovered={peek} selected={selected} onHover={setHovered} onSelect={setSelected} trip={trip} onTurn={onTurn} card={card} />
      </main>
      {peek && (
        <div className="card" ref={card} key={peek.id} style={{ borderColor: peek.color }}>
          <h2>{peek.name}</h2>
          <Story project={peek} />
          {peek.decisions.length > 0 && (
            <div className="waiting">
              <h3>Väntar på ditt beslut</h3>
              <p>{peek.decisions[0].question}</p>
              {peek.decisions.length > 1 && <small>och {peek.decisions.length - 1} till</small>}
            </div>
          )}
        </div>
      )}
      {selected && <Panel project={selected} onClose={() => setSelected(null)} />}
      <p className="help">
        <span className="keys">
          <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> gå, <kbd>Q</kbd> <kbd>E</kbd> eller högerdra roterar, <kbd>1</kbd> till <kbd>8</kbd> går till en region
        </span>
        {scannedAt && <>Uppdaterad {new Date(scannedAt).toLocaleString('sv-SE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</>}
      </p>
      <div className="bar">
        <button className="next" onClick={next} title="Tangent: N">
          {left === 0 ? 'Klart, visa hela kartan' : 'Nästa drag'}
          {left > 0 && <span>{left} kvar</span>}
        </button>
        <button className="overview" onClick={() => go(null)} title="Tangent: Esc">
          <svg ref={needle} viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
            <path d="M10 1l4 9H6z" fill="#ff5fa8" />
            <path d="M10 19l-4-9h8z" fill="#fff" />
          </svg>
          Hela kartan
        </button>
      </div>
    </>
  )
}

// De två frågor som alltid ska gå att besvara snabbt: vad är det här, och vad gjorde vi senast?
function Story({ project }: { project: Project }) {
  const { data } = project
  const newer = data?.lastActive && project.recentAt && days(new Date(project.recentAt).getTime()) > days(data.lastActive)
  return (
    <div className="story">
      <p>
        {project.about} {project.why}
      </p>
      <h3>Senast{project.recentAt && <time>{ago(new Date(project.recentAt).getTime())}</time>}</h3>
      <p>{project.recent ?? (data?.lastActive ? `Ändrades ${ago(data.lastActive)}, men det finns ingen sammanfattning.` : data ? 'Mappen är tom.' : 'Ingen datakälla är kopplad ännu.')}</p>
      {newer && <p className="newer">Det finns nyare ändringar, från {ago(data.lastActive!).replace('för ', '')}.</p>}
    </div>
  )
}

function Panel({ project, onClose }: { project: Project; onClose: () => void }) {
  const { data, decisions, unsaved } = project
  return (
    <aside className="panel" aria-label={project.name} style={{ borderColor: project.color }}>
      <button className="close" onClick={onClose} aria-label="Stäng">
        ×
      </button>
      <h1>{project.name}</h1>
      <p className="place">{project.place}</p>
      {decisions.length > 0 && (
        <section className="waiting">
          <h2>{decisions.length === 1 ? 'Väntar på ditt beslut' : `Väntar på ${decisions.length} beslut`}</h2>
          {decisions.map((d) => (
            <div key={d.id} className="decision">
              <p>{d.question}</p>
              {d.options && (
                <ul>
                  {d.options.map((o) => (
                    <li key={o}>{o}</li>
                  ))}
                </ul>
              )}
              <small>Från {d.source}</small>
            </div>
          ))}
        </section>
      )}
      <Story project={project} />

      {unsaved.length > 0 && (
        <section>
          <h3>Inte sparat i git</h3>
          <ul>
            {unsaved.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </section>
      )}

      {data && data.log.length > 0 && (
        <section>
          <h3>Senaste commits</h3>
          <ul className="log">
            {data.log.map((c) => (
              <li key={c.at + c.subject}>
                {c.subject}
                <time>{ago(c.at)}</time>
              </li>
            ))}
          </ul>
        </section>
      )}

      {data && (
        <p className="source">
          {data.files} {data.files === 1 ? 'fil' : 'filer'}
          {data.commits > 0 && `, ${data.commits} ${data.commits === 1 ? 'commit' : 'commits'}`} i {project.paths.join(', ')}
        </p>
      )}
    </aside>
  )
}
