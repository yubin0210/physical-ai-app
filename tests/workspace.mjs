import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { readFile } from 'node:fs/promises'
const url = process.argv[2] || pathToFileURL('dist/RoboLab.html').href
const browser = await chromium.launch({ args: ['--disable-webgl'] })
async function check(width, height) {
  const p = await browser.newPage({ viewport: { width, height }, offline: url.startsWith('file:') })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  p.setDefaultTimeout(8500)
  const btn = (name) => p.getByRole('button', { name, exact: true })
  const click = (name) => btn(name).click()
  const row = (i) => p.locator('.part-rows button').nth(i).click()
  const fits = async () =>
    assert.equal(
      await p.evaluate(() => document.documentElement.scrollWidth),
      p.viewportSize().width,
    )
  const choose = (t) => p.locator('dialog .plans6 button').filter({ hasText: t }).click()
  const theme = () => p.locator('.robolab').getAttribute('data-theme')
  await p.addInitScript(() =>
    localStorage.setItem('robolab-v5', JSON.stringify({ page: 'ai', done: [1, 2], sound: false })),
  )
  await p.goto(url)
  await click('스튜디오')
  await p.locator('.bench').waitFor()
  assert.equal(await p.locator('.xp').innerText(), '200 XP')
  assert.equal(await theme(), 'dark')
  await fits()
  await click('가이드')
  assert.equal(await btn('렌즈').getAttribute('aria-pressed'), 'true')
  await row(0)
  assert.match(await p.locator('.explain6').innerText(), /한 번 더/)
  await row(2)
  assert.match(await p.locator('.explain6').innerText(), /정답/)
  await click('다음 문제')
  await row(2)
  await click('다음 문제')
  await row(0)
  await click('학습 과정으로')
  await click('스튜디오')
  await click('모터')
  await row(0)
  await click('센서')
  assert.match(await p.locator('.b-metrics').innerText(), /289점/)
  await click('분해 보기')
  await click('표정')
  await click('시점 복원')
  await click('조립 보기')
  await click('실험 결과 비교')
  assert.equal(await theme(), 'dark')
  assert.deepEqual(await p.locator('.result-line b').allInnerTexts(), ['257점', '273점', '289점'])
  await p.getByLabel('경로 계산').selectOption('map')
  assert.deepEqual(await p.locator('.result-line b').allInnerTexts(), ['223점', '237점', '251점'])
  await fits()
  await click('구독 등급')
  await choose('Free')
  await click('CSV 내보내기')
  assert.match(await p.locator('.plans6 p').innerText(), /Research/)
  await choose('Research')
  const wait = p.waitForEvent('download')
  await click('CSV 내보내기')
  const csv = await readFile(await (await wait).path(), 'utf8')
  assert.equal(csv.split('\r\n').length, 4)
  assert.match(csv, /map,스탠다드,밸런스 모터,장거리 라이다,85,14,9,0,251,true/)
  await click('기록 비교하기')
  await p.locator('.ledger').waitFor()
  assert.equal(await p.locator('.ledger button').count(), 2)
  const db = await p.evaluate(() => JSON.parse(localStorage.getItem('robolab.projects.v1')))
  assert.equal(db.active, 3)
  assert.equal(db.projects[0].runs.length, 0)
  assert.equal(db.projects[3].robot.sensor, 2)
  await click('구독 등급')
  await choose('Free')
  await click('맵 편집')
  assert.match(await p.locator('.plans6 p').innerText(), /Creator/)
  await choose('Creator')
  await click('맵 편집')
  await click('편집 취소')
  await click('연구')
  await click('설정')
  await click('라이트')
  await click('닫기')
  await p.reload()
  assert.equal(await theme(), 'light')
  assert.equal(await btn('표정').getAttribute('aria-pressed'), 'true')
  assert.equal(await p.locator('.tier').innerText(), 'Creator')
  assert.equal(await p.getByLabel('배송 프로젝트').inputValue(), '3')
  if (width < 600)
    for (const w of [320, 360, 375, 430, 491, 768, 901, 1121]) {
      await p.setViewportSize({ width: w, height })
      await fits()
    }
  assert.deepEqual(errors, [])
  await p.close()
  console.log(
    width,
    'V7 workspace, migration, guide, research, CSV, tier gates, persistence passed',
  )
}
try {
  await check(390, 844)
  await check(1280, 800)
} finally {
  await browser.close()
}
