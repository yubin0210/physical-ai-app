// Line-delimited local process protocol. No sockets or web service.
import { createInterface } from 'node:readline'
import { simulation, parseRig, features } from '../src/control/engine.ts'
import { worlds } from '../src/platform/delivery.ts'
import { stock } from '../src/drive/physics.ts'
import { generate } from '../src/training/study.ts'
let env
const base = { world: worlds[0], robot: { ...stock, name: 'R-01', suit: 0 } }
function handle(req) {
  if (req.op === 'reset') {
    const setup = req.rig ? parseRig(JSON.stringify(req.rig)) : { ...base }
    if (req.random) setup.world = generate(1, req.seed, [setup.world], req.density ?? 26)[0]
    env = simulation(setup)
  } else if (req.op !== 'step' || !env) throw Error('reset required')
  const r =
    req.op === 'reset'
      ? env.info()
      : env.step({ speed: req.action[0] * 3, turn: req.action[1] * 180 })
  const { tick, x, z, angle, hit, cargo, delivered } = r.state
  return {
    features,
    obs: r.obs.vector,
    reward: r.reward ?? 0,
    terminated: r.terminated,
    truncated: r.truncated,
    info: {
      tick,
      x,
      z,
      angle,
      hit,
      cargo,
      delivered,
      cross: r.obs.cross,
      waypoint: r.obs.index,
      total: r.total,
    },
  }
}
for await (const line of createInterface({ input: process.stdin })) {
  try {
    console.log(JSON.stringify(handle(JSON.parse(line))))
  } catch (error) {
    console.log(JSON.stringify({ error: error.message }))
  }
}
