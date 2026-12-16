import { chromium } from 'playwright'
import { readFile, writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
const url = process.argv[2] || pathToFileURL('dist/RoboLab.html').href
const browser = await chromium.launch({ args: ['--disable-webgl'] })
const p = await browser.newPage({
  viewport: { width: 1440, height: 980 },
  offline: url.startsWith('file:'),
})
const errors = []
p.setDefaultTimeout(14000)
p.on('pageerror', (e) => errors.push(e.message))
p.on('console', (e) => {
  if (e.type() === 'error') errors.push(e.text().slice(0, 180))
})
p.on('dialog', (d) => d.accept())
const click = (name) => p.getByRole('button', { name, exact: true }).click()
async function get(name) {
  const event = p.waitForEvent('download')
  await click(name)
  return readFile(await (await event).path(), 'utf8')
}
const py = async (s) => {
  await p.locator('.cm-content').click()
  await p.keyboard.press('ControlOrMeta+a')
  await p.keyboard.insertText(s)
}
const widths = async () => {
  for (const width of [1100, 980, 816, 768, 425, 360, 320, 1440]) {
    await p.setViewportSize({ width, height: 980 })
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), width)
  }
}
try {
  await p.goto(url)
  await click('AI 훈련')
  await click('Python AI 연구실')
  await widths()
  await click('연속 제어')
  await widths()
  await p.getByText('PyTorch MLP').waitFor()
  console.log(await p.locator('.rows14').innerText())
  await click('외부 학습')
  const evt = p.waitForEvent('download')
  await p.getByText('학습 키트 ZIP').click()
  const zip = await readFile(await (await evt).path())
  assert.deepEqual(zip, await readFile('src/control/kit.zip'))
  const rig = await get('로봇·지도 JSON')
  assert.equal(JSON.parse(rig).format, 'robolab.rig.v1')
  if (process.env.SAVE14) await writeFile('/tmp/rig14.json', rig)
  const model = JSON.parse(await get('현재 모델 저장'))
  await click('닫기')
  const csv = await get('주행 CSV')
  assert.match(csv, /command_deg_s/)
  assert.equal(csv.trim().split('\n').length, 210)
  await click('회전 속도')
  await p.getByLabel('그래프 시간 이동').fill('101')
  await p.locator('.legend14 b').filter({ hasText: '10.1 s' }).waitFor()
  await p.getByText('기준 제어기', { exact: true }).click()
  await click('속도')
  await click('Python 실행')
  await click('실행 중지')
  await click('Python 실행')
  await p.locator('.rows14 button:last-child[aria-pressed=true],[role=alert]').first().waitFor()
  console.log(await p.locator('.console13').innerText(), await p.locator('.rows14').innerText())
  assert.match(await p.locator('.rows14 button:last-child').innerText(), /배송 성공/)
  await p.getByLabel('그래프 시간 이동').fill('106')
  if (process.env.SAVE14) {
    await p.waitForTimeout(300)
    await p.screenshot({ path: 'docs/v14/studio.png', fullPage: true })
  }
  await py('def control(obs, memory):\n    return float("nan"), 0')
  await click('Python 실행')
  await p.getByRole('alert').waitFor()
  assert.match(await p.getByRole('alert').innerText(), /유한한/)
  await click('예제 복원')
  const upload = async (net) =>
    p
      .locator('.control14 input[type=file]')
      .setInputFiles({
        name: 'model.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(net)),
      })
  await upload({})
  await p.getByRole('alert').waitFor()
  await upload({ ...model, name: '가져온 신경망' })
  await p.getByText('가져온 신경망', { exact: true }).waitFor()
  assert.equal(await get('주행 CSV'), csv)
  await click('Python AI 연구실')
  await click('연속 제어')
  await p.getByText('가져온 신경망', { exact: true }).waitFor()
  await click('외부 학습')
  await click('기본 모델 복원')
  await p.getByText('PyTorch MLP', { exact: true }).waitFor()
  assert.deepEqual(errors, [])
  console.log('Continuous control OK')
} finally {
  await browser.close()
}
