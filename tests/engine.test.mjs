import test from 'node:test'
import assert from 'node:assert/strict'
import { coins, initialModel, missions, predict, randomCourse, step } from '../src/engine.ts'

const trained = { ...initialModel, pit: 'jump' }
function verify(course, actions, model = initialModel) {
  let x = 0
  const collected = []
  for (const cmd of actions) {
    const { target, error } = step(course, x, cmd, model)
    assert.equal(error, null)
    x = target
    if (coins(course).includes(x)) collected.push(x)
  }
  assert.equal(x, course.goal)
  assert.deepEqual(collected, coins(course))
}
test('intro missions have complete paths within the block limits', () => {
  verify(missions[0], Array(4).fill('walk'))
  verify(missions[1], ['walk', 'jump', 'walk', 'walk'])
  verify(missions[2], ['walk', 'walk', 'walk', 'jump', 'walk'])
  verify(missions[3], Array(4).fill('ai'))
})
test('walking into a box, landing in a pit and overshooting return different feedback', () => {
  assert.match(step(missions[1], 1, 'walk', initialModel).error, /상자/)
  assert.match(step(missions[4], 0, 'jump', initialModel).error, /구덩이/)
  assert.match(step(missions[0], 3, 'jump', initialModel).error, /지나쳤어요/)
})
test('training a new example changes the prediction and unlocks the pit course', () => {
  assert.equal(predict(initialModel, -26), 'flat')
  assert.equal(predict(trained, -26), 'pit')
  assert.ok(step(missions[4], 1, 'ai', initialModel).error)
  verify(missions[4], Array(5).fill('ai'), trained)
})
test('every final course varies and remains solvable', () => {
  const previous = missions[5]
  const courses = new Set([String(previous.obstacles)])
  verify(previous, Array(5).fill('ai'), trained)
  for (let i = 0; i < 5; i++) {
    const course = randomCourse(previous, () => (i + 0.5) / 5)
    assert.notDeepEqual(course.obstacles, previous.obstacles)
    courses.add(String(course.obstacles))
    verify(course, Array(5).fill('ai'), trained)
  }
  assert.equal(courses.size, 6)
})
