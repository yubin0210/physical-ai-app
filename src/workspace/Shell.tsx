import {
  CodeXml,
  PenTool,
  LayoutGrid,
  UserRound,
  Check,
  Settings,
  Sun,
  Moon,
  SunMoon,
  Volume2,
  VolumeX,
  MapPinned,
  BrainCircuit,
  Box,
  Map,
  Gamepad2,
  FlaskConical,
  Bot,
  ChevronRight,
} from 'lucide-react'
import { ProgressBadge } from '../Hub'
import { plans, type Tier, type Feature, required } from '../platform/access'
import type { Mode } from './Workbench'
export const tools = [
  { id: 'campus', title: '캠퍼스', Icon: MapPinned, note: '직접 배송하고 나만의 지도 만들기' },
  { id: 'ai', title: 'AI 드라이브', Icon: BrainCircuit, note: '시범 주행과 AI 훈련, 대결' },
  { id: 'studio', title: '3D 스튜디오', Icon: Box, note: '부품 조립과 경사로 주행' },
  { id: 'map', title: '월드맵', Icon: Map, note: '픽셀 월드와 미션 탐색' },
  { id: 'mission', title: '미션 플레이', Icon: Gamepad2, note: '블록을 연결해 로봇 움직이기' },
  { id: 'lab', title: '강화학습', Icon: FlaskConical, note: '보상 설계와 경로 학습' },
  { id: 'garage', title: '내 로봇', Icon: Bot, note: '이름, 도색, 성장 기록' },
  {
    id: 'code',
    title: '프로그래밍 스튜디오',
    Icon: CodeXml,
    note: 'Python과 블록으로 로버 제어하기',
  },
  { id: 'builder', title: '로봇 설계', Icon: PenTool, note: '차체와 바퀴 배치, 센서 위치 설계' },
  {
    id: 'training',
    title: 'AI 훈련 스튜디오',
    Icon: BrainCircuit,
    note: '내 로봇의 강화학습, 모방학습과 성능 비교',
  },
] as const
export type Tool = (typeof tools)[number]['id']
export type Theme = 'auto' | 'light' | 'dark'
export function Launcher({ go, current }: { go: (page: Tool) => void; current: string }) {
  return (
    <div className="tool-list">
      {tools.map(({ id, title, Icon, note }) => (
        <button key={id} aria-label={title} aria-current={current === id} onClick={() => go(id)}>
          <Icon />
          <span>
            {title}
            <small>{note}</small>
          </span>
          <ChevronRight />
        </button>
      ))}
    </div>
  )
}
export function Pricing({
  tier,
  apply,
  feature,
}: {
  tier: Tier
  apply: (tier: Tier) => void
  feature?: Feature
}) {
  return (
    <div className="plans6">
      <p>
        {feature ? plans[required[feature]].name + ' 등급부터 사용할 수 있는 기능입니다. ' : ''}웹
        체험판에서 등급별 기능을 미리 볼 수 있습니다. 결제나 자동 갱신은 발생하지 않습니다.
      </p>
      <button aria-pressed={tier === 'preview'} onClick={() => apply('preview')}>
        <span>
          전체 체험<small>모든 웹 실습 기능</small>
        </span>
        {tier === 'preview' && <Check />}
      </button>
      {plans.map(({ id, name, price, description }) => (
        <button
          key={id}
          disabled={price === null}
          onClick={() => apply(id)}
          aria-pressed={tier === id}
        >
          <span>
            {name}
            <small>{description}</small>
          </span>
          {tier === id && <Check />}
          <b>
            {price === null
              ? '별도 계약'
              : price
                ? '월 ' + price.toLocaleString('ko-KR') + '원'
                : '무료'}
          </b>
        </button>
      ))}
    </div>
  )
}
export type Hub = 'home' | 'learn' | 'play' | 'my'
export type Page = Tool | Hub | 'bench'
export type Navigate = (target: Hub | Mode | 'code' | 'builder' | 'training') => void
type Props = {
  page: Page
  mode: Mode
  theme: Theme
  setTheme: (value: Theme) => void
  go: Navigate
  open: (v: 'plans' | 'settings' | 'tools') => void
  done: number[]
  tier: Tier
  running: boolean
  sound: boolean
  toggle: () => void
}
const sections = [
  ['home', '홈'],
  ['learn', '학습'],
  ['play', '플레이'],
  ['build', '스튜디오'],
  ['code', '코딩'],
  ['training', 'AI 훈련'],
  ['research', '연구'],
] as const
export function Shell({
  page,
  mode,
  theme,
  setTheme,
  go,
  open,
  done,
  tier,
  running,
  sound,
  toggle,
}: Props) {
  const themeTitle = { auto: '모드에 맞춤', light: '라이트', dark: '다크' }[theme]
  const current =
    page === 'bench'
      ? mode === 'guide'
        ? 'learn'
        : mode
      : page === 'studio' || page === 'builder'
        ? 'build'
        : page === 'garage'
          ? 'my'
          : page === 'training'
            ? 'training'
            : page === 'code'
              ? 'code'
              : tools.some((t) => t.id === page)
                ? 'play'
                : page
  const landing = page === 'home'
  return (
    <header className="top7">
      <button
        className="word7"
        aria-label="RoboLab 홈"
        disabled={running}
        onClick={() => go('home')}
      >
        <img src="/mark.svg" alt="" />
        RoboLab
      </button>
      <div role="navigation" aria-label="주 메뉴" className="nav7">
        {sections.map(([id, label]) => (
          <button
            key={id}
            aria-current={current === id ? 'page' : undefined}
            disabled={running}
            onClick={() => go(id)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="actions7">
        {(!landing || done.length > 0) && <ProgressBadge done={done} />}
        <button
          className="tier"
          aria-label="구독 등급"
          disabled={running}
          onClick={() => open('plans')}
        >
          {tier === 'preview' ? '요금제' : plans.find((p) => p.id === tier)?.name}
        </button>
        <button aria-label="실습실" title="실습실" disabled={running} onClick={() => open('tools')}>
          <LayoutGrid />
        </button>
        <button
          className="theme7"
          aria-label={'테마 변경 · ' + themeTitle}
          title={'테마 변경 · ' + themeTitle}
          onClick={() => setTheme(theme === 'auto' ? 'light' : theme === 'light' ? 'dark' : 'auto')}
        >
          {theme === 'auto' ? <SunMoon /> : theme === 'dark' ? <Moon /> : <Sun />}
        </button>
        {!landing && (
          <button
            className="sound7"
            onClick={toggle}
            aria-label={sound ? '소리 끄기' : '소리 켜기'}
          >
            {sound ? <Volume2 /> : <VolumeX />}
          </button>
        )}
        <button aria-label="설정" title="설정" disabled={running} onClick={() => open('settings')}>
          <Settings />
        </button>
        <button
          className="mine7"
          aria-label="내 연구실"
          aria-current={page === 'my' ? 'page' : undefined}
          disabled={running}
          onClick={() => go('my')}
        >
          <UserRound />
          <span>내 연구실</span>
        </button>
      </div>
    </header>
  )
}
