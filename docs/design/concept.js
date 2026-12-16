import './style.css'
import { studio } from './model'
import { plan } from '../../src/platform/delivery'
import project from '../../research/example.json'
import plans from './plans.json'
const $ = (s) => document.querySelector(s)
const model = studio($('canvas'))
const icons = {
  guide: 'M4 5Q8 3 12 6Q16 3 20 5V19Q16 17 12 20Q8 17 4 19ZM12 6V20',
  make: 'M3 7H8M12 7H21M3 17H14M18 17H21M8 7a2 2 0 1 0 4 0a2 2 0 1 0-4 0M14 17a2 2 0 1 0 4 0a2 2 0 1 0-4 0',
  data: 'M4 3V20H21M8 16V11M13 16V5M18 16V8',
  reset: 'M4 10a8 8 0 1 1 1 7M4 4V10H10',
  split: 'M2 8L12 3 22 8 12 13ZM2 12L12 17 22 12M2 16L12 21 22 16',
  tick: 'M5 12L10 17 20 6',
  go: 'M3 12H21M14 5L21 12 14 19',
  cam: 'M3 6H21V18H3ZM9 12a3 3 0 1 0 6 0a3 3 0 1 0-6 0',
  eyes: 'M5 7V11M19 7V11M9 15Q12 18 15 15',
}
const icon = (id) =>
  '<svg width="20" height="20" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.9" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' +
  icons[id] +
  '"/></svg>'
const modes = ['가이드', '설계', '연구']
let m = 1,
  friendly = false,
  split = false,
  pinned = false,
  answered = false
const names = ['근접 센서', '거리 센서', '장거리 라이다']
const distances = [1, 2, 4]
const robot = project.robot
const experiment = (sensor) => plan({ ...project, robot: { ...robot, sensor } }, 'sensor').run
$('nav').innerHTML = modes
  .map((v, i) => '<button>' + icon(['guide', 'make', 'data'][i]) + v + '</button>')
  .join('')
$('#face').innerHTML = ['표정', '렌즈']
  .map((l, i) => '<button>' + icon(i ? 'cam' : 'eyes') + l + '</button>')
  .join('')
$('#reset').innerHTML = icon('reset')
$('#reset').onclick = () => model.reset()
$('#pricing').onclick = () => $('dialog').showModal()
$('#plans').innerHTML = plans
  .map(
    (v) =>
      '<div><b>' +
      v.name +
      '</b><strong>' +
      (v.krw === null
        ? '별도 계약'
        : v.krw === 0
          ? '무료'
          : v.krw.toLocaleString('ko-KR') + '원 / 월') +
      '</strong><span>' +
      v.benefit +
      '</span></div>',
  )
  .join('')
