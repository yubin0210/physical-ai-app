import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
const browser = await chromium.launch()
const errors = []
const url = process.argv[2] || pathToFileURL('dist/RoboLab.html').href
async function check(width, height) {
  const p = await browser.newPage({ viewport: { width, height }, offline: url.startsWith('file:') })
  p.on('pageerror', (e) => errors.push(e))
  p.setDefaultTimeout(13000)
  const btn = (name) => p.getByRole('button', { name, exact: true })
  const click = async (name) => {
    if (['내 로봇', '월드맵', '강화학습'].includes(name)) await btn('실습실').click()
    await btn(name).click()
  }
  const see = async (text) => p.getByText(text, { exact: true }).first().waitFor()
  const xp = async (n) => assert.equal(await p.locator('.xp').innerText(), n + ' XP')
  const coin = async (n) => {
    const slider = p.getByRole('slider', { name: '코인 획득' })
    await slider.press('Home')
    for (let i = 0; i < n / 5; i++) await slider.press('ArrowRight')
  }
  const train = async () => {
    await click('16×')
    await p.locator('.lab-actions .primary').click()
    await see('훈련 완료')
  }
  const trial = async (pass = true) => {
    await click('주행 시험')
    await see(pass ? '시험 통과' : '다시 도전')
  }
  const fits = async () =>
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), width)
  await p.goto(url)
  await fits()
  await click('내 로봇')
  assert.equal(await btn('선셋 골드').isDisabled(), true)
  await p.getByLabel('이름').fill('나비')
  await click('민트 소다')
  await click('로봇 저장')
  await fits()
  await click('월드맵')
  await p.locator('.pin').nth(1).click()
  await see('센서와 모방 학습')
  await p.locator('.pin').nth(2).click()
  await p.locator('.route button').first().click()
  await fits()
  await click('강화학습 도움말')
  await click('닫기')
  await click('훈련 시작')
  await p.waitForFunction(
    () => document.querySelector('.report-top b').innerText.split(' ')[0] !== '0',
  )
  await click('일시정지')
  const stat = await p.locator('.report-top b').innerText()
  await p.reload()
  await see('훈련 재개')
  assert.equal(await p.locator('.report-top b').innerText(), stat)
  await train()
  await xp(0)
  await trial()
  await xp(100)
  await trial()
  await xp(100)
  await click('내 로봇')
  await click('선셋 골드')
  await click('거리 센서')
  await click('로봇 저장')
  await p.reload()
  assert.equal(await p.getByLabel('이름').inputValue(), '나비')
  assert.equal(await btn('거리 센서').getAttribute('aria-pressed'), 'true')
  await click('강화학습')
  await click('보물 수집가')
  await coin(50)
  await train()
  await trial()
  await xp(200)
  await click('다음 미션')
  await train()
  await trial(false)
  await xp(200)
  await coin(0)
  await train()
  await trial()
  await see('13번 이동 · 코인 0개 · 87점')
  await xp(300)
  await fits()
  await click('비교')
  await see('조건 미달')
  await see('13번')
  await click('닫기')
  await p.locator('.insight button').last().click()
  await see('3 / 9')
  await click('내 로봇')
  await click('경로 프로젝터')
  await click('로봇 저장')
  await p.reload()
  assert.equal(await btn('경로 프로젝터').getAttribute('aria-pressed'), 'true')
  console.log(
    width,
    'world selection, customization, 3 RL missions, retraining, pause/reload, XP passed',
  )
  await p.close()
}
try {
  await Promise.all([check(1280, 720), check(390, 844)])
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
