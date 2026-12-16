export const suits = [
  { name: '폴라 화이트', xp: 0, colors: ['#fffef6', '#c9e1f6', '#6794c5'] },
  { name: '민트 소다', xp: 0, colors: ['#bdffe4', '#4deec1', '#21a698'] },
  { name: '딸기 우유', xp: 0, colors: ['#fff1ef', '#ff99b2', '#d65380'] },
  { name: '선셋 골드', xp: 100, colors: ['#fff6a2', '#ffbf30', '#ec701d'] },
  { name: '코스믹 퍼플', xp: 300, colors: ['#e9dcff', '#ad8aff', '#6742bc'] },
  { name: '미드나잇', xp: 600, colors: ['#aac8ff', '#485989', '#1b2350'] },
]
export const parts = [
  {
    name: '기본 모듈',
    xp: 0,
    description: '네 방향을 자유롭게 탐색해요. 벽에 부딪히면서 충돌 비용을 배워요.',
  },
  {
    name: '거리 센서',
    xp: 100,
    description: '강화학습 훈련과 주행 시험에서 벽이 있는 방향을 미리 제외해요.',
  },
  {
    name: '경로 프로젝터',
    xp: 200,
    description: '강화학습 실험실에서 현재 학습한 경로를 시험하기 전에 미리 보여 줘요.',
  },
]
export const starter = { name: '로비', suit: 0, part: 0 }
export type Robot = typeof starter
