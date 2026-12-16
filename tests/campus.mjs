import { chromium } from 'playwright'
import { execFileSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
const url = process.argv[2] || pathToFileURL('dist/RoboLab.html').href
async function test(mobile) {
  const dir = mkdtempSync(join(tmpdir(), 'robolab-'))
  const b = await chromium.launch({
    args: [mobile ? '--disable-webgl' : '--enable-unsafe-swiftshader'],
  })
  try {
    const p = await b.newPage({
      viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 800 },
      offline: url.startsWith('file:'),
    })
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    p.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text())
    })
    p.setDefaultTimeout(45000)
    const click = (name) => p.getByRole('button', { name, exact: true }).click()
    const load = () => p.evaluate(() => JSON.parse(localStorage.getItem('robolab.projects.v1')))
    const getFile = async (label, name) => {
      const wait = p.waitForEvent('download')
      await click(label)
      await (await wait).saveAs(join(dir, name))
    }
    await p.addInitScript(() =>
      localStorage.setItem(
        'robolab-v4',
        JSON.stringify({ done: [1, 3], page: 'ai', sound: false }),
      ),
    )
    await p.goto(url)
    await click('실습실')
    await click('캠퍼스')
    const canvas = p.locator('.vista')
    assert.equal(await canvas.getAttribute('data-renderer'), mobile ? 'cpu' : 'webgl')
    assert.equal(await p.locator('.xp').innerText(), '200 XP')
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), mobile ? 390 : 1280)
    if (mobile) {
      await click('배우기')
      await click('0개')
      await click('다음 문제')
      await click('줄어든다')
      await click('다음 문제')
      await click('27점')
      await click('배송 도전')
      assert.deepEqual((await load()).learned, [0, 1, 2])
      await click('오른쪽으로')
      await click('오른쪽으로')
      assert.match(await p.locator('.meters5').innerText(), /충돌\s*1회/)
      await click('처음부터')
      for (const symbol of 'URRUURRUURURRR')
        await p.keyboard.press({ U: 'ArrowUp', R: 'ArrowRight' }[symbol])
      await p.getByText('배송 성공!').waitFor()
      await click('닫기')
      assert.equal(await p.locator('.xp').innerText(), '300 XP')
      assert.equal((await load()).projects[0].runs[0].mode, 'manual')
    }
    await click('센서')
    await click('1× 속도')
    await click('자동 배송 시작')
    await click('일시정지')
    const paused = await p.locator('progress').getAttribute('value')
    await p.waitForTimeout(420)
    assert.equal(await p.locator('progress').getAttribute('value'), paused)
    await click('계속 주행')
    await p.getByText('배송 성공!').waitFor()
    await click('기록 비교')
    await click('두 방식 동시 실험')
    assert.deepEqual(
      (await load()).projects[0].runs.slice(0, 2).map((r) => r.cost),
      [257, 223],
    )
    await getFile('내보내기', 'delivery.json')
    await click('연구 가이드')
    await getFile('delivery.py', 'delivery.py')
    await click('닫기')
    execFileSync('python3', ['delivery.py', 'delivery.json', '-o', 'best.json'], { cwd: dir })
    const input = p.locator('input[type=file]')
    await input.setInputFiles({
      name: 'bad.json',
      mimeType: 'application/json',
      buffer: Buffer.from('{"format":"unknown"}'),
    })
    await p.getByRole('alert').waitFor()
    assert.equal((await load()).projects.length, 3)
    await input.setInputFiles(join(dir, 'best.json'))
    await p.locator('.ledger button').filter({ hasText: 'Python' }).click()
    await p.getByText('배송 성공!').waitFor()
    assert.match(await p.locator('dialog').innerText(), /217점/)
    await click('닫기')
    await p.reload()
    await click('맵 편집')
    await click('장애물 모두 지우기')
    const box = await canvas.boundingBox()
    await canvas.click({ position: { x: box.width * 0.39, y: box.height * 0.45 } })
    await p.getByLabel('프로젝트 이름').fill('배송 실습')
    await click('새 프로젝트로 저장')
    await p.getByText('배송 실습', { exact: true }).waitFor()
    const db = await load()
    assert.equal(db.projects[4].world.blocks.length, 1)
    assert.equal(db.projects[3].runs[0].cost, 217)
    assert.equal(db.projects[4].runs.length, 0)
    assert.equal(await p.locator('.xp').innerText(), mobile ? '300 XP' : '200 XP')
    if (mobile) {
      await click('로봇 설계')
      await click('조립하러 가기')
      await click('바퀴')
      await p.locator('.choices button').nth(1).click()
      await click('실습실')
      await click('캠퍼스')
      await click('로봇 설계')
      await click('새 설계로 복사')
      await p.waitForFunction(
        () => JSON.parse(localStorage.getItem('robolab.projects.v1')).active === 5,
      )
      assert.equal((await load()).projects[5].robot.wheel, 1)
      assert.equal((await load()).projects[4].robot.wheel, 0)
    }
    assert.deepEqual(errors, [])
    console.log(
      mobile ? 'CPU mobile' : 'WebGL desktop',
      'V7 offline export, Python, replay, edit, migration passed',
    )
  } finally {
    await b.close()
    rmSync(dir, { recursive: true, force: true })
  }
}
await Promise.all([test(true), test(false)])
