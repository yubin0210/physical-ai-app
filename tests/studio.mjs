import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
const url = process.argv[2] || pathToFileURL('dist/RoboLab.html').href
const errors = []
async function check(gpu) {
  const browser = await chromium.launch({
    args: gpu ? ['--enable-unsafe-swiftshader'] : ['--disable-webgl'],
  })
  try {
    const p = await browser.newPage({
      viewport: gpu ? { width: 1100, height: 750 } : { width: 390, height: 844 },
      offline: url.startsWith('file:'),
    })
    p.on('pageerror', (e) => errors.push(e))
    p.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text())
    })
    p.setDefaultTimeout(22000)
    const click = (name) => p.getByRole('button', { name, exact: true }).click()
    const xp = async (expected) =>
      assert.equal(await p.locator('.xp').innerText(), expected + ' XP')
    const result = async (success) => {
      await p.locator('dialog .trace').waitFor()
      const title = await p.locator('dialog h2').innerText()
      assert.equal(title.includes('목표 지점에 정지'), success, title)
      console.log(gpu ? 'WebGL' : 'CPU', title)
    }
    await p.addInitScript(() =>
      localStorage.setItem(
        'robolab-v2',
        JSON.stringify({
          page: 'map',
          done: [1],
          robot: { name: '루미', suit: 1, part: 1 },
          sound: false,
        }),
      ),
    )
    await p.goto(url)
    await xp(100)
    await click('실습실')
    await click('3D 스튜디오')
    const canvas = p.locator('.vista')
    assert.equal(await canvas.getAttribute('data-renderer'), gpu ? 'webgl' : 'cpu')
    const rect = await canvas.boundingBox()
    await p.mouse.move(100, rect.y + 150)
    await p.mouse.down()
    await p.mouse.move(230, rect.y + 180, { steps: 4 })
    await p.mouse.up()
    await click('시점 초기화')
    await click('분해 보기')
    await click('모터')
    await p.locator('.choices button').nth(2).click()
    await p.locator('.choices button').nth(0).click()
    await click('조립 보기')
    await click('주행 시작')
    await click('시점 전환')
    await click('일시정지')
    await click('계속 주행')
    await result(true)
    await xp(200)
    await click('다시 조립')
    await p.reload()
    await click('주행 기록')
    await p.locator('.runs button').first().click()
    await click('다음 코스')
    await click('주행 시작')
    await result(false)
    await p.locator('dialog').getByText('자동 튜닝').click()
    await click('자동 주행에 적용')
    await click('주행 시작')
    await result(true)
    assert.equal(await p.locator('.trace polyline').count(), 2)
    await xp(300)
    await click('다음 코스')
    await click('자동 튜닝')
    await click('자동 주행에 적용')
    await click('주행 시작')
    await result(true)
    await xp(400)
    await click('재주행')
    await result(true)
    await xp(400)
    await click('다시 조립')
    await click('수동')
    await click('주행 시작')
    await p.keyboard.down('ArrowUp')
    await p.waitForTimeout(1000)
    await p.keyboard.up('ArrowUp')
    await p.keyboard.down('ArrowDown')
    await result(false)
    await p.keyboard.up('ArrowDown')
    await click('다시 조립')
    await p.reload()
    await xp(400)
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), gpu ? 1100 : 390)
    console.log(
      gpu ? 'WebGL' : 'CPU',
      'migration, customization, all 3 courses, tuning, record, XP and manual control passed',
    )
  } finally {
    await browser.close()
  }
}
await Promise.all([check(false), check(true)])
assert.deepEqual(errors, [])
