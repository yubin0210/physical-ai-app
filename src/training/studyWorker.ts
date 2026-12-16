import { assess, experiment, type Plan, type Report, type Update } from './study.ts'
self.onmessage = ({ data }: { data: { plan: Plan; models?: Report['models'] } }) => {
  try {
    const notify = (update: Update) => self.postMessage({ update })
    const result = data.models
      ? assess(data.plan, data.models, notify)
      : experiment(data.plan, notify)
    self.postMessage({ result })
  } catch (err) {
    self.postMessage({ error: (err as Error).message })
  }
}
