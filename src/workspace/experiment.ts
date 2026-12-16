import {
  createProject,
  plan,
  append,
  type Project,
  type Design,
  type World,
} from '../platform/delivery.ts'
import type { Collection } from '../platform/project.ts'
import type { Build } from '../drive/physics.ts'

export type Part = 'sensor' | 'motor' | 'wheel'
export function compare(world: World, design: Design, key: Part, algo: 'sensor' | 'map') {
  return [0, 1, 2].map((i) => {
    const robot = { ...design, [key]: i }
    const project = createProject(world, robot)
    return plan(project, algo).run
  })
}
export function sameBuild(r: Build, d: Build) {
  return r.sensor === d.sensor && r.motor === d.motor && r.wheel === d.wheel && r.power === d.power
}
export function sameRobot(r: Design, d: Design) {
  return r.suit === d.suit && r.name === d.name && sameBuild(r, d)
}
export function buildFor({ wheel, motor, power, sensor }: Design): Build {
  return { wheel, motor, power, sensor }
}
function sameMap(a: World, b: World) {
  return (
    a.start === b.start &&
    a.parcel === b.parcel &&
    a.dock === b.dock &&
    a.blocks.length === b.blocks.length &&
    a.blocks.every((n) => b.blocks.includes(n))
  )
}
export function withRuns(p: Project) {
  return append(append(p, plan(p, 'map').run), plan(p, 'sensor').run)
}
// A change of hardware must never reinterpret runs recorded with an older design.
export function launchProject(db: Collection, design: Design, research: boolean): Collection {
  const source = db.projects[db.active]
  const projects = [...db.projects]
  let active = db.active
  if (!sameRobot(source.robot, design)) {
    active = projects.findIndex((p) => sameMap(p.world, source.world) && sameRobot(p.robot, design))
    if (active < 0) {
      if (projects.length >= 24)
        throw Error('보관함이 가득 찼습니다. 캠퍼스에서 프로젝트를 정리해 주세요.')
      active = projects.length
      const name =
        Array.from(source.world.name.split(' · ')[0]).slice(0, 22).join('') +
        ' · R-' +
        String(active + 1).padStart(2, '0')
      projects.push(createProject({ ...source.world, name }, design))
    }
  }
  if (research) projects[active] = withRuns(projects[active])
  return { ...db, active, projects }
}
