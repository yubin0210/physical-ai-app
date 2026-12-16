import test from 'node:test'
import assert from 'node:assert/strict'
import { allowed, plans } from '../src/platform/access.ts'
import { compare, launchProject } from '../src/workspace/experiment.ts'
import { createProject, worlds, simulate } from '../src/platform/delivery.ts'
import { parseProject, removeProject } from '../src/platform/project.ts'
import { stock } from '../src/drive/physics.ts'

const robot = { name: '로비', suit: 0, ...stock }
const db = { active: 0, projects: worlds.map((w) => createProject(w, robot)), learned: [0, 1] }
test('each preview tier unlocks the advertised capabilities', () => {
  for (const [feature, minimum] of Object.entries({
    advancedPart: 1,
    extraWorld: 1,
    training: 2,
    editor: 2,
    python: 3,
    export: 3,
  })) {
    for (const [index, { id }] of plans.entries())
      assert.equal(allowed(id, feature), index >= minimum)
    assert.ok(allowed('preview', feature))
    assert.equal(allowed('invalid', feature), false)
  }
})
test('part comparisons reproduce the actual delivery runs on all built-in maps', () => {
  for (const w of worlds)
    for (const part of ['wheel', 'motor', 'sensor'])
      for (const mode of ['map', 'sensor']) {
        const runs = compare(w, robot, part, mode)
        runs.forEach((r, i) => {
          assert.deepEqual(
            r,
            simulate(createProject(w, { ...robot, [part]: i }), r.actions, mode).run,
          )
          assert.ok(r.delivered)
        })
      }
  assert.deepEqual(
    compare(worlds[0], robot, 'sensor', 'sensor').map((r) => r.cost),
    [257, 273, 289],
  )
})
test('sending a design keeps the source intact and rerunning avoids duplicates', () => {
  const source = launchProject(db, robot, true)
  const next = { ...robot, sensor: 2 }
  const copy = launchProject(source, next, true)
  assert.equal(copy.active, 3)
  assert.equal(copy.projects[0], source.projects[0])
  assert.deepEqual(
    copy.projects[0].runs.map((r) => r.cost),
    [257, 223],
  )
  assert.deepEqual(
    copy.projects[3].runs.map((r) => r.cost),
    [289, 251],
  )
  assert.deepEqual(copy.learned, [0, 1])
  assert.deepEqual(copy, launchProject({ ...copy, active: 0 }, next, true))
  assert.deepEqual(parseProject(JSON.stringify(copy.projects[3])), copy.projects[3])
  assert.equal(db.projects[0].runs.length, 0)
})
test('full collection refuses new hardware without losing a record', () => {
  const full = { ...db, projects: Array(24).fill(db.projects[0]) }
  assert.throws(() => launchProject(full, { ...robot, wheel: 1 }, false), /보관함/)
  assert.equal(launchProject(full, robot, true).projects.length, 24)
})

test('removing a copy preserves the active map and shifts only the affected lesson IDs', () => {
  const collection = {
    ...db,
    projects: [...db.projects, db.projects[1], db.projects[2]],
    active: 4,
    learned: [0, 1, 7, 9, 11, 13, 14],
  }
  for (const i of [-1, 0, 2, 5]) assert.equal(removeProject(collection, i), collection)
  const next = removeProject(collection, 3)
  assert.equal(next.projects[next.active], collection.projects[4])
  assert.deepEqual(next.learned, [0, 1, 7, 10, 11])
  assert.equal(removeProject(next, 3).active, 0)
})
