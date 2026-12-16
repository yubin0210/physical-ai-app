import { online, type Lesson } from './online.ts'
import type { Plan } from './study.ts'
import type { Model } from './store.ts'
self.onmessage = ({ data }: { data: { plan: Plan; lesson: Lesson; base?: Model } }) => {
  try {
    const result = online(
      data.plan,
      data.lesson,
      (update) => self.postMessage({ update }),
      data.base,
    )
    self.postMessage({ result })
  } catch (e) {
    self.postMessage({ error: (e as Error).message })
  }
}
