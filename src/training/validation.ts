import { height, width, x, z, type World } from '../platform/delivery.ts'
import { arena, sameWorld, type Robot, type Trial } from './arena.ts'
import { evaluate } from './learn.ts'
import type { Model } from './store.ts'

// Use a common holdout for every model. Exclude training layouts even if renamed.
export function holdout(base: World, worlds: World[], models: Model[]) {
  const pool = [...worlds]
  for (const mask of [1, 2, 3]) {
    const transform = (id: number) =>
      (mask & 1 ? width - 1 - x(id) : x(id)) + width * (mask & 2 ? height - 1 - z(id) : z(id))
    pool.push({
      name: base.name + ' · ' + ['', '좌우 반전', '상하 반전', '180° 회전'][mask],
      start: transform(base.start),
      parcel: transform(base.parcel),
      dock: transform(base.dock),
      blocks: base.blocks.map(transform),
    })
  }
  return pool.filter(
    (w, i) =>
      !models.some((m) =>
        (m.config.navigation?.maps ?? [m.setup.world]).some((v) => sameWorld(w, v)),
      ) && pool.findIndex((v) => sameWorld(v, w)) === i,
  )
}
export function validate(world: World, robot: Robot, models: Model[]) {
  const env = arena({ world, robot })
  return { world, tests: models.map((m) => evaluate(env, m.policy, m.config)) }
}
export type Row = { world: World; tests: Trial[] }
export function validationCsv(rows: Row[], models: Model[]) {
  const quote = (s: string) => '"' + s.replace(/^(\s*[=+@-])/, "'$1").replaceAll('"', '""') + '"'
  return [
    'model,method,world,delivered,pickup,collision,moves,seconds',
    ...rows.flatMap(({ world, tests }) =>
      tests.map((t, i) =>
        [
          quote(models[i].name),
          models[i].config.method,
          quote(world.name),
          Number(t.success),
          Number(t.pickup),
          Number(t.collision),
          t.moves.length,
          t.seconds,
        ].join(','),
      ),
    ),
  ].join('\r\n')
}
