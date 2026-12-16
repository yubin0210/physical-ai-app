// Run the bundled Python examples through the same browser runtime as learners.
// node research/python-policy.mjs > pairs.csv
import { chromium } from 'playwright'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
const url = process.argv[2] || pathToFileURL('dist/RoboLab.html').href
const browser = await chromium.launch({ args: ['--disable-webgl'] })
try {
  const p = await browser.newPage({ offline: url.startsWith('file:') })
  const click = (name) => p.getByRole('button', { name, exact: true }).click()
  const file = async (name) => {
    const event = p.waitForEvent('download')
    await click(name)
    return readFile(await (await event).path(), 'utf8')
  }
  await p.goto(url)
  await click('AI 훈련')
  await click('Python AI 연구실')
  await click('학습 및 평가')
  await p.locator('.compare13').waitFor()
  const original = JSON.parse(await file('JSON'))
  await click('모델 저장')
  await p.getByLabel('Python 모델 이름').fill('기본 모델')
  await click('저장')
  await p.getByLabel('알고리즘 예제').selectOption('3')
  for (let i = 0; i < 10; i++) {
    await click('실험 설정')
    await p.getByLabel('비교 대상').selectOption({ label: 'Python · 기본 모델' })
    await p.getByLabel('평가 시드').fill(String(2026 + i))
    await click('완료')
    await click(i ? '저장 모델 평가' : '학습 및 평가')
    await p.locator('.compare13').waitFor()
    assert.deepEqual(JSON.parse(await file('JSON')).model, original.model)
    const csv = (await file('CSV')).trim().split('\r\n')
    if (i === 0) console.log(csv[0])
    const rows = csv.slice(1).filter((row) => row.includes(',test,'))
    assert.equal(rows.length, 16)
    console.log(rows.join('\r\n'))
    console.error('test seed', 2026 + i)
  }
} finally {
  await browser.close()
}
