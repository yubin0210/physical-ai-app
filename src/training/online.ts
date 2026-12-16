import type { World } from '../platform/delivery.ts'
import { arena, type Arena, type Trial, type Event, teacher } from './arena.ts'
import { random, evaluate, learnStep, probabilities } from './learn.ts'
import { type Plan, type Update, example, fit, generate } from './study.ts'
import type { Model } from './store.ts'

export type Lesson = { rounds: number; count: number; lr: number; seed: number }
export const initialLesson: Lesson = { rounds: 16, count: 4, lr: 0.04, seed: 73 }
export const arms = ['학습 전', '새 경로 학습', '복습 병행']
export type Split = 'new' | 'old' | 'blind'
export type Result = { world: World; group: Split; trials: Trial[] }
export type Curve = { round: number; old: number[]; new: number[] }
export type Decision = {
  cell: number
  action: number
  tick: number
  before: number
  after: number
  prediction: number
  revised: number
}
export type Log = { round: number; map: number; steps: Decision[][] }
export type OnlineReport = {
  options: Plan['options']
  lesson: Lesson
  models: Model[]
  rows: Result[]
  curve: Curve[]
  logs: Log[]
  updates: number
}
export type Notice = Update & { point?: Curve }
export function split(plan: Plan, lesson: Lesson) {
  const exclude = [...plan.training, ...plan.fresh, ...plan.reference]
  const practice = generate(
    lesson.count,
    lesson.seed ^ 0xba392dd1,
    exclude,
    plan.options.density,
  ).map((w, i) => ({ ...w, name: '적응 ' + String(i + 1).padStart(2, '0') }))
  const blind = generate(
    plan.options.tests,
    plan.options.testSeed ^ 0x58cd09bf,
    [...exclude, ...practice],
    plan.options.density,
  ).map((w, i) => ({ ...w, name: '최종 시험 ' + String(i + 1).padStart(2, '0') }))
  return { practice, blind }
}
export function wins(rows: Result[], group: Split, id: number) {
  return rows.filter((r) => r.group === group && r.trials[id].success).length
}
function test(models: Model[], worlds: World[], envs: Arena[], group: Split): Result[] {
  return worlds.map((world, i) => ({
    world,
    group,
    trials: models.map((m) => evaluate(envs[i], m.policy, m.config)),
  }))
}
function label(p: number[]) {
  return p.indexOf(Math.max(...p))
}

// Follow one demonstrated route in time order. The student predicts before
// receiving the label. The next prediction uses the two updates just made.
function lessonRun(
  a: Arena,
  moves: number[],
  student: Model,
  old: Event[],
  lr: number,
  rand: () => number,
) {
  const { config, policy } = student
  const net = policy.net!
  const trace: Decision[] = []
  let obs = a.first,
    tick = 0
  for (const action of moves) {
    const state = a.survey(obs)
    const p = probabilities(net, config, state)
    const e = a.step(obs, action)
    tick += Math.round(e.seconds * 10)
    if (e.collision || tick > 2400) throw Error('차체에 맞는 시범 경로를 만들 수 없어요.')
    const event = { ...e, state }
    learnStep(net, config, event, lr)
    const replay = config.navigation!.online!.rehearsal
      ? old[Math.floor(rand() * old.length)]
      : event
    learnStep(net, config, replay, lr)
    const q = probabilities(net, config, state)
    trace.push({
      cell: obs.cell,
      action,
      tick,
      before: p[action],
      after: q[action],
      prediction: label(p),
      revised: label(q),
    })
    obs = e.next
  }
  return trace
}
export function online(
  plan: Plan,
  lesson: Lesson,
  notify: (u: Notice) => void = () => {},
  base?: Model,
): OnlineReport {
  const { setup, training, options } = plan
  const { practice, blind } = split(plan, lesson)
  const env = (w: World) => arena({ ...setup, world: w })
  notify({ progress: 0, stage: '기존 시범 준비' })
  const old = training.flatMap((world) => example({ ...setup, world }))
  const original =
    base ??
    fit(setup, training, old, options.seed, 1, (u) =>
      notify({ stage: '출발 모델 훈련', progress: u.progress / 4 }),
    )
  const models = [
    original,
    ...[false, true].map((rehearsal, i) => {
      const m = structuredClone(original)
      m.name = arms[i + 1]
      m.config.navigation = {
        maps: [...training, ...practice],
        memory: false,
        online: { ...lesson, rehearsal, updates: 0 },
      }
      return m
    }),
  ]
  const previous = training.map(env),
    next = practice.map(env)
  const demonstrations = practice.map(teacher)
  const curve: Curve[] = [],
    logs: Log[] = []
  const rand = random(lesson.seed ^ 0xef003d12)
  const assess = () => [
    ...test(models, practice, next, 'new'),
    ...test(models, training, previous, 'old'),
  ]
  let rows = assess()
  function checkpoint(round: number) {
    const point = {
      round,
      old: models.map((_, i) => wins(rows, 'old', i)),
      new: models.map((_, i) => wins(rows, 'new', i)),
    }
    curve.push(point)
    notify({
      progress: 20 + (70 * round) / lesson.rounds,
      stage: '교사 시범 · ' + round + ' / ' + lesson.rounds,
      point,
    })
  }
  checkpoint(0)
  let updates = 0
  for (let round = 1; round <= lesson.rounds; round++) {
    for (const [map, moves] of demonstrations.entries()) {
      const steps = models
        .slice(1)
        .map((student) => lessonRun(next[map], moves, student, old, lesson.lr, rand))
      logs.push({ round, map, steps })
      updates += moves.length * 2
    }
    rows = assess()
    checkpoint(round)
  }
  for (const m of models.slice(1)) m.config.navigation!.online!.updates = updates
  notify({ progress: 93, stage: '최종 시험 · 가중치 고정' })
  // The blind set is only evaluated after training and uses new simulators.
  rows.push(...test(models, blind, blind.map(env), 'blind'))
  return { options, lesson, models, rows, curve, logs, updates }
}
export function onlineCsv(report: OnlineReport) {
  const quote = (s: string) => '"' + s.replace(/^(\s*[=+@-])/, "'$1").replaceAll('"', '""') + '"'
  const { rounds, seed, lr } = report.lesson
  return [
    'training_seed,test_seed,practice_seed,rounds,learning_rate,split,map,model,updates,delivered,collision,seconds,moves,path',
    ...report.rows.flatMap((r) =>
      r.trials.map((t, id) =>
        [
          report.options.seed,
          report.options.testSeed,
          seed,
          rounds,
          lr,
          r.group,
          quote(r.world.name),
          quote(arms[id]),
          id ? report.updates : 0,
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
