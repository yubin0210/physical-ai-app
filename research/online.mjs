// node --experimental-strip-types research/online.mjs > online.csv
import { worlds } from '../src/platform/delivery.ts'
import { stock } from '../src/drive/physics.ts'
import { design, initialOptions } from '../src/training/study.ts'
import { initialLesson, online, onlineCsv, wins, arms } from '../src/training/online.ts'
const setup = { world: worlds[0], robot: { ...stock, name: 'R-01', suit: 0 } }
const rows = []
let base
for (let i = 0; i < 10; i++) {
  const plan = design(setup, worlds, { ...initialOptions, testSeed: initialOptions.testSeed + i })
  const r = online(plan, { ...initialLesson, seed: initialLesson.seed + i }, undefined, base)
  base = r.models[0]
  rows.push(...r.rows)
  console.log(
    onlineCsv(r)
      .split('\r\n')
      .slice(i ? 1 : 0)
      .join('\r\n'),
  )
}
for (const [id, name] of arms.entries())
  console.error(
    name,
    ...['new', 'old', 'blind'].map((g) => wins(rows, g, id)),
    'forgotten',
    rows.filter((r) => r.group === 'old' && r.trials[0].success && !r.trials[id].success).length,
  )
