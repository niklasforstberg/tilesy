// Tilesys kommandon på den egna datorn:
//   login [adress]   loggar in och sparar en token
//   seed <fil>       fyller en tom databas med regioner och projekt
//   scan             läser projektmapparna och skickar antal filer, commits och datum
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs'
import { homedir, hostname } from 'node:os'
import { dirname, join, resolve, sep } from 'node:path'
import { createInterface } from 'node:readline/promises'

const dev = process.env.TILESY_PROJECTS ?? resolve(import.meta.dirname, '../../..')
const config = process.env.TILESY_CONFIG ?? join(homedir(), '.config/tilesy/login.json')
const SKIP = new Set(['node_modules', 'bin', 'obj', 'dist', 'build', '__pycache__', 'DerivedData', 'pgdata'])

const git = (cwd, ...args) => {
  try {
    return execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trimEnd()
  } catch {
    return ''
  }
}

function files(path) {
  if (!statSync(path).isDirectory()) return [path]
  return readdirSync(path, { withFileTypes: true }).flatMap((e) => {
    if (e.name.startsWith('.') || SKIP.has(e.name) || e.isSymbolicLink()) return []
    return e.isDirectory() ? files(join(path, e.name)) : [join(path, e.name)]
  })
}

function scan(relative, isPrivate) {
  const path = join(dev, relative)
  if (!existsSync(path)) return null
  // Sökvägarna kommer från servern och får aldrig leda ut ur projektmappen.
  if (!realpathSync(path).startsWith(realpathSync(dev) + sep)) throw new Error(`${relative} ligger utanför projektmappen`)
  const all = files(path)
  // Privata projekt: bara antal filer och datum.
  const newest = (list) => Math.max(0, ...list.filter(existsSync).map((f) => statSync(f).mtimeMs))
  if (isPrivate) return { files: all.length, commits: 0, last: newest(all), log: [], waiting: [] }

  const cwd = statSync(path).isDirectory() ? path : dirname(path)
  const root = git(cwd, 'rev-parse', '--show-toplevel')
  const waiting = []

  if (!root) {
    if (all.length > 3) waiting.push('Saknar git')
    return { files: all.length, commits: 0, last: newest(all), log: [], waiting }
  }

  const changed = git(root, 'status', '--porcelain', '-uall', '--', path).split('\n').filter(Boolean)
  const commits = Number(git(root, 'rev-list', '--count', 'HEAD', '--', path) || 0)
  const log = git(root, 'log', '-3', '--format=%at%x09%s', '--', path).split('\n').filter(Boolean).map((l) => {
    const [at, subject] = l.split('\t')
    return { at: at * 1000, subject }
  })
  const unpushed = Number(git(root, 'rev-list', '--count', '@{u}..HEAD', '--', path) || 0)

  if (!commits) waiting.push('Inget är committat ännu')
  else if (changed.length) waiting.push(`${changed.length} ${changed.length === 1 ? 'fil är ändrad men inte committad' : 'filer är ändrade men inte committade'}`)
  if (unpushed) waiting.push(`${unpushed} ${unpushed === 1 ? 'commit är inte pushad' : 'commits är inte pushade'}`)

  const changedFiles = changed.map((l) => join(root, l.slice(3).replace(/^.* -> /, '').replace(/^"|"$/g, '')))
  return { files: all.length, commits, last: Math.max(log[0]?.at ?? 0, newest(changedFiles)), log, waiting }
}

async function api(method, path, body) {
  if (!existsSync(config)) throw new Error('Inte inloggad. Kör: npm run tilesy login')
  const { url, token } = JSON.parse(readFileSync(config, 'utf8'))
  const response = await fetch(url + path, { method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) })
  if (response.status === 401) throw new Error('Inloggningen gäller inte längre. Kör: npm run tilesy login')
  if (response.status === 409) throw new Error('Databasen innehåller redan en karta')
  if (!response.ok) throw new Error(`Servern svarade ${response.status}`)
  return response.status === 204 ? null : response.json()
}

async function login(url = 'http://localhost:5080') {
  const input = createInterface({ input: process.stdin, output: process.stdout })
  const lines = input[Symbol.asyncIterator]()
  process.stdout.write('E-post: ')
  const email = (await lines.next()).value
  process.stdout.write('Lösenord: ')
  input._writeToOutput = () => {} // lösenordet ska inte synas
  const password = (await lines.next()).value
  input.close()
  console.log()
  const post = async (path, body, token) => {
    const response = await fetch(url + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) }, body: JSON.stringify(body) })
    if (!response.ok) throw new Error((await response.text()) || `Servern svarade ${response.status}`)
    return response.json()
  }
  const { token: session } = await post('/api/auth/login', { email, password })
  const { token } = await post('/api/api-tokens', { name: hostname() }, session)
  mkdirSync(dirname(config), { recursive: true, mode: 0o700 })
  writeFileSync(config, JSON.stringify({ url, token }), { mode: 0o600 })
  console.log('Inloggad på', url)
}

async function sendScan() {
  const world = await api('GET', '/api/world')
  const projects = {}
  for (const p of world.projects) {
    const parts = p.paths.map((path) => [path, scan(path, p.private)]).filter(([, r]) => r)
    if (!parts.length) continue
    const several = parts.length > 1
    projects[p.id] = {
      files: parts.reduce((n, [, r]) => n + r.files, 0),
      commits: parts.reduce((n, [, r]) => n + r.commits, 0),
      lastActive: Math.round(Math.max(...parts.map(([, r]) => r.last))) || null,
      log: parts.flatMap(([, r]) => r.log).sort((a, b) => b.at - a.at).slice(0, 3),
      waiting: parts.flatMap(([path, r]) => r.waiting.map((w) => (several ? `${path}: ${w}` : w))),
    }
  }

  await api('PUT', '/api/activity', projects)

  const known = new Set([...world.ignore, ...world.projects.flatMap((p) => p.paths.map((x) => x.split('/')[0]))])
  const unknown = readdirSync(dev, { withFileTypes: true }).filter((e) => e.isDirectory() && !e.name.startsWith('.') && !known.has(e.name))
  if (unknown.length) console.log('Mappar utan ruta:', unknown.map((e) => e.name).join(', '))
  for (const [id, p] of Object.entries(projects))
    console.log(id.padEnd(16), String(p.files).padStart(5), 'filer', String(p.commits).padStart(4), 'commits', p.lastActive ? new Date(p.lastActive).toISOString().slice(0, 10) : '-', p.waiting.join('; '))
}

const [command, argument] = process.argv.slice(2)
try {
  if (command === 'login') await login(argument)
  else if (command === 'seed' && argument) await api('POST', '/api/world', JSON.parse(readFileSync(argument, 'utf8')))
  else if (command === 'scan') await sendScan()
  else throw new Error('Använd: npm run tilesy login [adress] | seed <fil> | scan')
} catch (e) {
  console.error(e.message)
  process.exit(1)
}
