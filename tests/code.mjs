import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
const url = process.argv[2] || pathToFileURL('dist/RoboLab.html').href
const browser = await chromium.launch({ args: ['--disable-webgl'] })
try {
  const p = await browser.newPage({
    viewport: { width: 1280, height: 820 },
    offline: url.startsWith('file:'),
  })
  p.setDefaultTimeout(15000)
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message.slice(-500)))
  p.on('console', (e) => {
    if (e.type() === 'error') errors.push(e.text().slice(-250))
  })
  const click = (name) => p.getByRole('button', { name, exact: true }).click()
  const log = p.locator('.console8 pre')
  const state = p.locator('.state8')
  const wait = async (text) => {
    try {
      await state.filter({ hasText: text }).waitFor()
    } catch (e) {
      console.log(await log.textContent(), errors)
      throw e
    }
  }
  const tick = async () => parseInt(await p.locator('.console8 code').textContent())
  const editor = p.locator('.cm-content')
  const enter = async (source) => {
    await editor.click()
    await p.keyboard.press('ControlOrMeta+a')
    await p.keyboard.insertText(source)
  }
  await p.addInitScript(
    () =>
      window === window.top &&
      localStorage.setItem(
        'robolab-v7',
        JSON.stringify({ last: 'code', page: 'bench', done: [1, 2] }),
      ),
  )
  await p.goto(url)
  await click('코딩')
  assert.equal(await p.locator('.xp').innerText(), '200 XP')
  await click('한 단계')
  await wait('일시정지')
  assert.equal(await tick(), 1)
  assert.match(await log.innerText(), /전방 6.00/)
  await click('한 단계')
  await wait('일시정지')
  assert.equal(await tick(), 2)
  await click('계속 실행')
  await p.waitForFunction(() => parseInt(document.querySelector('.console8 code').textContent) > 4)
  await click('일시정지')
  const n = await tick()
  await p.waitForTimeout(300)
  assert.equal(await tick(), n)
  await click('전체 지도')
  await click('센서 광선')
  await click('중지')
  const download = p.waitForEvent('download')
  await click('CSV')
  assert.equal((await readFile(await (await download).path(), 'utf8')).split('\r\n').length, n + 2)
  await click('초기화')
  const source =
    'from robolab import Robot\nr = Robot()\ni = 10\ndef update():\n    global i\n    i += 1\n    print(i)\n    r.turn(90)\nr.run(update)'
  await enter(source)
  await click('한 단계')
  await wait('일시정지')
  await click('한 단계')
  await wait('일시정지')
  assert.equal((await log.innerText()).trim(), '11\n12')
  assert.match(await p.locator('.readout8').innerText(), /18°/)
  await click('코드 저장')
  await click('저장')
  await click('닫기')
  await enter('from robolab import Robot\nr=Robot()\ndef update():\n    1/0\nr.run(update)')
  await click('실행')
  await wait('오류')
  assert.match(await log.innerText(), /ZeroDivisionError/)
  assert.match(await p.locator('.fault8').innerText(), /1\/0/)
  await enter('while True: pass')
  await click('실행')
  await wait('오류')
  assert.match(await log.innerText(), /시간 초과/)
  await click('코드 불러오기')
  p.on('dialog', (d) => d.accept())
  await click('주행 실험 1')
  await p.reload()
  await editor.waitFor()
  assert.match(await editor.innerText(), /i = 10/)
  await click('블록')
  await click('블록 추가')
  await click('Python으로 편집')
  assert.match(await editor.innerText(), /robot.tick < 60/)
  await click('한 단계')
  await wait('일시정지')
  assert.ok(parseFloat(await p.locator('.stats8 b').first().textContent()) > 0)
  await click('중지')
  await p.getByLabel('예제 불러오기').selectOption({ label: '자율 배송' })
  await p.getByLabel('실행 배속').selectOption('4')
  await click('실행')
  await p
    .locator('.state8')
    .filter({ hasText: /종료|오류/ })
    .waitFor({ timeout: 50000 })
  assert.match(await log.innerText(), /배송 성공/)
  await click('API')
  await click('닫기')
  for (const width of [1024, 920, 800, 390, 320]) {
    await p.setViewportSize({ width, height: 820 })
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), width)
  }
  await click('코드 불러오기')
  const pyDownload = p.waitForEvent('download')
  await click('.py 다운로드')
  const file = await pyDownload
  assert.match(await readFile(await file.path(), 'utf8'), /path = iter/)
  await p
    .getByLabel('Python 파일 선택')
    .setInputFiles({ name: 'test.py', mimeType: 'text/plain', buffer: Buffer.from(source) })
  await p.getByRole('dialog').waitFor({ state: 'hidden' })
  assert.match(await editor.innerText(), /i = 10/)
  await click('실행')
  await click('초기화')
  assert.equal(await p.locator('iframe').count(), 0)
  await click('부품 설정')
  await click('Python 코딩')
  assert.equal(await tick(), 0)
  assert.deepEqual(errors, [])
  console.log(
    'V8 Python, controls, persistence, blocks, debugging, navigation and automated delivery passed',
  )
} finally {
  await browser.close()
}
