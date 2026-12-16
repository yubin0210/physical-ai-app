// Reproduce the browser defaults, then vary only the held-out layout seed.
// node --experimental-strip-types research/adaptation.mjs > trials.csv
import { worlds } from '../src/platform/delivery.ts'
import { stock } from '../src/drive/physics.ts'
import {
  design,
  experiment,
  assess,
  initialOptions,
  studyCsv,
  stats,
  variants,
} from '../src/training/study.ts'
const setup = { world: worlds[0], robot: { ...stock, name: 'R-01', suit: 0 } }
const { models } = experiment(design(setup, worlds, initialOptions))
const rows = []
for (let i = 0; i < 10; i++) {
  const plan = design(setup, worlds, { ...initialOptions, testSeed: initialOptions.testSeed + i })
  const report = assess(plan, models)
  report.rows = report.rows.filter((r) => r.group === 'generated')
  rows.push(...report.rows)
  console.log(
    studyCsv(report)
      .split('\r\n')
      .slice(i ? 1 : 0)
      .join('\r\n'),
  )
}
for (const [id, name] of variants.entries()) console.error(name, stats(rows, id))
