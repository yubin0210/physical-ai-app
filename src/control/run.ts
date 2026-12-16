import runtime from './controller_runtime.py?raw'
import { session } from '../program/session'
import type { Setup } from '../training/arena'
import { track } from './engine'
export function execute(setup: Setup, source: string, update: (tick: number, log: string) => void) {
  const py = session(runtime)
  let stopped = false
  const stop = () => {
    if (!stopped) {
      stopped = true
      py.dispose()
    }
  }
  async function run() {
    const sim = track(setup)
    await py.ready
    let log = (await py.request({ source })).log
    while (!sim.done()) {
      const { obs, state } = sim.info()
      const cmd = await py.request({ obs: { ...state, ...obs, time: state.tick / 10, dt: 0.1 } })
      sim.step(cmd)
      log = (log + cmd.log).slice(-3000)
      if (state.tick % 20 === 0 && !stopped) update(state.tick, log)
    }
    update(sim.info().state.tick, log)
    return sim.trace()
  }
  return { done: run().finally(stop), stop }
}
