import { height, width, type World } from '../platform/delivery.ts'
import { validateWorld } from '../platform/project.ts'
import { arena, teacher, sameWorld, type Setup, type Trial, type Event } from './arena.ts'
import {
  defaults,
  makeNet,
  imitate,
  random,
  choose,
  point,
  reward,
  evaluate,
  type Config,
} from './learn.ts'
import { holdout } from './validation.ts'
import { navigator } from './navigation.ts'
import type { Model } from './store.ts'

export type Options = {
  seed: number
  testSeed: number
  count: number
  tests: number
  density: number
}
export const initialOptions: Options = {
  seed: 42,
  testSeed: 2026,
  count: 16,
  tests: 12,
  density: 26,
}
export const variants = ['단일 지도', '다중 지도', '다중 + 기억 탐색', '기억 탐색만']
export type Plan = {
  setup: Setup
  options: Options
  training: World[]
  reference: World[]
  fresh: World[]
}
export type Case = {
  group: 'original' | 'reference' | 'generated'
  world: World
  trials: Trial[]
  optimal: number
}
export type Report = { updates: number; plan: Plan; models: Model[]; rows: Case[] }
export type Update = { stage: string; progress: number }
export const epochs = 128
export function generate(count: number, seed: number, exclude: World[], density?: number) {
  const rand = random(seed),
    out: World[] = []
  for (let attempt = 0; out.length < count && attempt < 2000; attempt++) {
    const n = density ?? 14 + Math.floor(rand() * 21)
    const ids = Array.from({ length: width * height }, (_, i) => i)
    for (let i = 0; i < n + 3; i++) {
      const k = i + Math.floor(rand() * (ids.length - i))
      ;[ids[i], ids[k]] = [ids[k], ids[i]]
    }
    const [start, parcel, dock] = ids
    const world = {
      start,
      parcel,
      dock,
      blocks: ids.slice(3, 3 + n).sort((a, b) => a - b),
      name: (density ? '평가 ' : '훈련 ') + String(out.length + 1).padStart(2, '0'),
    }
    if ([...exclude, ...out].some((w) => sameWorld(world, w))) continue
    try {
      validateWorld(world)
    } catch {
      continue
    }
    if (teacher(world).length < 9) continue
    out.push(world)
  }
  if (out.length !== count) throw Error('지도를 충분히 만들지 못했어요. 시드를 바꿔 보세요.')
  return out
}
export function design(setup: Setup, worlds: World[], options: Options): Plan {
  const base = setup.world
  const reference = holdout(base, worlds, []).filter((w) => !sameWorld(w, base))
  const training = [
    base,
    ...generate(options.count - 1, options.seed ^ 0x94f67bd1, [base, ...reference]),
  ]
  const fresh = generate(
    options.tests,
    options.testSeed ^ 0x171bb234,
    [...training, ...reference],
    options.density,
  )
  return { setup, options, training, reference, fresh }
}
export function example(setup: Setup) {
  const a = arena(setup),
    demo = teacher(setup.world)
  const log = a.follow(demo)
  if (!log.trial.success)
    throw Error(
      setup.world.name + '에서 시범 주행을 완료할 수 없어요. 차체나 기준 지도를 바꿔 보세요.',
    )
  return log.steps.map((e) => ({ ...e, state: a.survey(e.state) }))
}
export function fit(
  setup: Setup,
  maps: World[],
  steps: Event[],
  seed: number,
  id: number,
  notify: (v: Update) => void,
): Model {
  const config: Config = {
    ...defaults,
    method: 'clone',
    epochs,
    seed,
    inputs: { position: false, goal: true, lidar: true, heading: false },
    navigation: { maps, memory: false },
  }
  const net = makeNet(config, steps[0].state)
  const policy = { net, q: {} }
  const history = []
  const a = arena(setup)
  for (let epoch = 1; epoch <= epochs; epoch++) {
    imitate(net, config, steps, epoch - 1)
    if (epoch % 8 === 0) {
      const t = evaluate(a, policy, config)
      const score = a.follow(t.moves).steps.reduce((s, e) => s + reward(e), 0)
      const accuracy =
        (100 * steps.filter((e) => choose(policy, config, e.state) === e.action).length) /
        steps.length
      history.push({ ...point(epoch, [t], [score]), accuracy })
      notify({
        stage: variants[id] + ' 학습 · ' + epoch + ' / ' + epochs,
        progress: 10 + 30 * (id + epoch / epochs),
      })
    }
  }
  return {
    setup,
    policy,
    history,
    config,
    name: variants[id],
    format: 'robolab.policy.v1',
    demo: teacher(setup.world),
  }
}
export function compare(setup: Setup, models: Model[], group: Case['group']): Case {
  const a = arena(setup)
  const trials = models.map((m) => evaluate(a, m.policy, m.config))
  const plan = navigator()
  trials.push(a.rollout((o) => plan(a.survey(o), [0, 0, 0, 0])).trial)
  return { group, world: setup.world, trials, optimal: teacher(setup.world).length }
}
export function experiment(plan: Plan, notify: (v: Update) => void = () => {}): Report {
  const { setup, options, training } = plan
  const data = training.map((world, i) => {
    notify({
      stage: '최단 경로 시범 수집 · ' + (i + 1) + ' / ' + training.length,
      progress: (10 * i) / training.length,
    })
    return example({ ...setup, world })
  })
  // Keep the number of parameter updates and initial weights identical.
  const mixed = data.flat()
  const repeated = Array.from({ length: mixed.length }, (_, i) => data[0][i % data[0].length])
  const single = fit(setup, [setup.world], repeated, options.seed, 0, notify)
  const multi = fit(setup, training, mixed, options.seed, 1, notify)
  const hybrid: Model = {
    ...multi,
    name: variants[2],
    config: { ...multi.config, navigation: { maps: training, memory: true } },
  }
  const models = [single, multi, hybrid]
  return assess(plan, models, notify, 70)
}
export function assess(
  plan: Plan,
  models: Model[],
  notify: (v: Update) => void = () => {},
  start = 0,
): Report {
  const { setup, reference, fresh } = plan
  const list = [setup.world, ...reference, ...fresh]
  const rows = list.map((world, i) => {
    notify({
      stage: '동일 조건 평가 · ' + (i + 1) + ' / ' + list.length,
      progress: start + ((100 - start) * i) / list.length,
    })
    return compare(
      { ...setup, world },
      models,
      i === 0 ? 'original' : i <= reference.length ? 'reference' : 'generated',
    )
  })
  const updates = epochs * plan.training.reduce((n, w) => n + teacher(w).length, 0)
  return { plan, models, rows, updates }
}
export function stats(rows: Case[], id: number) {
  const trials = rows.map((r) => r.trials[id])
  const wins = trials.filter((t) => t.success)
  return {
    wins: wins.length,
    collisions: trials.filter((t) => t.collision).length,
    rate: rows.length ? (100 * wins.length) / rows.length : 0,
    seconds: wins.length ? wins.reduce((v, t) => v + t.seconds, 0) / wins.length : null,
  }
}
export function studyCsv(report: Report) {
  const { seed, testSeed, count, density } = report.plan.options
  const quote = (s: string) => '"' + s.replace(/^(\s*[=+@-])/, "'$1").replaceAll('"', '""') + '"'
  return [
    'seed,test_seed,training_count,generated_blocks,group,map,variant,delivery,collision,pickup,seconds,moves,shortest_moves,path',
    ...report.rows.flatMap((r) =>
      r.trials.map((t, id) =>
        [
          seed,
          testSeed,
          id === 0 ? 1 : id === 3 ? 0 : count,
          r.group === 'generated' ? density : '',
          r.group,
          quote(r.world.name),
          quote(variants[id]),
          +t.success,
          +t.collision,
          +t.pickup,
          t.seconds,
          t.moves.length,
          r.optimal,
          t.moves.map((d) => 'NESW'[d]).join(''),
        ].join(','),
      ),
    ),
  ].join('\r\n')
}
