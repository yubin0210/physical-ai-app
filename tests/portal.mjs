import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
const url = process.argv[2] || pathToFileURL('dist/RoboLab.html').href
const browser = await chromium.launch({ args: ['--disable-webgl'] })
async function verify(pageWidth) {
  const mobile = pageWidth < 700
  const p = await browser.newPage({
    viewport: { width: pageWidth, height: mobile ? 820 : 870 },
    offline: url.startsWith('file:'),
  })
  p.setDefaultTimeout(12000)
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (e) => {
    if (e.type() === 'error') errors.push(e.text().slice(0, 150))
  })
  const btn = (name) => p.getByRole('button', { name, exact: true })
  const click = (name) => btn(name).click()
  const state = () => p.evaluate(() => JSON.parse(localStorage.getItem('robolab-v10')))
  const db = () => p.evaluate(() => JSON.parse(localStorage.getItem('robolab.projects.v1')))
  const fit = async () =>
    assert.equal(
      await p.evaluate(() => document.documentElement.scrollWidth),
      p.viewportSize().width,
    )
  if (!mobile)
    await p.addInitScript(() =>
      localStorage.setItem(
        'robolab-v6',
        JSON.stringify({
          page: 'home',
          mode: 'research',
          done: [0, 2],
          robot: { name: '제로', suit: 2, part: 0 },
          sound: false,
        }),
      ),
    )
  await p.goto(url)
  await p.locator('.hero7').waitFor()
  await fit()
  if (!mobile) {
    await click('이어서 실습하기')
    await p.locator('.result-line').first().waitFor()
    assert.equal((await state()).robot.name, '제로')
    assert.equal(await p.locator('.xp').innerText(), '200 XP')
    await click('홈')
  }
  await click('3D로 보기')
  const canvas = p.locator('.live7 canvas')
  const image = () => canvas.evaluate((c) => c.toDataURL().slice(-90000))
  const before = await image()
  await canvas.press('ArrowLeft')
  assert.notEqual(before, await image())
  await click('시점 복원')
  assert.equal(before, await image())
  await click('분해 보기')
  assert.notEqual(before, await image())
  await click('원래 보기')
  await click(mobile ? '무료로 시작하기' : '학습')
  await click('다음 실습 시작')
  await p.locator('.part-row').last().click()
  await click('내 연구실')
  await p.locator('.metrics7').waitFor()
  assert.deepEqual((await state()).lessons, ['sensor'])
  assert.match(await p.locator('.metrics7').innerText(), mobile ? /1 \/ 12/ : /3 \/ 12/)
  const input = p.getByLabel('프로젝트 검색')
  await input.fill('햇살')
  assert.equal(await p.locator('.file7').count(), 1)
  await click('햇살 배송소 설계 복사')
  await p.getByRole('status').waitFor()
  assert.equal((await db()).active, 3)
  await p.locator('.file7 [title="이름 변경"]').first().click()
  await p.getByLabel('새 프로젝트 이름').fill('실험 01')
  await click('변경 사항 저장')
  await p.getByText('프로젝트 이름을 변경했습니다.').waitFor()
  assert.equal((await db()).projects[3].world.name, '실험 01')
  const download = p.waitForEvent('download')
  await p.locator('.file7').first().locator('[title="프로젝트 저장"]').click()
  const json = JSON.parse(await readFile(await (await download).path(), 'utf8'))
  assert.equal(json.world.name, (await db()).projects[3].world.name)
  await p.locator('.file7').first().getByText('기록 0개').click()
  await p.locator('.ledger').waitFor()
  await click('두 방식 동시 실험')
  await click('내 연구실')
  await p.reload()
  await p.locator('.metrics7').waitFor()
  assert.match(await p.locator('.metrics7').innerText(), /2개/)
  assert.equal((await db()).projects[0].runs.length, 0)
  await click('이어서 실습하기')
  await p.locator('.ledger button').first().waitFor()
  await p.locator('.nav7').getByText('플레이').click()
  await fit()
  assert.equal(await p.locator('.play-grid7 button').count(), 6)
  await p.locator('.challenge7 button').click()
  await p.locator('.robolab:is([data-page="mission"],[data-page="lab"])').waitFor()
  await click('내 연구실')
  p.once('dialog', (d) => d.dismiss())
  await click('실험 01 삭제')
  assert.equal((await db()).projects.length, 4)
  p.once('dialog', (d) => d.accept())
  await click('실험 01 삭제')
  await p.getByText('프로젝트를 삭제했습니다.').waitFor()
  assert.equal((await db()).projects.length, 3)
  assert.equal((await db()).active, 0)
  await click('홈')
  if (mobile)
    for (const width of [320, 360, 375, 430, 640, 701, 834, 902, 1024, 1161, 1360]) {
      await p.setViewportSize({ width, height: 800 })
      await fit()
    }
  assert.deepEqual(errors, [])
  console.log('Portal', pageWidth, '3D, learning, V6 progress, challenge and project flow passed')
  await p.close()
}
try {
  await verify(390)
  await verify(1366)
} finally {
  await browser.close()
}
