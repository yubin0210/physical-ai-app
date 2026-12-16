import { valid } from '../builder/frame.ts'
import { parseProject } from '../platform/project.ts'
import { arena, sameWorld } from './arena.ts'
import { features, defaults, demonstration } from './learn.ts'
import type { Snapshot } from './run'
export type Model = Snapshot & { name: string; format: 'robolab.policy.v1' }
const storageKey = 'robolab.models.v1'
const number = (v: number) => Number.isFinite(v) && Math.abs(v) <= 1e9
function check(value: unknown): asserts value {
  if (!value) throw Error('올바른 RoboLab 모델 파일을 선택하세요.')
}
export function parseModel(text: string): Model {
  check(text.length < 1000000)
  const m = JSON.parse(text) as Model
  check(
    m.format === 'robolab.policy.v1' &&
      typeof m.name === 'string' &&
      m.name.length <= 40 &&
      m.name.trim(),
  )
  const {
    setup: { world, robot },
    policy,
    config: c,
    history,
    demo,
  } = m
  const { frame, ...parts } = robot
  check(frame === undefined || valid(frame))
  parseProject(JSON.stringify({ format: 'robolab.delivery.v1', world, robot: parts, runs: [] }))
  check(
    ['clone', 'q'].includes(c.method) &&
      [1, 2, 4].includes(c.workers) &&
      [128, 512, 1024, 4096].includes(c.epochs) &&
      [8, 24, 48].includes(c.hidden),
  )
  check(
    Number.isInteger(c.seed) &&
      c.seed >= 0 &&
      c.seed <= 999999 &&
      number(c.alpha) &&
      c.alpha > 0 &&
      c.alpha <= 1 &&
      number(c.gamma) &&
      c.gamma >= 0 &&
      c.gamma <= 1,
  )
  check(
    typeof c.relative === 'boolean' &&
      typeof c.custom === 'boolean' &&
      typeof c.reward === 'string' &&
      c.reward.length <= 16000,
  )
  check(
    Object.keys(defaults.inputs).every(
      (k) => typeof c.inputs[k as keyof typeof c.inputs] === 'boolean',
    ) && Object.keys(c.inputs).length === 4,
  )
  check(
    Array.isArray(history) &&
      history.length > 0 &&
      history.length <= 64 &&
      history.every(
        (p) =>
          number(p.n) &&
          p.n > 0 &&
          p.n <= c.epochs &&
          number(p.rate) &&
          number(p.reward) &&
          number(p.hits) &&
          (p.accuracy === undefined || number(p.accuracy)),
      ),
  )
  check(Array.isArray(demo) && policy.q && typeof policy.q === 'object' && !Array.isArray(policy.q))
  const row = (v: number[], size: number) =>
    Array.isArray(v) && v.length === size && v.every(number)
  if (c.navigation !== undefined) {
    check(
      c.method === 'clone' && typeof c.navigation.memory === 'boolean' && !c.custom && !c.relative,
    )
    const maps = c.navigation.maps
    const online = c.navigation.online
    if (online !== undefined) {
      check(
        !c.navigation.memory &&
          [2, 4, 8].includes(online.count) &&
          [4, 8, 16, 32].includes(online.rounds) &&
          [0.01, 0.04, 0.1].includes(online.lr),
      )
      check(
        Number.isInteger(online.seed) &&
          online.seed >= 0 &&
          online.seed <= 999999 &&
          typeof online.rehearsal === 'boolean',
      )
      check(
        Number.isInteger(online.updates) &&
          online.updates > 0 &&
          online.updates <= 192 * online.rounds * online.count,
      )
    }
    const originalCount = maps.length - (online?.count ?? 0)
    check(Array.isArray(maps) && originalCount >= 1 && originalCount <= 32)
    maps.forEach((w, i) => {
      parseProject(
        JSON.stringify({ format: 'robolab.delivery.v1', world: w, robot: parts, runs: [] }),
      )
      check(maps.findIndex((v) => sameWorld(v, w)) === i)
    })
    check(sameWorld(world, maps[0]))
  }
  if (c.method === 'clone') {
    const a = arena(m.setup)
    demonstration(a, demo)
    const size = features(c, c.navigation ? a.survey(a.first) : a.first).length
    const net = policy.net
    check(
      net &&
        Array.isArray(net.weights) &&
        net.weights.length === c.hidden &&
        net.weights.every((v) => row(v, size)),
    )
    check(
      Array.isArray(net.output) &&
        net.output.length === 4 &&
        net.output.every((v) => row(v, c.hidden + 1)),
    )
  } else {
    check(
      !policy.net &&
        demo.length === 0 &&
        Object.keys(policy.q).length <= 1000 &&
        Object.entries(policy.q).every(([key, v]) => /^[0-9,-]{1,48}$/.test(key) && row(v, 4)),
    )
  }
  return m
}
export function readModels(): Model[] {
  try {
    return JSON.parse(localStorage.getItem(storageKey) || '[]').map((m: unknown) =>
      parseModel(JSON.stringify(m)),
    )
  } catch {
    return []
  }
}
export function storeModels(models: Model[]) {
  if (models.length > 16) throw Error('보관함이 가득 찼어요. 한 버전을 내보낸 뒤 삭제해 주세요.')
  try {
    localStorage.setItem(storageKey, JSON.stringify(models))
  } catch {
    throw Error('저장 공간이 부족합니다. 모델 파일을 다운로드하세요.')
  }
}
export function download(text: string, name: string) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }))
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 2000)
}
