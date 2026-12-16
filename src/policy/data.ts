import {
  arena,
  teacher,
  sameWorld,
  type Robot,
  type Observation,
  type Arena,
  type Setup,
  type Trial,
} from '../training/arena.ts'
import { reward, evaluate } from '../training/learn.ts'
import type { Model } from '../training/store.ts'
import { generate } from '../training/study.ts'
import type { World } from '../platform/delivery.ts'
import { valid } from '../builder/frame.ts'
import { parseProject } from '../platform/project.ts'
export type Settings = {
  epochs: number
  count: number
  seed: number
  tests: number
  testSeed: number
}
export const defaults: Settings = { epochs: 16, count: 8, seed: 42, tests: 8, testSeed: 2026 }
export type Snapshot = {
  format: 'robolab.python.v1'
  source: string
  model: Record<string, unknown>
  maps: World[]
  robot: Robot
  seed: number
  epochs: number
  metrics: (number | null)[]
}
export type Row = { world: World; group: 'train' | 'test' | 'current'; trials: Trial[] }
export type Entry = { name: string; snapshot: Snapshot }
export type Report = {
  referenceSeed?: number
  referenceEpochs?: number
  referenceCardinal: boolean
  snapshot: Snapshot
  rows: Row[]
  reference: string
  settings: Settings
  robot: Robot
}
export function trainingMaps(world: World, settings: Settings) {
  return [world, ...generate(settings.count - 1, settings.seed ^ 0x94f67bd1, [world])]
}
export function testMaps(
  base: World,
  maps: World[],
  settings: Settings,
  reference?: Model | Entry,
) {
  const prior = reference
    ? 'snapshot' in reference
      ? reference.snapshot.maps
      : (reference.config.navigation?.maps ?? [reference.setup.world])
    : []
  const exclude = [base, ...maps, ...prior]
  return generate(settings.tests, settings.testSeed ^ 0x171bb234, exclude, 26)
}
export function samples(setup: Setup) {
  const a = arena(setup)
  const demo = a.follow(teacher(setup.world))
  if (!demo.trial.success)
    throw Error(setup.world.name + '에서 시범을 완료하지 못했어요. 차체 또는 지도를 확인하세요.')
  return demo.steps.flatMap((s) =>
    [0, 1, 2, 3].map((action) => {
      const e = a.step(s.state, action)
      return [
        a.survey(e.state),
        a.survey(e.next),
        {
          action,
          expert: action === s.action,
          reward: reward(e),
          done: e.success || e.collision,
          collision: e.collision,
          success: e.success,
          pickup: e.pickup,
          seconds: e.seconds,
        },
      ]
    }),
  )
}
export function greedy(o: Observation) {
  const goal = [-o.dz, o.dx, o.dz, -o.dx]
  const scores = goal.map((g, d) => (o.ranges![d] < 2 ? -100 : g))
  return scores.indexOf(Math.max(...scores))
}
export function baseline(a: Arena, m?: Model) {
  return m ? evaluate(a, m.policy, m.config) : a.rollout((o) => greedy(a.survey(o))).trial
}
export function readPolicy(text: string): Snapshot {
  const fail = () => {
    throw Error('RoboLab Python 모델 JSON 형식을 확인하세요.')
  }
  if (text.length > 500000) fail()
  const s = JSON.parse(text) as Snapshot
  if (
    s?.format !== 'robolab.python.v1' ||
    typeof s.source !== 'string' ||
    !s.source.trim() ||
    s.source.length > 24000 ||
    !s.model ||
    Array.isArray(s.model) ||
    typeof s.model !== 'object' ||
    !Array.isArray(s.maps) ||
    s.maps.length > 16 ||
    !Number.isInteger(s.seed) ||
    s.seed < 0 ||
    s.seed > 999999 ||
    ![0, 1, 4, 16, 32, 64].includes(s.epochs) ||
    !Array.isArray(s.metrics) ||
    s.metrics.length !== s.epochs ||
    s.metrics.some((n) => n !== null && !Number.isFinite(n)) ||
    (s.epochs === 0) !== (s.maps.length === 0)
  )
    fail()
  const stack: unknown[] = [s.model]
  while (stack.length) {
    const item = stack.pop()
    if (typeof item === 'number' && !Number.isFinite(item)) fail()
    if (item && typeof item === 'object') for (const field of Object.values(item)) stack.push(field)
  }
  const { frame, ...robot } = s.robot
  if (frame !== undefined && !valid(frame)) fail()
  const check = (world: World) =>
    parseProject(JSON.stringify({ format: 'robolab.delivery.v1', world, robot, runs: [] }))
  check({ name: '형식 검사', start: 0, parcel: 1, dock: 2, blocks: [] })
  s.maps.forEach((world, i) => {
    check(world)
    if (s.maps.findIndex((w) => sameWorld(w, world)) !== i) fail()
  })
  return s
}
export function csv(r: Report) {
  const quote = (s: string) => '"' + s.replace(/^(\s*[=+@-])/, "'$1").replaceAll('"', '""') + '"'
  return [
    'seed,test_seed,epochs,split,world,algorithm,delivery,collision,seconds,moves,path',
    ...r.rows.flatMap((row) =>
      row.trials.map((t, i) =>
        [
          i ? (r.referenceSeed ?? '') : r.snapshot.seed,
          r.settings.testSeed,
          i ? (r.referenceEpochs ?? 0) : r.snapshot.epochs,
          row.group,
          quote(row.world.name),
          quote(i ? r.reference : 'Python'),
          +t.success,
          +t.collision,
          t.seconds,
          t.moves.length,
          t.moves.map((d) => 'NESW'[d]).join(''),
        ].join(','),
      ),
    ),
  ].join('\r\n')
}
