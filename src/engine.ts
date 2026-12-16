export type Action = 'walk' | 'jump'
export type Command = Action | 'ai'
export interface Block {
  cmd: Command
  count: number
}
export interface Mission {
  title: string
  goal: number
  obstacles: number[]
  objective: string
  guide: string
  hint: string
  concept: string
  lesson: string
  limit: number
  aiOnly?: boolean
}
export const missions: Mission[] = [
  {
    title: '로비의 첫걸음',
    goal: 4,
    obstacles: [],
    limit: 6,
    objective: '명령 블록으로 코인을 모두 모으고 깃발에 도착하세요.',
    guide: '‘앞으로’ 블록 하나로 한 칸씩 움직여요. 깃발까지 몇 칸이 필요할까요?',
    hint: '‘앞으로’가 총 4개 필요해요. 블록을 추가하고 실행해 보세요!',
    concept: '순차 제어',
    lesson:
      '로봇은 명령을 위에서부터 차례대로 실행해요. 미리 정한 순서대로만 움직이면 길이 바뀌어도 스스로 계획을 고칠 수 없어요.',
  },
  {
    title: '상자를 뛰어넘어!',
    goal: 5,
    obstacles: [2],
    limit: 6,
    objective: '나무 상자와 부딪히지 않고 모든 코인을 모으세요.',
    guide: '점프하면 두 칸을 이동해요. 상자 바로 앞에서 도약해야 안전하게 착지할 수 있어요.',
    hint: '한 칸 앞으로 가서 점프한 뒤, 두 칸 더 걸으면 깃발에 도착해요.',
    concept: '동작 계획',
    lesson:
      '로봇의 동작에는 이동 거리와 착지 위치 같은 제약이 있어요. 경로를 정할 때는 장애물을 넘은 다음 어디에 닿을지도 계산해야 해요.',
  },
  {
    title: '반복의 힘',
    goal: 6,
    obstacles: [4],
    limit: 3,
    objective: '실행 순서 세 줄 이내로 코인을 모두 모으고 도착하세요.',
    guide:
      '‘반복’을 누르면 마지막 명령의 횟수가 늘어나요. 한 줄에서 같은 동작을 여러 번 실행할 수 있죠.',
    hint: '‘앞으로’를 3번 반복하고 점프한 다음, 한 칸 더 움직여 보세요.',
    concept: '반복 제어',
    lesson:
      '같은 동작을 여러 번 수행할 때 반복을 쓰면 프로그램이 짧아져요. 다만 정해진 횟수만큼 움직이는 동안 환경이 바뀔 수도 있어요.',
  },
  {
    title: '센서를 켜 봐',
    goal: 6,
    obstacles: [1, 4],
    limit: 1,
    aiOnly: true,
    objective: 'AI 판단 한 줄로 길을 읽고 모든 코인을 모으세요.',
    guide: '‘AI 판단’은 매번 앞 칸의 높이를 읽고 동작을 골라요. 반복해서 깃발까지 가 볼까요?',
    hint: '‘AI 판단’을 추가하고 4회로 설정하세요. 상자에서 걷는다면 AI 훈련소에서 점프를 가르쳐 주세요.',
    concept: '피드백 제어',
    lesson:
      '센서로 주변을 읽고, 읽은 값으로 행동을 고른 뒤, 움직여서 다시 측정해요. 이 과정을 반복하면 위치마다 다른 행동을 선택할 수 있어요.',
  },
  {
    title: '낯선 구덩이',
    goal: 7,
    obstacles: [-2, 5],
    limit: 1,
    aiOnly: true,
    objective: 'AI 훈련소에서 구덩이 대처법을 가르친 뒤 완주하세요.',
    guide:
      '로봇이 처음 보는 지형이에요. AI 훈련소에서 높이가 음수일 때 어떤 행동을 해야 하는지 알려 주세요.',
    hint: '훈련소에서 구덩이를 ‘점프’로 학습시키고 ‘AI 판단’을 5번 반복하세요.',
    concept: '모방 학습',
    lesson:
      '사람이 예시로 보여 준 센서 값과 행동을 짝지어 저장해요. 로봇은 새 측정값과 가장 가까운 예시의 행동을 따라 해요. 예시가 빠지면 엉뚱한 행동을 할 수 있어요.',
  },
  {
    title: '자율주행 테스트',
    goal: 8,
    obstacles: [1, -4, 7],
    limit: 1,
    aiOnly: true,
    objective: '매번 달라지는 코스를 AI 판단 한 줄로 통과하세요.',
    guide: '출발할 때마다 길이 달라져요. 로봇이 세 가지 지형을 모두 구분하는지 확인해 보세요.',
    hint: '평지는 앞으로, 상자와 구덩이는 점프로 학습시킨 뒤 AI 판단을 5번 이상 반복하세요.',
    concept: '일반화',
    lesson:
      '학습한 데이터에 없던 높이와 새로운 배치에서도 목표를 달성할 수 있는지 시험해요. 실제 로봇에서는 조명, 마찰, 센서 오차도 다르게 해서 검증해요.',
  },
]
export type Terrain = 'flat' | 'crate' | 'pit'
export type Model = Record<Terrain, Action | null>
export const samples: Record<Terrain, number> = { flat: 0, crate: 30, pit: -30 }
export const initialModel: Model = { flat: 'walk', crate: 'jump', pit: null }
export function terrain(m: Mission, x: number): Terrain {
  return m.obstacles.includes(x) ? 'crate' : m.obstacles.includes(-x) ? 'pit' : 'flat'
}
export const coins = (m: Mission) =>
  Array.from({ length: m.goal - 1 }, (_, i) => i + 1).filter((x) => terrain(m, x) === 'flat')
export function height(m: Mission, x: number) {
  const base = samples[terrain(m, x)]
  return m === missions[0] || !base ? base : base + (((x * 7 + m.goal) % 11) - 5)
}
export function predict(model: Model, value: number) {
  const labeled = (Object.keys(samples) as Terrain[]).filter((t) => model[t])
  return labeled.sort((a, b) => Math.abs(samples[a] - value) - Math.abs(samples[b] - value))[0]
}
export function randomCourse(previous: Mission, random = Math.random): Mission {
  const layouts = [
    [1, -3, 6],
    [-1, 4, -6],
    [2, -4, 7],
    [-2, 5, 7],
    [1, -4, 7],
    [-2, 4, -7],
  ].filter((o) => String(o) !== String(previous.obstacles))
  return { ...missions[5], obstacles: layouts[Math.floor(random() * layouts.length)] }
}
export function step(m: Mission, x: number, cmd: Command, model: Model) {
  const reading = height(m, x + 1)
  const action = cmd === 'ai' ? model[predict(model, reading)] : cmd
  if (!action) throw new Error('학습 예시가 필요해요.')
  const target = x + (action === 'walk' ? 1 : 2)
  const tile = terrain(m, target)
  const error =
    target > m.goal
      ? '깃발을 지나쳤어요. 마지막 동작을 한 칸 이동으로 바꿔 보세요.'
      : tile === 'crate'
        ? '상자에 부딪혔어요! 상자 바로 앞에서 점프해 보세요.'
        : tile === 'pit'
          ? '구덩이에 빠졌어요! AI 훈련소에서 구덩이를 만나면 점프하도록 가르쳐 보세요.'
          : null
  return { action, target, error, reading }
}
