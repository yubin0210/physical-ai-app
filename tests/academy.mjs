import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
const url = process.argv[2] || pathToFileURL('dist/RoboLab.html').href
async function verify(mobile) {
  const browser = await chromium.launch({
    args: [mobile ? '--disable-webgl' : '--enable-unsafe-swiftshader'],
  })
  const errors = []
  try {
    const p = await browser.newPage({
      viewport: mobile ? { width: 390, height: 844 } : { width: 1320, height: 840 },
      offline: url.startsWith('file:'),
    })
    p.setDefaultTimeout(40000)
    p.on('pageerror', (e) => errors.push(e))
    p.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text())
    })
    const click = (name) => p.getByRole('button', { name, exact: true }).click()
    const state = () => p.evaluate(() => JSON.parse(localStorage.getItem('robolab-v10')).ai)
    const result = async () => {
      await p.locator('dialog .ai-score').first().waitFor()
      console.log(mobile ? 'mobile' : 'desktop', await p.locator('dialog h2').innerText())
    }
    await p.addInitScript(() =>
      localStorage.setItem(
        'robolab-v3',
        JSON.stringify({
          sound: false,
          page: 'studio',
          studio: {
            id: 0,
            medals: [1],
            build: { wheel: 0, sensor: 0, power: 85, motor: 0 },
            manual: false,
            history: {},
          },
          done: [2],
        }),
      ),
    )
    await p.goto(url)
    await click('실습실')
    await click('AI 드라이브')
    assert.equal(await p.locator('.xp').innerText(), '200 XP')
    assert.equal(await p.locator('.vista').getAttribute('data-renderer'), mobile ? 'cpu' : 'webgl')
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), mobile ? 390 : 1320)
    for (const view of ['RGB', '깊이', 'LiDAR', '3D']) {
      await click(view)
      await p.waitForTimeout(250)
      if (view === 'LiDAR')
        await p.waitForFunction(() => {
          const c = document.querySelector('canvas.perception')
          return c
            .getContext('2d')
            .getImageData(0, 0, c.width, c.height)
            .data.some((v) => v)
        })
    }
    if (mobile) {
      await click('직접 운전하기')
      const hold = async (name) => {
        const r = await p.getByRole('button', { name, exact: true }).boundingBox()
        await p.mouse.move(r.x + r.width / 2, r.y + r.height / 2)
        await p.mouse.down()
      }
      await hold('가속')
      await p.waitForFunction(() => Number(document.querySelector('.meter progress')?.value) > 21)
      await p.mouse.up()
      await hold('제동')
      await result()
      await p.mouse.up()
      await click('이 시범으로 배우기')
      await p.waitForFunction(
        () => JSON.parse(localStorage.getItem('robolab-v10')).ai.driver.source === '내 시범',
      )
      assert.ok((await state()).driver.policy.gap > 1)
    } else await click('예시 시범으로 배우기')
    await click('훈련 시작하기')
    await click('일시정지')
    const before = await p.locator('.session').innerText()
    await p.waitForTimeout(400)
    assert.equal(await p.locator('.session').innerText(), before)
    await click('계속하기')
    await click('12× 속도')
    await result()
    assert.equal((await state()).driver.history.length, 12)
    assert.equal((await state()).archive.length, 2)
    assert.ok((await p.locator('.ai-score').last().innerText()).includes('목표 지점에 정지'))
    if (mobile) {
      await click('전후 비교 주행')
      await result()
      assert.equal(await p.locator('.ai-score').count(), 2)
      await click('닫기')
      await click('대결 시작하기')
      await p.keyboard.down('ArrowUp')
      await p.waitForFunction(() => {
        const i = document.querySelector('.brake-zone i')
        return i && parseFloat(i.style.left) >= 44
      })
      await p.keyboard.down('ArrowDown')
      await result()
      await p.keyboard.up('ArrowDown')
      await p.keyboard.up('ArrowUp')
      assert.match(await p.locator('.ai-score').first().innerText(), /목표 지점에 정지/)
    } else await click('닫기')
    await p.reload()
    await p.locator('.robolab[data-page=ai]').waitFor()
    assert.equal(await p.locator('.nav7 [aria-current]').innerText(), '플레이')
    await click('이전 코스')
    await click('AI 주행 보기')
    await click('깊이')
    await result()
    assert.match(await p.locator('.ai-score').innerText(), /목표 지점에 정지/)
    await click('닫기')
    await click('모델 보관함')
    assert.equal(await p.locator('.benchmark button').count(), 3)
    await p.locator('.runs button').nth(1).click()
    await p.waitForFunction(() =>
      JSON.parse(localStorage.getItem('robolab-v10')).ai.driver.source.includes('시범'),
    )
    assert.equal((await state()).id, 2)
    assert.deepEqual(errors, [])
    console.log('V4 passed', mobile ? 'mobile' : 'desktop')
  } finally {
    await browser.close()
  }
}
await Promise.all([verify(false), verify(true)])
