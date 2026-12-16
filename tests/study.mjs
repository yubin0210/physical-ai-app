import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const url = process.argv[2] || pathToFileURL('dist/RoboLab.html').href
const browser = await chromium.launch({ args: ['--disable-webgl'] })
const p = await browser.newPage({
  viewport: { width: 1440, height: 940 },
  offline: url.startsWith('file:'),
})
p.setDefaultTimeout(9000)
const errors = []
p.on('pageerror', (e) => errors.push(e.message))
p.on('console', (e) => {
  if (e.type() === 'error') errors.push(e.text().slice(0, 180))
})
const btn = (name) => p.getByRole('button', { name, exact: true })
const click = (name) => btn(name).click()
async function file(name) {
  const event = p.waitForEvent('download')
  await click(name)
  return readFile(await (await event).path(), 'utf8')
}
async function widths() {
  for (const width of [1440, 1024, 816, 768, 420, 360, 320]) {
    await p.setViewportSize({ width, height: 850 })
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), width)
  }
  await p.setViewportSize({ width: 1440, height: 940 })
}
try {
  await p.goto(url)
  await click('AI 훈련')
  await widths()
  await click('적응 실험실')
  await widths()
  await click('실험 방법')
  await click('닫기')
  await click('훈련 01 미리보기')
  await p.getByLabel('훈련 지도', { exact: true }).selectOption('32')
  await click('실험 시작')
  await click('중지')
  await p.getByLabel('훈련 지도', { exact: true }).selectOption('16')
  await click('실험 시작')
  await p.locator('.cells11').waitFor()
  const report = JSON.parse(await file('JSON'))
  assert.equal(report.rows.length, 18)
  assert.deepEqual(report.models[2].policy, report.models[1].policy)
  assert.equal((await file('CSV')).split('\r\n').length, 73)
  await click('기억 탐색만 · 미로 연구동 · 이동 한도')
  assert.equal(await btn('모델 저장').isDisabled(), true)
  await click('다중 + 기억 탐색 · 미로 연구동 · 배송 성공')
  await click('경로 보기')
  await p.locator('.legend10 b').waitFor()
  await widths()
  await click('모델 저장')
  await p.getByText(/저장 완료/).waitFor()
  await click('새 평가 시드로 다시 검증')
  await p.getByText(/평가 시드 2027/).waitFor()
  const next = JSON.parse(await file('JSON'))
  assert.deepEqual(report.models, next.models)
  assert.notDeepEqual(report.plan.fresh, next.plan.fresh)
  await click('설정 변경')
  await p.getByLabel('생성 지도당 벽').selectOption('38')
  await click('결과로 돌아가기')
  await click('훈련 스튜디오')
  await p.reload()
  await click('모델 보관함')
  await p.locator('.file10 button').first().click()
  await p.locator('.win10').first().waitFor()
  await click('새 지도 일괄 평가')
  await p.getByText(/검증 완료/).waitFor()
  await click('닫기')
  await click('모델 훈련')
  await click('시범 학습 시작')
  await p
    .locator('.actions10')
    .getByText(/훈련 완료/)
    .waitFor()
  assert.equal(
    await p.evaluate(
      () => JSON.parse(localStorage.getItem('robolab.training.v1')).config.navigation,
    ),
    undefined,
  )
  assert.deepEqual(errors, [])
  console.log(
    'V11 verified: cancellation, map previews, controlled experiment, memory, held-out seeds, CSV/JSON, bank reload, V10 retraining, widths',
  )
} finally {
  await browser.close()
}
