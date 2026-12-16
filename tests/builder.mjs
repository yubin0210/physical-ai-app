import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const url = process.argv[2] || pathToFileURL('dist/RoboLab.html').href
const browser = await chromium.launch({ args: ['--disable-webgl'] })
try {
  const p = await browser.newPage({
    viewport: { width: 1366, height: 875 },
    offline: url.startsWith('file:'),
  })
  p.setDefaultTimeout(13000)
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(-150))
  })
  await p.addInitScript(() => {
    if (window === top)
      localStorage.setItem(
        'robolab-v8',
        JSON.stringify({ page: 'code', last: 'code', done: [1, 2] }),
      )
  })
  await p.goto(url)
  const btn = (name) => p.getByRole('button', { name, exact: true })
  const click = (name) => btn(name).click()
  const slider = (name) => p.getByRole('slider', { name, exact: true })
  const frame = () => p.evaluate(() => JSON.parse(localStorage.getItem('robolab-v10')).frame)
  await p.locator('.tile7').filter({ hasText: '로봇 설계' }).click()
  assert.equal(await p.locator('.xp').innerText(), '200 XP')
  await click('운반')
  assert.equal((await frame()).count, 8)
  await click('바퀴')
  await click('2륜')
  assert.equal((await frame()).base, 0)
  await click('탐사')
  await click('센서')
  await slider('센서 방향').press('ArrowRight')
  assert.equal((await frame()).yaw, 1)
  const bb = await p.locator('.drawing9').boundingBox()
  await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2)
  await p.mouse.down()
  await p.mouse.move(bb.x + bb.width * 0.85, bb.y + bb.height * 0.75, { steps: 4 })
  await p.mouse.up()
  const edited = await frame()
  assert.equal(edited.right, 27)
  assert.ok(edited.forward < 0)
  await click('실행 취소')
  assert.equal((await frame()).forward, 50)
  await click('다시 적용')
  assert.deepEqual(await frame(), edited)
  await click('설계 보관함')
  await p.getByLabel('설계 이름').fill('탐사 실험')
  await click('설계 저장')
  const download = p.waitForEvent('download')
  await click('JSON 내보내기')
  const file = await readFile(await (await download).path())
  assert.deepEqual(JSON.parse(file).frame, edited)
  await click('닫기')
  await click('기본형 복원')
  assert.equal(await frame(), undefined)
  await click('설계 보관함')
  const load = (data) =>
    p
      .getByLabel('설계 파일 선택')
      .setInputFiles({ name: 'frame.json', mimeType: 'application/json', buffer: data })
  await load(Buffer.from('{"frame":{}}'))
  await p.getByRole('alert').waitFor()
  await load(file)
  await p.getByRole('dialog').waitFor({ state: 'hidden' })
  await p.reload()
  await p.locator('.builder9').waitFor()
  assert.deepEqual(await frame(), edited)
  await click('표준')
  await click('설계 보관함')
  await p.getByRole('button', { name: /^탐사 실험 6륜/ }).click()
  assert.deepEqual(await frame(), edited)
  await click('미니')
  async function drive() {
    await click('Python으로 주행')
    await p.getByLabel('예제 불러오기').selectOption({ label: '좌우 바퀴 제어' })
    await p.getByLabel('실행 배속').selectOption('4')
    await click('실행')
    await p
      .locator('.state8')
      .filter({ hasText: /종료|오류/ })
      .waitFor()
    const log = await p.locator('.console8 pre').innerText()
    assert.match(log, /프로그램이 종료/)
    assert.match(log, /L 2\./)
    const result = await p.locator('.readout8').innerText()
    const yaw = Number(result.match(/(\d+)°/)[1])
    console.log(result)
    await click('로봇 설계')
    return yaw
  }
  const narrow = await drive()
  await click('바퀴')
  await slider('좌우 바퀴 간격').press('End')
  const wide = await drive()
  assert.equal(narrow, 100)
  assert.equal(wide, 59)
  for (const width of [1024, 791, 768, 390, 320]) {
    await p.setViewportSize({ width, height: 840 })
    await click('센서')
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), width)
    assert.ok(await p.locator('.controls9').evaluate((el) => el.scrollWidth <= el.clientWidth))
    await click('바퀴')
    assert.ok(await p.locator('.controls9').evaluate((el) => el.scrollWidth <= el.clientWidth))
  }
  await click('부품 설정')
  await click('로봇 설계')
  assert.equal((await frame()).track, 156)
  assert.deepEqual(errors, [])
  console.log(
    'V9 builder, drag, undo, migration, files, Python differential drive and mobile layout passed',
  )
} finally {
  await browser.close()
}
