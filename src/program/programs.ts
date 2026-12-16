const header = `from robolab import Robot

robot = Robot()

`
const footer = '\n\nrobot.run(update)\n'
export const examples = [
  {
    name: '장애물 회피',
    source:
      header +
      `def update():
    # 앞이 막히면 오른쪽으로 회전
    distance = robot.lidar.front()
    if distance < 1.0 or robot.collided():
        robot.turn(90)
    else:
        robot.forward(speed=2.0)

    if robot.tick % 10 == 0:
        print(f"전방 {distance:.2f} m")` +
      footer,
  },
  {
    name: '좌우 바퀴 제어',
    source:
      header +
      `# 좌우 바퀴의 속도 차이로 우회전
print(robot.design())

def update():
    if robot.time >= 2:
        robot.finish()
        return
    robot.motor.set_wheels(1.4, 0.6)
    left, right = robot.encoders()
    print(f"{robot.heading():.1f}°  L {left:.2f}  R {right:.2f}")` +
      footer,
  },
  {
    name: '목표 속도 제어',
    source:
      header +
      `# 속도 오차에 비례해 모터 출력을 조절
target = 2.0
kp = 0.25

def update():
    if robot.lidar.front() < 1.0:
        robot.finish()
        return
    error = target - robot.velocity()
    robot.motor.set_power(kp * error)
    print(f"오차 {error:+.3f} m/s")` +
      footer,
  },
  {
    name: 'PID 속도 제어',
    source:
      header +
      `# 제동 거리와 속도 그래프를 비교하세요.
kp, ki, kd = 0.18, 0.35, 0.005
total, previous = 0.0, 0.0

def update():
    global total, previous
    target = 1.5 if robot.time < 3 else 0
    error = target - robot.velocity()
    total += error * robot.dt
    slope = (error - previous) / robot.dt
    previous = error
    power = kp*error + ki*total + kd*slope
    robot.motor.set_power(power)
    if robot.tick % 5 == 0:
        print(f"목표 {target}  오차 {error:+.2f}")
    if robot.time >= 8:
        robot.finish()` +
      footer,
  },
  {
    name: '자율 배송',
    source:
      'import math\n' +
      header +
      `# 지도에서 계산한 경유점을 순서대로 추적
path = iter(robot.waypoints)
goal = next(path)

def update():
    global goal
    x, z = robot.position()
    dx, dz = goal[0] - x, goal[1] - z
    d = math.hypot(dx, dz)
    if d < 0.22:
        goal = next(path)
        robot.stop()
        return
    yaw = math.degrees(math.atan2(dx, -dz))
    error = (yaw - robot.heading() + 180) % 360 - 180
    speed = min(3, 3*d) if abs(error) < 10 else 0
    robot.drive(speed, error * 6)` +
      footer,
  },
  {
    name: '빈 프로젝트',
    source:
      header +
      `def update():
    # 여기에 제어 코드를 작성하세요.
    robot.stop()` +
      footer,
  },
]
export const actions = {
  forward: '전진 · m/s',
  turn: '회전 · °/s',
  power: '모터 · 출력',
  stop: '정지',
}
export type Block = { action: keyof typeof actions; value: number; ticks: number }
export const initialBlocks: Block[] = [
  { action: 'forward', value: 2, ticks: 20 },
  { action: 'turn', value: 90, ticks: 10 },
  { action: 'forward', value: 1, ticks: 10 },
]
export function generate(blocks: Block[]) {
  let end = 0
  return (
    header +
    'def update():\n' +
    blocks
      .map(({ action, value, ticks }, i) => {
        end += ticks
        const call = action === 'power' ? 'motor.set_power' : action
        return `    ${i ? 'elif' : 'if'} robot.tick < ${end}:\n        robot.${call}(${action === 'stop' ? '' : value})`
      })
      .join('\n') +
    '\n    else:\n        robot.finish()' +
    footer
  )
}
export const api = [
  ['run(update)', '0.1초마다 호출할 함수 등록 · 한 번만 사용'],
  ['tick', '실행한 단계 수 · 0부터 시작'],
  ['time', '시뮬레이션 시간 (초)'],
  ['dt', '한 단계의 길이 (0.1초)'],
  [
    'design()',
    '설계값 사전 · wheels, track, wheelbase, width, length, mass, sensor_right, sensor_forward, sensor_yaw (m, kg, °)',
  ],
  ['encoders()', '좌우 바퀴의 누적 주행 거리 (m)'],
  ['motor.set_wheels(1.4, 0.6)', '왼쪽과 오른쪽 목표 속도 (m/s) · 왼쪽이 빠르면 우회전'],
  ['lidar.front()', '센서 정면 거리 (m)'],
  ['lidar.left()', '왼쪽 90° 거리 (m)'],
  ['lidar.right()', '오른쪽 90° 거리 (m)'],
  ['lidar.scan()', '왼쪽부터 오른쪽까지 15° 간격의 거리 13개'],
  ['velocity()', '현재 속도 (m/s)'],
  ['position()', '(x, z) 좌표 (m) · 오른쪽과 아래로 증가'],
  ['heading()', '북쪽 0° 기준 시계 방향 각도'],
  ['collided()', '직전 단계에서 충돌했는지 확인'],
  ['has_cargo()', '상자를 수령했는지 확인'],
  ['waypoints', '지도에서 미리 계산한 수령·배송 경유점 목록'],
  ['forward(speed=2)', '목표 속도 (m/s) · 음수는 후진'],
  ['turn(90)', '제자리 회전 속도 (°/s) · 양수는 오른쪽'],
  ['drive(2, 45)', '목표 속도와 회전 속도 동시 지정 (최대 ±180°/s)'],
  ['motor.set_power(0.5)', '설정된 최고 속도의 비율 (−1 ~ 1)'],
  ['stop()', '목표 속도 0으로 제동'],
  ['finish()', '실험 종료'],
]
