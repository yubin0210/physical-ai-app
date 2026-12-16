import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const url = process.argv[2] || pathToFileURL('dist/RoboLab.html').href
const browser = await chromium.launch({ args: ['--disable-webgl'] })
const p = await browser.newPage({
  viewport: { width: 1366, height: 875 },
  offline: url.startsWith('file:'),
})
p.setDefaultTimeout(18000)
const errors = []
p.on('pageerror', (e) => errors.push(e.message))
p.on('console', (e) => {
  if (e.type() === 'error') errors.push(e.text().slice(-200))
})
p.on('dialog', (d) => d.accept())
const btn = (name) => p.getByRole('button', { name, exact: true })
const click = (name) => btn(name).click()
const last = () => p.evaluate(() => JSON.parse(localStorage.getItem('robolab.training.v1')))
const done = () =>
  p
    .locator('.actions10')
    .getByText(/훈련 완료/)
    .waitFor()
const save = async (name) => {
  await click('버전 저장')
  await p.getByLabel('버전 이름').fill(name)
  await click('저장')
}
const editor = async (code) => {
  await p.locator('.cm-content').click()
  await p.keyboard.press('ControlOrMeta+a')
  await p.keyboard.insertText(code)
}
try {
  await p.addInitScript(() => {
    if (window === top)
      localStorage.setItem(
        'robolab-v9',
        JSON.stringify({
          page: 'code',
          done: [0, 1],
          last: 'builder',
          frame: {
            width: 84,
            length: 164,
            count: 6,
            track: 124,
            base: 132,
            right: 0,
            forward: 50,
            yaw: 0,
          },
        }),
      )
  })
  await p.goto(url)
  await click('AI 훈련')
  assert.equal(await p.locator('.xp').innerText(), '200 XP')
  await click('훈련 시작')
  await p.waitForFunction(() => document.querySelector('.actions10 progress')?.value > 0)
  await click('일시정지')
  const before = await p.locator('.actions10 code').textContent()
  await p.waitForTimeout(250)
  assert.equal(await p.locator('.actions10 code').textContent(), before)
  await click('계속 훈련')
  await done()
  assert.equal((await last()).history.length, 64)
  assert.equal((await last()).setup.robot.frame.count, 6)
  assert.match(await p.locator('.float10').innerText(), /배송 성공/)
  await save('Q1')
  await click('모델 보관함')
  const downloaded = p.waitForEvent('download')
  await click('Q1 다운로드')
  const file = await readFile(await (await downloaded).path())
  assert.equal(JSON.parse(file).name, 'Q1')
  await click('닫기')
  await click('모방학습')
  await p.keyboard.press('ArrowUp')
  assert.match(await p.locator('.demo10').innerText(), /1회 이동/)
  await click('이동 취소')
  await click('예시 시범')
  await click('시범 학습 시작')
  await done()
  assert.equal((await last()).history.at(-1).accuracy, 100)
  await save('MLP1')
  await p.reload()
  await click('성능 비교')
  assert.equal(await p.locator('.scores10 button').count(), 2)
  assert.equal(await p.locator('.scores10 .win10').count(), 2)
  await click('새 지도 일괄 평가')
  await p.getByText(/검증 완료/).waitFor()
  assert.equal(await p.locator('.validation10').count(), 2)
  const csv = p.waitForEvent('download')
  await click('검증 CSV')
  assert.equal((await readFile(await (await csv).path(), 'utf8')).split('\r\n').length, 11)
  await click('닫기')
  await p.getByLabel('검증 지도').selectOption('1')
  assert.match(await p.locator('.scores10').innerText(), /새 지도/)
  await p.getByLabel('검증 지도').selectOption('0')
  await click('Python 제어와 비교')
  await click('Python 평가 실행')
  await p.locator('.scores10 button').filter({ hasText: 'Python' }).waitFor()
  assert.match(await p.locator('.scores10 button').last().innerText(), /배송 성공/)
  await click('모델 보관함')
  await p
    .getByLabel('모델 파일')
    .setInputFiles({
      name: 'bad.json',
      mimeType: 'application/json',
      buffer: Buffer.from('{"format":"no"}'),
    })
  await p.getByRole('alert').waitFor()
  await p
    .getByLabel('모델 파일')
    .setInputFiles({ name: 'policy.json', mimeType: 'application/json', buffer: file })
  await p.getByRole('dialog').waitFor({ state: 'hidden' })
  await click('모델 훈련')
  await p.getByLabel('훈련 횟수').selectOption('128')
  await click('Python으로 편집')
  await editor('def reward(robot):\n    return 1/0')
  await click('Python 보상 적용')
  await click('훈련 시작')
  await p.locator('.dialog10 [role=alert]').waitFor()
  assert.match(await p.locator('.dialog10 [role=alert]').innerText(), /ZeroDivisionError/)
  await editor('def reward(robot):\n    return 0')
  await click('Python 보상 적용')
  await click('훈련 시작')
  await done()
  assert.ok((await last()).history.every((pt) => pt.reward === 0))
  await click('훈련 시작')
  await click('중지')
  assert.equal(await p.locator('iframe').count(), 0)
  for (const width of [1440, 1371, 1280, 1100, 1024, 901, 820, 768, 390, 320]) {
    await p.setViewportSize({ width, height: 820 })
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), width)
    assert.ok(await p.locator('.panel10').evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
  }
  await click('로봇 설계')
  assert.equal(await p.locator('.tag9').count(), 1)
  assert.deepEqual(errors, [])
  console.log(
    'V10 verified: 6WD, pause/resume, Q, MLP, models, new map, Python evaluation/rewards, cancellation and widths',
  )
} catch (e) {
  console.log(
    (
      await p
        .locator('.lab10')
        .innerText()
        .catch(() => '')
    ).slice(-650),
    errors.slice(-4),
  )
  throw e
} finally {
  await browser.close()
}
