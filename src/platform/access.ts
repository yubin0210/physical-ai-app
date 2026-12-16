// The web preview is local and never grants paid credentials.
export const plans = [
  { id: 'free', name: 'Free', price: 0, description: '기본 조립, 입문 미션, Python 코딩' },
  { id: 'explorer', name: 'Explorer', price: 4900, description: '추가 배송 지도와 고급 부품' },
  { id: 'creator', name: 'Creator', price: 9900, description: '맵 편집, 강화학습과 모방학습' },
  {
    id: 'research',
    name: 'Research',
    price: 29900,
    description: '외부 Python 연동과 실험 데이터 내보내기',
  },
  {
    id: 'education',
    name: 'Education',
    price: null,
    description: '학교와 학원용 수업 관리 · 출시 준비 중',
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    price: null,
    description: '기업용 맞춤 시뮬레이션 · 출시 준비 중',
  },
] as const
export type Tier = (typeof plans)[number]['id'] | 'preview'
export const required = {
  extraWorld: 1,
  advancedPart: 1,
  editor: 2,
  training: 2,
  python: 3,
  export: 3,
} as const
export type Feature = keyof typeof required
export function allowed(tier: Tier, feature: Feature) {
  return tier === 'preview' || plans.findIndex((p) => p.id === tier) >= required[feature]
}
export type RequestAccess = (feature: Feature) => boolean
