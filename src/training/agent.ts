import { arena, type Setup } from './arena.ts'
import { episode, type Config, type Policy } from './learn.ts'
let world: ReturnType<typeof arena>
let config: Config
self.onmessage = ({
  data,
}: {
  data: { setup?: Setup; config: Config; policy: Policy; ids: number[] }
}) => {
  if (data.setup) {
    world = arena(data.setup)
    config = data.config
    return
  }
  self.postMessage(data.ids.map((id) => episode(world, data.policy, config, id)))
}
