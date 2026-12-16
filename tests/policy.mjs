import { presets } from '../src/builder/frame.ts'
import { worlds } from '../src/platform/delivery.ts'
import { stock } from '../src/drive/physics.ts'
import { initialOptions, design, experiment } from '../src/training/study.ts'
import { chromium } from 'playwright'
import { readFile, writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
const url = process.argv[2] || pathToFileURL('dist/RoboLab.html').href
const browser = await chromium.launch({ args: ['--disable-webgl'] })
const p = await browser.newPage({
  viewport: { width: 1440, height: 980 },
  offline: url.startsWith('file:'),
})
const errors = []
p.setDefaultTimeout(14000)
p.on('pageerror', (e) => errors.push(e.message))
p.on('console', (e) => {
  if (e.type() === 'error') errors.push(e.text().slice(0, 180))
})
p.on('dialog', (d) => d.accept())
const click = (name) => p.getByRole('button', { name, exact: true }).click()
async function get(name) {
  const event = p.waitForEvent('download')
  await click(name)
  return readFile(await (await event).path(), 'utf8')
}
const py = async (s) => {
  await p.locator('.cm-content').click()
  await p.keyboard.press('ControlOrMeta+a')
  await p.keyboard.insertText(s)
}
const run = async (name = '학습 및 평가') => {
  await click(name)
  await p.locator('.compare13,[role=alert]').first().waitFor()
  if (await p.locator('[role=alert]').count())
    throw Error(await p.locator('[role=alert]').first().innerText())
}
const widths = async () => {
  for (const width of [1100, 980, 816, 768, 425, 360, 320, 1440]) {
    await p.setViewportSize({ width, height: 980 })
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), width)
  }
}
try {
  await p.goto(url)
  await click('AI 훈련')
  await widths()
  await click('Python AI 연구실')
  await click('API 안내')
  await click('닫기')
  await run()
  const first = JSON.parse(await get('JSON'))
  assert.equal(first.maps.length, 8)
  assert.equal(first.metrics.length, 16)
  assert.equal(first.model.weights.length, 4)
  console.log('Perceptron', await p.locator('.compare13').innerText())
  await click('모델 저장')
  await p.getByLabel('Python 모델 이름').fill('기본 모델')
  await click('저장')
  await p.getByLabel('알고리즘 예제').selectOption('3')
  await click('실험 설정')
  await p.getByLabel('비교 대상').selectOption({ label: 'Python · 기본 모델' })
  await click('완료')
  await run()
  const second = JSON.parse(await get('JSON'))
  assert.deepEqual(second.model, first.model)
  console.log('With memory', await p.locator('.compare13').innerText())
  const csv = await get('CSV')
  assert.equal(csv.split('\r\n').length, 33)
  if (process.env.SAVE13) await writeFile('docs/v13/trials.csv', csv)
  await click('새 지도')
  assert.equal(await p.locator('.picks13 button').count(), 8)
  if (process.env.SAVE13) {
    await p.waitForTimeout(950)
    await p.screenshot({ path: 'docs/v13/studio.png', fullPage: true })
  }
  await p.locator('.compare13 button').last().click()
  await p.locator('.picks13 button').last().click()
  await widths()
  await p.reload()
  await click('Python AI 연구실')
  await click('Python 모델')
  await p.locator('.file10 button').first().click()
  await run('저장 모델 평가')
  assert.deepEqual(JSON.parse(await get('JSON')), first)
  await click('실험 설정')
  await p.getByLabel('평가 시드').fill('111')
  await click('완료')
  await run('저장 모델 평가')
  assert.deepEqual(JSON.parse(await get('JSON')), first)
  await p.getByLabel('알고리즘 예제').selectOption('1')
  await run()
  console.log('Q', await p.locator('.compare13').innerText())
  await p.getByLabel('알고리즘 예제').selectOption('2')
  await run('주행 평가')
  console.log('Rule', await p.locator('.compare13').innerText())
  await py('def act(obs, model, memory):\n    raise ValueError("check-line")')
  await click('학습 및 평가')
  await p
    .getByText(/check-line/)
    .last()
    .waitFor()
  await p.locator('.fault8').waitFor()
  await py('def act(obs, model, memory):\n    return 9')
  await click('학습 및 평가')
  await p
    .getByRole('alert')
    .getByText(/정수/)
    .or(p.locator('pre').filter({ hasText: '정수' }))
    .first()
    .waitFor()
  await py('def act(obs, model, memory):\n    while True: pass')
  await click('학습 및 평가')
  await p.getByRole('alert').filter({ hasText: '시간 초과' }).waitFor()
  await click('학습 및 평가')
  await click('실행 중지')
  await p.getByText('실행을 중지했어요.').waitFor()
  await py(
    'def train(model, samples, epoch):\n    model["n"] = epoch\n    return epoch\n\ndef act(obs, model, memory):\n    return 1',
  )
  await run()
  assert.equal(JSON.parse(await get('JSON')).model.n, 16)
  await click('Python 모델')
  await p
    .getByLabel('Python 파일')
    .setInputFiles({
      name: 'saved.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(first)),
    })
  await run('저장 모델 평가')
  assert.deepEqual(JSON.parse(await get('JSON')), first)
  const reference = experiment(
    design(
      { world: worlds[0], robot: { ...stock, name: '로비', suit: 0 } },
      worlds,
      initialOptions,
    ),
  ).models[1]
  await p.evaluate(
    ({ frame, reference }) => {
      const prefs = JSON.parse(localStorage.getItem('robolab-v10'))
      prefs.frame = frame
      localStorage.setItem('robolab-v10', JSON.stringify(prefs))
      localStorage.setItem('robolab.models.v1', JSON.stringify([reference]))
    },
    { frame: presets[2].frame, reference },
  )
  await p.reload()
  await click('Python AI 연구실')
  await p.locator('.top10').getByText('6륜').waitFor()
  await click('실험 설정')
  await p.getByLabel('비교 대상').selectOption({ label: reference.name })
  await p.getByLabel('훈련 지도 수').selectOption('16')
  await click('완료')
  await run()
  const rig = JSON.parse(await get('JSON'))
  assert.equal(rig.robot.frame.count, 6)
  assert.equal(rig.maps.length, 16)
  assert.match(await p.locator('.compare13').innerText(), /다중 지도/)
  assert.deepEqual(errors, [])
  console.log('V13 passed')
} finally {
  await browser.close()
}
