import { readFileSync, writeFileSync } from 'node:fs'
import { rollout, parseNetwork } from '../src/control/engine.ts'
import { worlds } from '../src/platform/delivery.ts'
import { stock } from '../src/drive/physics.ts'
import { presets } from '../src/builder/frame.ts'
import { generate } from '../src/training/study.ts'
const net = parseNetwork(readFileSync('src/control/torch.json', 'utf8'))
// int(np.random.default_rng(seed).integers(0,2**32)) for seed in range(42,62)
const seeds = [
  383329928, 2170349635, 2864100983, 3970835228, 2158760899, 418180886, 558370809, 182541328,
  3355800717, 1651661628, 4143678247, 3248255051, 1333469525, 4138652762, 1576539962, 279996949,
  2190844753, 3388547953, 748064161, 1816436207,
]
const training = seeds.map((seed) => generate(1, seed, [worlds[0]], 26)[0])
const maps = generate(24, 2026, [...worlds, ...training], 26)
const lines = ['frame,map,controller,delivered,hit,seconds,rmse_m,reward']
for (const { name, frame } of [{ name: '기본' }, ...presets]) {
  const robot = { ...stock, frame }
  for (const model of [net, undefined]) {
    const data = maps.map((world) => {
      const result = rollout({ world, robot }, model)
      const s = result.frames.at(-1)
      const row = [
        name,
        world.name,
        model?.name ?? 'reference',
        +s.delivered,
        +s.hit,
        s.tick / 10,
        result.rmse,
        result.total,
      ]
      lines.push(row.join(','))
      return row
    })
    const sum = (i) => data.reduce((n, row) => n + row[i], 0)
    console.log(
      name,
      model?.name ?? 'reference',
      sum(3),
      sum(5) / data.length,
      sum(6) / data.length,
    )
  }
}
writeFileSync('docs/v14/trials.csv', '\uFEFF' + lines.join('\r\n') + '\r\n')