function show() {
  document.body.dataset.mode = m
  document.querySelectorAll('nav button').forEach((b, i) => {
    b.setAttribute('aria-pressed', i === m)
    b.onclick = () => {
      m = i
      if (!pinned) friendly = m === 0
      show()
    }
  })
  document.querySelectorAll('#face button').forEach((b, i) => {
    b.setAttribute('aria-pressed', friendly === (i === 0))
    b.onclick = () => {
      friendly = i === 0
      pinned = true
      show()
    }
  })
  $('#split').innerHTML = icon('split') + (split ? '조립 보기' : '분해 보기')
  $('#split').onclick = () => {
    split = !split
    show()
  }
  $('#mode').textContent = ['로비 · 센서 알아보기', 'R–01   /   모듈 조립', 'R–01   /   실험 모델'][
    m
  ]
  model.update(friendly, split, robot.sensor)
  const s = robot.sensor
  const metrics = experiment(s)
  const items = names
    .map(
      (name, i) =>
        '<button class="choice" data-item="' +
        i +
        '" aria-pressed="' +
        (s === i) +
        '"><span class="wave"><svg viewBox="0 0 42 42" width="36" height="36"><circle r="3" cx="9" cy="21" fill="currentColor"/>' +
        Array.from(
          { length: i + 1 },
          (_, j) =>
            '<path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" d="M' +
            (14 + j * 5) +
            ' ' +
            (14 - j * 4) +
            'q' +
            (6 + j * 4) +
            ' ' +
            (7 + j * 4) +
            ' 0 ' +
            (14 + j * 8) +
            '"/>',
        ).join('') +
        '</svg></span><span>' +
        name +
        '<small>최대 ' +
        distances[i] +
        '칸 감지</small></span>' +
        (s === i ? icon('tick') : '') +
        '</button>',
    )
    .join('')
  const head = ['어디까지 보일까?', '센서 선택', '탐색 비용 비교'][m]
  const intro = [
    '로비가 멀리 있는 벽을 찾고 싶어 해요. 네 칸 앞을 볼 수 있는 부품을 골라 주세요.',
    '센서를 교체하고 같은 배송 경로에서 이동과 회전 비용이 어떻게 달라지는지 확인하세요.',
    '같은 지도에서 센서만 바꾼 세 번의 주행입니다. 총비용이 낮을수록 효율적입니다.',
  ][m]
  const note =
    m === 0
      ? answered
        ? s === 2
          ? '맞았어요! 네 칸 안에 벽이 있으면 그 뒤는 보이지 않아요.'
          : '이 센서는 ' + distances[s] + '칸까지 볼 수 있어요. 더 멀리 보는 센서를 찾아보세요.'
        : '파란색 부채꼴이 많을수록 더 멀리 볼 수 있어요.'
      : m === 1
        ? '<div class="stats"><div>이동<b>' +
          metrics.actions.length +
          '칸</b></div><div>회전<b>' +
          metrics.turns +
          '회</b></div><div>총비용<b>' +
          metrics.cost +
          '점</b></div></div>'
        : '세 경로가 같아도 장거리 센서를 쓰면 이동 한 칸당 비용이 2점 늘어납니다. 이 지도에서는 근접 센서가 32점을 아꼈습니다.'
  const rows = names
    .map((v, i) => {
      const r = experiment(i)
      return (
        '<button class="outcome" data-item="' +
        i +
        '" aria-pressed="' +
        (s === i) +
        '"><span>' +
        v +
        '<small>' +
        r.actions.length +
        '칸 · ' +
        r.turns +
        '회 회전</small></span><b>' +
        r.cost +
        '점</b><i style="width:' +
        r.cost / 3 +
        '%"></i></button>'
      )
    })
    .join('')
  $('article').innerHTML =
    '<div class="step">' +
    ['LEARN &nbsp; / &nbsp; 01', 'BUILD &nbsp; / &nbsp; 01', 'ANALYZE &nbsp; / &nbsp; 01'][m] +
    '</div><h2>' +
    head +
    '</h2><p>' +
    intro +
    '</p><div class="choices">' +
    (m === 2 ? rows : items) +
    '</div><div class="notice">' +
    note +
    '</div><button class="action">' +
    ['설계로 이어가기', '실험 결과 비교', '센서 설정으로'][m] +
    icon('go') +
    '</button>'
  document.querySelectorAll('[data-item]').forEach(
    (b) =>
      (b.onclick = () => {
        const i = +b.dataset.item
        robot.sensor = i
        answered = true
        show()
        $('[data-item="' + i + '"]').focus({ preventScroll: true })
      }),
  )
  $('.action').onclick = () => $('nav').children[m === 1 ? 2 : 1].click()
  $('#foot').textContent = [
    '가이드에서는 쉬운 질문과 바로 확인할 수 있는 힌트를 제공합니다.',
    '로봇을 드래그해 돌려 보세요. 선택한 센서는 화면을 바꿔도 유지됩니다.',
    '햇살 배송소 · 센서 탐색 · 기본 바퀴 · 밸런스 모터 · 출력 85% · 교육용 비용',
  ][m]
}
show()
