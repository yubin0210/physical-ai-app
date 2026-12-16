import library from './algorithm.py?raw'
import { session } from '../program/session'
import { arena, maxMoves, sameWorld, type Setup } from '../training/arena'
import type { Model } from '../training/store'
import {
  samples,
  baseline,
  trainingMaps,
  testMaps,
  readPolicy,
  type Settings,
  type Entry,
  type Row,
  type Snapshot,
  type Report,
} from './data'

export type Update = { label: string; output: string; metrics: (number | null)[]; progress: number }
export function execute(
  setup: Setup,
  settings: Settings,
  source: string,
  reference: Model | Entry | undefined,
  saved: Snapshot | undefined,
  report: (value: Update) => void,
) {
  let py = session(library),
    comparing = false
  let stopped = false,
    output = '',
    metrics: (number | null)[] = []
  const signal = (label: string, progress: number) =>
    report({ label, progress, output, metrics: metrics.slice() })
  async function request<T>(req: unknown): Promise<T> {
    const response = await py.request(req)
    const parsed = JSON.parse(response.log)
    if (typeof parsed.output !== 'string') throw Error('Python 응답을 확인하세요.')
    if (!comparing) output = (output + parsed.output).slice(-4096)
    return parsed.value as T
  }
  async function delay() {
    await new Promise((r) => setTimeout(r, 0))
    if (stopped) throw Error('중지')
  }
  async function run(): Promise<Report> {
    await py.ready
    signal('코드 확인 중', 5)
    const hasTrain = await request<boolean>({
      op: 'init',
      source,
      seed: saved?.seed ?? settings.seed,
      model: saved?.model,
    })
    const maps = saved?.maps ?? (hasTrain ? trainingMaps(setup.world, settings) : [])
    if (!saved && hasTrain) {
      const data = []
      for (const [i, world] of maps.entries()) {
        await delay()
        signal('시범 수집 · ' + (i + 1) + ' / ' + maps.length, 7 + (13 * i) / maps.length)
        data.push(...samples({ world, robot: setup.robot }))
      }
      await request({ op: 'data', samples: data })
      for (let epoch = 1; epoch <= settings.epochs; epoch++) {
        metrics.push(await request<number | null>({ op: 'train', epoch }))
        signal('학습 · ' + epoch + ' / ' + settings.epochs, 20 + (35 * epoch) / settings.epochs)
      }
    }
    const model = await request<Snapshot['model']>({ op: 'freeze' })
    const snapshot =
      saved ??
      readPolicy(
        JSON.stringify({
          format: 'robolab.python.v1',
          maps,
          robot: setup.robot,
          seed: settings.seed,
          source,
          model,
          epochs: metrics.length,
          metrics,
        }),
      )
    metrics = snapshot.metrics
    const tests = testMaps(setup.world, maps, settings, reference)
    const worlds = [...maps, ...tests]
    if (!maps.some((w) => sameWorld(w, setup.world))) worlds.unshift(setup.world)
    const other = reference && 'snapshot' in reference ? reference.snapshot : undefined
    const builtIn = reference && 'policy' in reference ? reference : undefined
    const worldsToRun = worlds.map((world) => arena({ world, robot: setup.robot }))
    async function rollouts() {
      const runners = worlds.map((world, id) => {
        const a = worldsToRun[id]
        return { id, world, a, obs: a.first, moves: [] as number[], ticks: 0, done: false }
      })
      // A single call advances the independent, still active rollouts one action.
      for (let step = 0; step < maxMoves; step++) {
        const active = runners.filter((r) => !r.done)
        if (!active.length) break
        if (step % 4 === 0)
          signal(
            (comparing ? '비교 모델' : '자율 평가') + ' · ' + active.length + '개 지도 주행 중',
            (comparing ? 77 : 56) + ((other ? 19 : 39) * step) / maxMoves,
          )
        const states = active.map((r) => [r.id, r.a.survey(r.obs)])
        const directions = await request<number[]>({ op: 'act', states })
        if (
          !Array.isArray(directions) ||
          directions.length !== active.length ||
          !directions.every((d) => Number.isInteger(d) && d >= 0 && d <= 3)
        )
          throw Error('올바른 방향을 반환하세요.')
        active.forEach((r, i) => {
          const e = r.a.step(r.obs, directions[i])
          r.ticks += Math.round(e.seconds * 10)
          if (r.ticks <= 2400) r.moves.push(e.action)
          r.obs = e.next
          r.done = e.success || e.collision || r.ticks >= 2400
        })
      }
      return runners.map((r) => r.a.follow(r.moves).trial)
    }
    const own = await rollouts()
    let compared: typeof own | undefined
    if (other) {
      comparing = true
      signal('비교 모델 준비', 76)
      py.dispose()
      py = session(library)
      try {
        await py.ready
        await request({ op: 'init', source: other.source, seed: other.seed, model: other.model })
        await request({ op: 'freeze' })
        compared = await rollouts()
      } catch (e) {
        throw Error('비교 모델 오류 · ' + (e as Error).message)
      }
    }
    const rows: Row[] = []
    for (const [i, world] of worlds.entries()) {
      await delay()
      rows.push({
        world,
        group: tests.includes(world) ? 'test' : maps.includes(world) ? 'train' : 'current',
        trials: [own[i], compared?.[i] ?? baseline(worldsToRun[i], builtIn)],
      })
    }
    signal('평가 완료', 100)
    return {
      snapshot,
      rows,
      settings,
      referenceSeed: other?.seed ?? builtIn?.config.seed,
      referenceEpochs: other?.epochs ?? builtIn?.history.at(-1)?.n,
      referenceCardinal: !builtIn || !!builtIn.config.navigation,
      robot: setup.robot,
      reference: reference?.name ?? '목표 방향 우선',
    }
  }
  function stop() {
    if (!stopped) {
      stopped = true
      py.dispose()
    }
  }
  return { done: run().finally(stop), stop }
}
