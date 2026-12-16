import type { Robot } from './robot'
import { useEffect, useRef } from 'react'
import { landscape, paint, width, length, type Pose } from './art'
import type { Mission } from './engine'

export function Sandbox({
  course,
  level,
  pose,
  reduced,
  robot,
}: {
  course: Mission
  level: number
  pose: Pose
  reduced: boolean
  robot: Robot
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const state = useRef(pose)
  useEffect(() => {
    state.current = pose
  }, [pose])
  useEffect(() => {
    const c = canvas.current!.getContext('2d')!
    const bg = document.createElement('canvas')
    bg.width = width
    bg.height = length
    landscape(bg.getContext('2d')!, course, level)
    let frame: number,
      last = -100
    function render(time: number) {
      if (time - last > 30 || state.current.moving) {
        paint(c, bg, course, state.current, reduced ? 200 : time, robot)
        last = time
      }
      frame = requestAnimationFrame(render)
    }
    render(performance.now())
    return () => cancelAnimationFrame(frame)
  }, [course, level, reduced, robot])
  return (
    <canvas
      ref={canvas}
      width={width}
      height={length}
      aria-label={`${robot.name}에서 깃발까지 ${course.goal}칸. ${course.obstacles.map((n) => Math.abs(n) + '번째 칸에 ' + (n > 0 ? '상자' : '구덩이')).join(', ') || '장애물 없음'}`}
    />
  )
}
