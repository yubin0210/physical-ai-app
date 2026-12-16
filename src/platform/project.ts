import {
  createProject,
  simulate,
  route,
  width,
  height,
  type Project,
  type World,
  type Design,
  type Run,
} from './delivery.ts'
export function validateWorld(w: World) {
  const cells = [w.start, w.parcel, w.dock, ...w.blocks]
  if (
    !Array.isArray(w.blocks) ||
    !cells.every((n) => Number.isInteger(n) && n >= 0 && n < width * height) ||
    new Set(cells).size !== cells.length
  )
    throw Error('서로 다른 칸에 로봇과 상자, 깃발, 장애물을 놓아 주세요.')
  const walls = new Set(w.blocks)
  route(w.start, w.parcel, walls)
  route(w.parcel, w.dock, walls)
}
function requireValid(condition: boolean): asserts condition {
  if (!condition) throw Error('프로젝트 형식 또는 주행 기록이 일치하지 않아요.')
}
function fields(value: object, names: string) {
  requireValid(
    !!value &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      Object.keys(value).length === names.split(' ').length &&
      names.split(' ').every((k) => Object.hasOwn(value, k)),
  )
}
function validName(s: string) {
  return (
    typeof s === 'string' && s.trim().length > 0 && Array.from(s).length <= 32 && !/\p{Cc}/u.test(s)
  )
}
export function parseProject(text: string): Project {
  requireValid(text.length <= 65536)
  let p: Project
  try {
    p = JSON.parse(text)
  } catch {
    throw Error('프로젝트 JSON 파일을 읽을 수 없어요.')
  }
  fields(p, 'format robot world runs')
  requireValid(p.format === 'robolab.delivery.v1' && Array.isArray(p.runs) && p.runs.length <= 12)
  const { world: w, robot: r } = p
  fields(w, 'name start parcel dock blocks')
  fields(r, 'name suit wheel motor sensor power')
  requireValid(validName(w.name) && validName(r.name) && Array.isArray(w.blocks))
  validateWorld(w)
  requireValid(
    [r.suit, r.wheel, r.motor, r.sensor, r.power].every(Number.isInteger) &&
      r.suit >= 0 &&
      r.suit <= 5 &&
      [r.wheel, r.motor, r.sensor].every((i) => i >= 0 && i < 3) &&
      r.power >= 60 &&
      r.power <= 100,
  )
  for (const run of p.runs) {
    fields(run, 'mode actions cost turns collisions delivered')
    requireValid(
      ['manual', 'python', 'map', 'sensor'].includes(run.mode) && typeof run.actions === 'string',
    )
    const expected = simulate(p, run.actions, run.mode).run
    requireValid((Object.keys(expected) as (keyof Run)[]).every((k) => run[k] === expected[k]))
  }
  return p
}
export type Collection = {
  projects: Project[]
  active: number
  learned: number[]
  unsaved?: boolean
}
export function loadCollection(design: Design, worlds: World[]): Collection {
  const start = { projects: worlds.map((w) => createProject(w, design)), active: 0, learned: [] }
  try {
    const raw = localStorage.getItem('robolab.projects.v1')
    if (!raw) return start
    const { projects, active, learned } = JSON.parse(raw)
    requireValid(
      Array.isArray(projects) &&
        projects.length >= 3 &&
        projects.length <= 24 &&
        Number.isInteger(active) &&
        projects[active] != null &&
        Array.isArray(learned),
    )
    return {
      projects: projects.map((p: unknown) => parseProject(JSON.stringify(p))),
      active,
      learned: learned.filter(Number.isInteger),
    }
  } catch {
    return { ...start, unsaved: true }
  }
}
export function download(project: Project) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(
    new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' }),
  )
  link.download = 'delivery.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 2000)
}

// Each map has three consecutive lesson IDs. Keep them aligned after deleting a copy.
export function removeProject(db: Collection, i: number): Collection {
  if (!Number.isInteger(i) || i < 3 || i >= db.projects.length) return db
  return {
    ...db,
    projects: db.projects.filter((_, j) => j !== i),
    active: db.active === i ? 0 : db.active > i ? db.active - 1 : db.active,
    learned: db.learned.filter((n) => Math.floor(n / 3) !== i).map((n) => (n > i * 3 ? n - 3 : n)),
  }
}
