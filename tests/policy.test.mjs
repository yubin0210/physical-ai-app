import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { worlds } from '../src/platform/delivery.ts'
import { stock } from '../src/drive/physics.ts'
import { presets } from '../src/builder/frame.ts'
import { arena, sameWorld, teacher } from '../src/training/arena.ts'
import {
  defaults,
  samples,
  trainingMaps,
  testMaps,
  readPolicy,
  baseline,
  csv,
} from '../src/policy/data.ts'

const robot = { ...stock, frame: presets[2].frame, name: 'R-01', suit: 0 }
const world = worlds[0],
  setup = { world, robot }
const snapshot = {
  format: 'robolab.python.v1',
  robot,
  maps: [world],
  source: 'def act(obs,model,memory): return 1',
  model: { a: [1] },
  seed: 42,
  epochs: 1,
  metrics: [0.1],
}
test('every demonstration point has four real transitions including rejected actions', () => {
  const data = samples(setup),
    a = arena(setup)
  assert.equal(data.length, 4 * teacher(world).length)
  assert.deepEqual(
    data.filter((s) => s[2].expert).map((s) => s[2].action),
    teacher(world),
  )
  assert.ok(data.some((s) => s[2].collision))
  for (const [state, next, out] of data) {
    const e = a.step(state, out.action)
    assert.deepEqual(next, a.survey(e.next))
    assert.equal(out.seconds, e.seconds)
    assert.equal(out.done, e.collision || e.success)
    assert.equal(out.collision, e.collision)
  }
})
test('shared test layouts exclude both algorithms even with renamed maps', () => {
  const maps = trainingMaps(world, defaults)
  const original = testMaps(world, maps, defaults)
  const excluded = { ...original[0], name: '다른 이름' }
  const fromPy = testMaps(world, maps, defaults, {
    name: 'py',
    snapshot: { ...snapshot, maps: [excluded] },
  })
  const fromBank = testMaps(world, maps, defaults, { config: { navigation: { maps: [excluded] } } })
  assert.deepEqual(fromPy, fromBank)
  assert.equal(fromPy.length, defaults.tests)
  assert.ok(fromPy.every((w) => [...maps, excluded].every((t) => !sameWorld(w, t))))
  assert.deepEqual(trainingMaps(world, { ...defaults, testSeed: 789 }), maps)
})
test('Python artifacts validate morphology, maps, metrics and code size', () => {
  const read = (o) => readPolicy(JSON.stringify({ ...snapshot, ...o }))
  assert.deepEqual(read({}), snapshot)
  for (const bad of [
    { robot: { ...robot, frame: {} } },
    { model: [] },
    { maps: [world, world] },
    { maps: [] },
    { metrics: [false] },
    { source: 'a'.repeat(24001) },
    { seed: -1 },
    { epochs: 2 },
  ])
    assert.throws(() => read(bad))
  const trial = baseline(arena(setup))
  const text = csv({
    settings: defaults,
    reference: '=x',
    snapshot,
    rows: [{ group: 'test', world, trials: [trial, trial] }],
  })
  assert.equal(text.split('\r\n').length, 3)
  assert.match(text, /'=x/)
})
test('Python actor memory starts empty on each map, model is frozen, and bad directions are rejected', () => {
  const source = readFileSync('src/policy/algorithm.py', 'utf8')
  const result = spawnSync(
    'python3',
    [
      '-c',
      source +
        String.raw`
def call(**request):
    reply=json.loads(_run(json.dumps(request)))
    if 'error' in reply: return reply
    return json.loads(reply['log'])['value']

code="""def act(obs,model,memory):
    memory[0]=memory.get(0,0)+1
    return memory[0]"""
call(op='init',source=code,seed=42)
call(op='freeze')
obs={'cell':1}
assert call(op='act',states=[[0,obs]]) == [1]
assert call(op='act',states=[[0,obs],[1,obs]]) == [2,1]
for statement in ['return True','return None','return 4', 'model["v"][0] = 8','return -1']:
    call(op='init',seed=42,source='def act(obs,model,memory):\n    '+statement,model={'v':[1]})
    call(op='freeze')
    assert 'error' in call(op='act',states=[[0,obs]])
`,
    ],
    { encoding: 'utf8' },
  )
  assert.equal(result.status, 0, result.stderr)
})
