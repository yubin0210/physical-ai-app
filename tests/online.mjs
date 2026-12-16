import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ args: ['--disable-webgl'] })
const url = process.argv[2] || pathToFileURL('dist/RoboLab.html').href
const p = await browser.newPage({
  viewport: { width: 1440, height: 930 },
  offline: url.startsWith('file:'),
})
p.setDefaultTimeout(14000)
const errors = []
p.on('pageerror', (e) => errors.push(e.message))
p.on('console', (e) => {
  if (e.type() === 'error') errors.push(e.text().slice(0, 180))
})
const click = (name) => p.getByRole('button', { name, exact: true }).click()
const file = async (name) => {
  const event = p.waitForEvent('download')
  await click(name)
  return readFile(await (await event).path(), 'utf8')
}
const widths = async () => {
  for (const width of [1024, 816, 768, 400, 360, 320, 1440]) {
    await p.setViewportSize({ width, height: 900 })
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), width)
  }
}
try {
  await p.goto(url)
  await click('AI 훈련')
  await click('적응 실험실')
  await widths()
  await click('온라인 학습')
  await widths()
  await click('실험 방법')
  await click('닫기')
  await p.getByLabel('연습 횟수').selectOption('32')
  await click('온라인 학습 시작')
  await click('중지')
  await p.getByLabel('연습 횟수').selectOption('16')
  await click('온라인 학습 시작')
  await p.locator('.scores12').waitFor()
  const data = JSON.parse(await file('JSON'))
  assert.equal(data.logs.length, 64)
  assert.equal(data.models[2].config.navigation.online.updates, 1760)
  assert.equal((await file('CSV')).split('\r\n').length, 97)
  await click('적응 지도')
  await p.getByLabel('그래프 회차').press('Home')
  assert.match(await p.locator('.keys12').innerText(), /2\/4/)
  await click('학습 과정')
  await p.locator('.step12').waitFor()
  await p.getByLabel('시범 이동').press('Home')
  await click('다음 이동')
  await click('이전 이동')
  await p.getByLabel('시범 회차').selectOption('16')
  await widths()
  await click('새 경로 학습 선택')
  await click('자율 주행')
  await p.getByLabel('지도 묶음').selectOption('blind')
  assert.equal(await p.locator('.maps12 button').count(), 12)
  await click('복습 병행 선택')
  await click('모델 저장')
  await p.getByText(/저장 완료/).waitFor()
  await click('설정 변경')
  await p.getByLabel('적응 지도', { exact: true }).selectOption('8')
  await click('결과로 돌아가기')
  await click('적응 실험실로')
  await click('온라인 학습')
  await p.locator('.scores12').waitFor()
  await click('적응 실험실로')
  await click('실험 시작')
  await p.locator('.cells11').waitFor()
  const v11 = JSON.parse(await file('JSON'))
  await click('온라인 학습')
  await click('온라인 학습 시작')
  await p.locator('.scores12').waitFor()
  const second = JSON.parse(await file('JSON'))
  assert.deepEqual(second.models[0], v11.models[1])
  assert.deepEqual(second.models, data.models)
  await p.reload()
  await click('모델 보관함')
  await p.locator('.file10 button').first().click()
  await p.locator('.scores10').waitFor()
  assert.match(await p.locator('.scores10').innerText(), /복습 병행/)
  await click('새 지도 일괄 평가')
  await p.getByText(/검증 완료/).waitFor()
  assert.deepEqual(errors, [])
  console.log(
    'V12 verified: settings, cancellation, teacher steps, graphs, test sets, export, bank, V11 reuse, widths',
  )
} finally {
  await browser.close()
}
