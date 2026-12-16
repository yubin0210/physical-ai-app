import { height, width, neighbor } from '../platform/delivery.ts'
import type { Observation } from './arena.ts'

// Per-run occupancy memory. Unknown cells are traversable until the robot
// observes a wall. No environment or full obstacle list enters this function.
export function navigator() {
  const walls = new Set<number>()
  return (o: Observation, preferences: number[]) => {
    const goal = o.cell + o.dx + width * o.dz
    const exits = [0, 1, 2, 3].map((d) => neighbor(o.cell, d))
    exits.forEach((id, d) => {
      if (id >= 0 && o.ranges![d] < 2) walls.add(id)
    })
    const distance = Array<number>(width * height).fill(Infinity)
    distance[goal] = 0
    const queue = [goal]
    for (const cell of queue) {
      for (let d = 0; d < 4; d++) {
        const n = neighbor(cell, d)
        if (n < 0 || walls.has(n) || Number.isFinite(distance[n])) continue
        distance[n] = distance[cell] + 1
        queue.push(n)
      }
    }
    // Only break equal-length ties with the neural policy.
    return exits.reduce((best, id, d) => {
      if (id < 0 || !Number.isFinite(distance[id])) return best
      const current = distance[exits[best]] ?? Infinity
      return distance[id] < current ||
        (distance[id] === current && preferences[d] > preferences[best])
        ? d
        : best
    }, 0)
  }
}
