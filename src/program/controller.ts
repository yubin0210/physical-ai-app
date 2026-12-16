import type { Machine } from '../builder/frame'
import type { World, Design } from '../platform/delivery'
import { start, advance, waypoints, type Sample } from './motion'
import { session, type Result } from './session'

export const states = {
  idle: '준비',
  loading: 'Python 준비 중',
  running: '실행 중',
  paused: '일시정지',
  done: '종료',
  error: '오류',
}
export type Status = keyof typeof states
export type Report = { history: Sample[]; status: Status; log: string; line: number }
export function initial(w: World, b: Design & Machine): Report {
  return { history: [start(w, b)], status: 'idle', log: '', line: 0 }
}
export function controller(w: World, b: Design & Machine, send: (r: Report) => void) {
  let report = initial(w, b)
  let engine: ReturnType<typeof session> | undefined
  let pending: Result | undefined,
    busy = false,
    single = false
  let timer = 0,
    rate = 1
  function notify(status: Status, log = '', line = 0) {
    report = { ...report, status, log: (report.log + log).slice(-8000), line }
    send(report)
  }
  function destroy() {
    clearTimeout(timer)
    engine?.dispose()
    engine = undefined
    pending = undefined
    busy = false
  }
  function stop(reason = '사용자가 중지했습니다.') {
    destroy()
    notify('done', '\n' + reason + '\n')
  }
  function fail(error: { message: string; line?: number; log?: string }) {
    destroy()
    notify(
      'error',
      (typeof error.log === 'string' ? error.log.slice(-2048) : '') + error.message + '\n',
      Number.isInteger(error.line) ? error.line : 0,
    )
  }
  async function tick() {
    const active = engine
    if (!active || busy || report.status !== 'running') return
    busy = true
    try {
      const before = report.history.at(-1)!
      const command = pending ?? (await active.request({ state: before }))
      if (engine !== active) return
      busy = false
      if ((report.status as Status) === 'paused') {
        pending = command
        return
      }
      pending = undefined
      if (command.finish) {
        notify('running', command.log)
        stop('프로그램이 종료되었습니다.')
        return
      }
      const s = advance(w, b, before, command)
      report = { ...report, history: [...report.history, s] }
      notify(
        single ? 'paused' : 'running',
        command.log + (s.hit && !before.hit ? '충돌 · ' + (s.tick / 10).toFixed(1) + ' s\n' : ''),
      )
      if (s.delivered) stop('배송 성공 · ' + (s.tick / 10).toFixed(1) + ' s')
      else if (s.tick >= 2400) stop('실험 시간 240초에 도달했습니다.')
      else if (!single) timer = window.setTimeout(tick, 100 / rate)
    } catch (e) {
      if (engine === active) fail(e as Error)
    }
  }
  async function run(source: string, step = false) {
    if (report.status === 'running' || report.status === 'loading') return
    single = step
    if (!engine) {
      report = initial(w, b)
      notify('loading')
      const active = session()
      engine = active
      try {
        await active.ready
        if (engine !== active) return
        const r = await active.request({ source, path: waypoints(w), state: report.history[0] })
        if (engine !== active) return
        notify('running', r.log)
      } catch (e) {
        if (engine === active) fail(e as Error)
        return
      }
    } else notify('running')
    void tick()
  }
  return {
    run,
    stop,
    destroy,
    pause() {
      if (report.status === 'loading') {
        stop()
        return
      }
      if (report.status === 'running') {
        clearTimeout(timer)
        notify('paused')
      }
    },
    reset() {
      destroy()
      report = initial(w, b)
      send(report)
    },
    clear() {
      report = { ...report, log: '' }
      send(report)
    },
    speed(value: number) {
      rate = value
    },
  }
}
