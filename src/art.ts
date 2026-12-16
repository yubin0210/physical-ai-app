import { suits, starter, type Robot } from './robot'
import { coins, type Mission } from './engine'

type Ctx = CanvasRenderingContext2D
export const width = 360,
  ground = 150,
  length = 200
export const px = (m: Mission, x: number) => Math.round(48 + (x * 264) / m.goal)
export function brush(c: Ctx) {
  const rect = (x: number, y: number, w: number, h: number, color: string) => {
    c.fillStyle = color
    c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h))
  }
  const oval = (x: number, y: number, w: number, h: number, color: string) => {
    for (let k = -h; k <= h; k++) {
      const r = Math.round(Math.sqrt(1 - (k * k) / (h * h)) * w)
      rect(x - r, y + k, r * 2 + 1, 1, color)
    }
  }
  const dot = (x: number, y: number, s: number, color: string) => rect(x, y, s, s, color)
  return { rect, oval, dot }
}
export function rng(seed: number) {
  return (n: number) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return Math.floor((seed / 4294967296) * n)
  }
}
export function sprite(
  c: Ctx,
  rows: string[],
  colors: Record<string, string>,
  x: number,
  y: number,
  scale = 1,
) {
  rows.forEach((row, j) =>
    [...row].forEach((v, i) => {
      if (!colors[v]) return
      c.fillStyle = colors[v]
      c.fillRect(
        x + Math.floor(i * scale),
        y + Math.floor(j * scale),
        Math.floor((i + 1) * scale) - Math.floor(i * scale),
        Math.floor((j + 1) * scale) - Math.floor(j * scale),
      )
    }),
  )
}
const bot = [
  '        kkkk             ',
  '       kywyok            ',
  '       kyook             ',
  '        kkk              ',
  '         k               ',
  '      kkkkkkkkkkkkk      ',
  '    kkwwwwwwwwwwwwwkk    ',
  '   kwwwwwwwwwwwwwwwwwk   ',
  '   kwwbbbbbbbbbbbbbbbwk  ',
  '  kwbbkkkkkkkkkkkkkkkbk  ',
  '  kwbkvvnvvvvvvvvvvvnkk  ',
  ' kkkknvnntmnnnnntmnnnnk  ',
  'kwwbkknnntmnnnnntmnnnnk  ',
  'kwbbkknnnmmnnnnnmmnnnnk  ',
  'kwbakknnnmmnnnnnmmnnnnk  ',
  'kbbakknnnnnnnnnnnnnnnkk  ',
  ' kkkaakkkkkkkkkkkkkkkbk  ',
  '  kbaaabbbbbbbbbbbbbak   ',
  '   kkkkkkkkkkkkkkkkkk    ',
  '  kokkbwwwwwwwwbbkk      ',
  ' kyokkwwbkbbmmkbkwbk     ',
  ' kyokbwbakkkkkkakbbk     ',
  '  kkkaakkbbbbbbkkakk     ',
  '      kkkkkkkkkkkk       ',
  '     kwwbk   kwwbk       ',
  '    kbbbak   kbbbak      ',
  '    kkkkkk   kkkkkk      ',
]
const botColors = {
  k: '#182345',
  w: '#fffef6',
  b: '#c9e1f6',
  a: '#6794c5',
  n: '#102039',
  v: '#233e61',
  t: '#dcffff',
  m: '#3cfccf',
  y: '#ffde3e',
  o: '#ff8e28',
}
const coin = [
  '    kkkkk    ',
  '  kkwwyyykk  ',
  ' kwyyyyllyok ',
  ' kwylrrryyok ',
  'kwylllyrryook',
  'kyylllyrryook',
  'kyylllyrryook',
  'kyylllyrryook',
  'koylllyrryook',
  ' koyyyyyyook ',
  ' kooyyyyyoak ',
  '  kkooooakk  ',
  '    kkkkk    ',
]
const coinColors = {
  k: '#87391e',
  w: '#ffffeb',
  y: '#ffda1f',
  l: '#fff886',
  o: '#ff9c14',
  r: '#e98900',
  a: '#c85d18',
}

export function landscape(c: Ctx, m: Mission, level: number) {
  const { rect, oval, dot } = brush(c)
  const r = rng(121 + level * 5)
  for (let i = 0; i < 135; i++) {
    const t = i / 134
    rect(0, i, width, 1, `rgb(${Math.round(67 + t * 129)},${Math.round(162 + t * 84)},255)`)
  }
  function cloud(x: number, y: number, s: number) {
    const lumps = [
      [-28, 0, 10],
      [-19, -2, 12],
      [-10, -7, 15],
      [0, -6, 11],
      [10, -4, 9],
      [17, -1, 7],
      [24, 1, 5],
    ]
    for (const [dx, dy, size] of lumps)
      oval(x + dx * s, y + dy * s, size * s, Math.ceil(size * 0.78 * s), '#c5ecff')
    for (const [dx, dy, size] of lumps)
      oval(x + dx * s, y + (dy - 3) * s, size * s, Math.ceil(size * 0.68 * s), '#fffefa')
    rect(x - 38 * s, y + 6 * s, 67 * s, 3 * s, '#c5ecff')
    rect(x - 45 * s, y + 5 * s, 73 * s, 2 * s, '#ecfcff')
    rect(x - 53 * s, y + 8 * s, 16 * s, s, '#efffff')
    rect(x + 28 * s, y + 3 * s, 11 * s, s, '#fff')
    rect(x + 22 * s, y + 8 * s, 11 * s, s, '#d3f4ff')
  }
  cloud(1, 53, 2)
  cloud(101, 31, 1)
  cloud(212, 47, 1)
  cloud(336, 47, 2)
  for (let i = 0; i < 17; i++) rect(r(360), r(49) + 9, r(13) + 4, 1, '#ffffff70')
  for (let i = 0; i < 23; i++) oval(i * 17, 91 + r(6), 22, 10 + r(10), '#e0f6ff')
  // Mountain silhouettes, broken ridges and sunlit rock faces.
  for (const [cx, top, span] of [
    [98, 63, 60],
    [292, 54, 66],
    [150, 52, 67],
    [209, 71, 48],
    [32, 61, 50],
    [334, 64, 48],
  ]) {
    for (let i = -span; i <= span; i++) {
      const y =
        top + Math.floor(Math.abs(i) * 0.8 + Math.sin(i * 0.23) * 2 + Math.sin(i * 0.51) + r(2))
      const ridge = Math.max(0, Math.floor((i + 5) * 0.3 + Math.sin(i * 0.53) * 3))
      rect(cx + i, y, 1, 130 - y, '#78b9e8')
      if (i < 3) rect(cx + i, y, 1, Math.floor(-i * 0.42 + r(5)), '#a3d9ef')
      if (i > 4) rect(cx + i, y + ridge, 1, Math.max(0, 114 - y - ridge), '#68abdb')
      if (y < top + 8 + Math.sin(i * 0.65) * 2)
        rect(cx + i, y, 1, Math.round(top + 10 + Math.sin(i * 0.8) * 2 - y), '#dcf5ff')
    }
  }
  function pine(x: number, base: number, h: number, dark: string, light: string) {
    const top = base - h
    rect(x - 1, base - h / 4, 2, h / 4, dark)
    for (let j = 0; j < 4; j++) {
      const start = Math.floor(j * h * 0.15)
      for (let i = 0; i < h * 0.37; i++) {
        const w = Math.max(0, Math.round((i / h) * h * (0.32 + j * 0.09) + r(2) - 1))
        rect(x - w, top + start + i, w * 2 + 1, 1, dark)
        if (w > 1) rect(x - w, top + start + i, w - r(2), 1, light)
      }
    }
  }
  for (let j = 0; j < 3; j++) {
    const base = ['#509fc4', '#328da3', '#237785'][j]
    for (let i = 0; i < 360; i++) {
      const h = 102 + j * 12 + Math.sin(i * 0.041 + j * 3) * 6 - (Math.abs(i - 180) / 180) ** 2 * 21
      rect(i, h, 1, 142 - h, base)
      if (r(5) === 0) pine(i, h + 4, 8 + r(13), base, base)
    }
  }
  rect(0, 127, 360, 20, '#54c9dc')
  for (let i = 0; i < 90; i++)
    rect(r(360), 127 + r(20), 3 + r(18), 1, ['#9ce9e7', '#3eb8db', '#b6f5e6'][r(3)])
  for (const [x, h] of [
    [9, 81],
    [29, 68],
    [56, 51],
    [76, 26],
    [100, 32],
    [248, 21],
    [279, 35],
    [316, 61],
    [348, 91],
  ]) {
    pine(x, 142, h, '#1b6570', '#27887a')
  }
  const bush = (x: number, y: number, w: number, colors: string[]) => {
    oval(x, y, w, w - 1, colors[0])
    for (let j = 0; j < 12; j++) {
      const dx = r(w * 2) - w
      const dy = Math.floor(Math.sqrt(w * w - dx * dx) * 0.8)
      const a = 2 + r(Math.max(2, w / 2))
      oval(x + dx, y - dy, a, a, colors[0])
      oval(x + dx, y - dy - 2, a, a - 2, colors[1])
      if (r(3)) rect(x + dx - 1, y - dy - a, a, 2, colors[2])
    }
  }
  for (let i = 0; i < 360; i += 11) {
    const size = Math.round(5 + Math.pow(Math.abs(i - 180) / 180, 3) * 28 + r(5))
    bush(i, 149, size, ['#12635b', '#229453', '#60c649'])
  }
  // Green canopies frame the edges of the meadow.
  for (const x of [0, 360]) {
    const d = x === 0 ? 1 : -1
    rect(x - 6, 41, 13, 112, '#25414c')
    for (let i = 0; i < 18; i++) rect(x + i * d, 95 - i, 2, 9, '#25414c')
    for (let i = 0; i < 4; i++) {
      bush(x + d * i * 9, 50 - i * 13, 18, ['#126256', '#21865b', '#56b64c'])
      bush(x + d * i * 10, 25 - i * 10, 16, ['#21865b', '#50b747', '#97da4c'])
    }
    bush(x, 133, 16, ['#0d594c', '#259447', '#7cd544'])
  }
  // Later missions reach the meadow in the afternoon, then at dusk.
  if (level >= 2) {
    const sky = c.createLinearGradient(0, 0, 0, 150)
    const dusk = level >= 4
    sky.addColorStop(0, dusk ? '#41227ba1' : '#f6776e4a')
    sky.addColorStop(0.56, dusk ? '#ce649055' : '#ffac4860')
    sky.addColorStop(1, dusk ? '#22206055' : '#fd993313')
    c.fillStyle = sky
    c.fillRect(0, 0, width, 150)
    if (dusk) {
      for (let i = 0; i < 34; i++) {
        const x = r(300) + 30,
          y = r(48)
        dot(x, y, 1, '#fffbd2')
        if (i % 4 === 0) {
          rect(x - 1, y, 3, 1, '#fffbd2')
          rect(x, y - 1, 1, 3, '#fffbd2')
        }
      }
    }
  }
  // Soil cutaway and walkable turf.
  rect(0, 150, 360, 50, '#573448')
  for (let j = 0; j < 5; j++) {
    let x = -r(15)
    while (x < 360) {
      const w = 7 + r(18),
        y = 152 + 11 * j
      const color = ['#814546', '#884946', '#6d3e48', '#68394a', '#754048'][r(5)]
      rect(x + 1, y, w - 2, 10, color)
      rect(x, y + 1, w, 7, color)
      rect(x + 2, y, w - 5, 1, '#96534b')
      for (let a = 0; a < 3; a++)
        rect(x + r(w - 4), y + 2 + r(6), 2 + r(2), 2, r(2) ? '#563046' : '#a35949')
      x += w + 1
    }
  }
  for (let x = 0; x < 360; x += 3) {
    const h = 7 + r(5)
    rect(x, 150, 3, h + 3, '#472d40')
    rect(x, 150, 3, h + 1, '#14523e')
    rect(x, 150, 3, h - 1, '#3c9d38')
    rect(x, 150, 3, 4 + r(3), '#81ce29')
    rect(x, 150, 3, 2 + r(2), '#b9ed3c')
  }
  rect(0, 149, 360, 1, '#d6ff79')
  for (let i = 0; i < 95; i++) {
    const x = r(360),
      y = 149 - r(4)
    rect(x, y, 1, 150 - y, '#94de2c')
    dot(x + 1, 149, 1, '#cefa59')
  }
  for (const x of [21, 72, 83, 156, 218, 283, 333, 338]) {
    const y = 141 + r(5)
    rect(x, y, 1, 149 - y, '#357b2b')
    rect(x - 2, y + 3, 2, 1, '#98d835')
    const color = x % 2 ? '#fffbea' : '#ffba30'
    rect(x - 2, y, 5, 2, color)
    rect(x - 1, y - 1, 3, 4, color)
    dot(x, y, 1, '#f3751e')
  }
  for (let i = 0; i < m.goal; i++) {
    const x = px(m, i + 0.5)
    rect(x - 1, 150, 2, 6, '#5d9f33')
    rect(x, 156, 1, 44, '#472338a0')
    rect(x + 1, 158, 1, 42, '#ffb26638')
  }
  rect(0, 177, 360, 23, '#24153533')
  rect(0, 190, 360, 10, '#24153540')
  for (const o of m.obstacles) {
    const x = px(m, Math.abs(o))
    if (o < 0) {
      rect(x - 15, 144, 30, 56, '#282139')
      rect(x - 15, 144, 30, 6, '#46ae70')
      rect(x - 13, 150, 26, 50, '#16172f')
      for (let i = 0; i < 5; i++) rect(x - 13 + i * 6, 189 - r(5), 3, 16, '#97454a')
    } else {
      rect(x - 15, 120, 30, 30, '#543139')
      rect(x - 13, 122, 26, 26, '#f9af4a')
      rect(x - 10, 125, 20, 20, '#8f4e31')
      for (let i = 0; i < 4; i++) rect(x - 9 + 5 * i, 127, 4, 17, '#c87932')
      for (let i = 0; i < 19; i++) {
        rect(x - 10 + i, 141 - i, 3, 4, '#f9af4a')
        rect(x - 10 + i, 125 + i, 3, 4, '#f9af4a')
      }
      for (const dx of [-13, 11]) for (const y of [123, 145]) dot(x + dx, y, 2, '#914333')
    }
  }
}
export interface Pose {
  x: number
  lift: number
  collected: number[]
  moving: boolean
}
export function paint(
  c: Ctx,
  bg: HTMLCanvasElement,
  m: Mission,
  pose: Pose,
  time: number,
  robot: Robot = starter,
) {
  const { rect, oval, dot } = brush(c)
  c.drawImage(bg, 0, 0)
  const wave = Math.sin(time / 320)
  // A few birds drift past the distant peaks.
  for (let i = 0; i < 3; i++) {
    const x = ((Math.floor(time / 190) + 137 + i * 12) % 420) - 30
    const y = [38, 32, 36][i]
    const flap = Math.round(Math.sin(time / 280 + i * 0.6))
    rect(x - 2, y, 5, 1, '#496aa0')
    rect(x - 4, y - flap, 2, 1, '#496aa0')
    rect(x + 3, y - flap, 2, 1, '#496aa0')
    dot(x, y + 1, 1, '#496aa0')
  }
  // Finish flag
  rect(303, 146, 19, 4, '#3f475e')
  rect(305, 143, 15, 4, '#74879e')
  rect(306, 143, 11, 2, '#d6e1e7')
  rect(310, 91, 4, 52, '#43374c')
  rect(311, 92, 2, 51, '#fff3ce')
  for (let i = 0; i < 29; i++) {
    const y = 97 + Math.round(Math.sin(i * 0.21 + time * 0.004) * 2)
    const h = 19
    const start = i > 20 ? i - 20 : 0
    rect(313 + i, y + start, 1, h - 2 * start, '#8d3040')
    if (i < 27) rect(313 + i, y + 2 + start, 1, h - 4 - 2 * start, '#fa3940')
    if (i < 24) rect(313 + i, y + 2 + start, 1, 3, '#ff8056')
    if (i > 4 && i <= 16 && ((i - 5) >> 2) % 2 === 0) rect(313 + i, y + 6, 1, 4, '#fff1ce')
    if (i > 4 && i <= 16 && ((i - 5) >> 2) % 2 === 1) rect(313 + i, y + 10, 1, 4, '#fff1ce')
  }
  oval(312, 91, 4, 4, '#793943')
  oval(312, 91, 3, 3, '#ffc637')
  dot(311, 89, 2, '#fffcc3')
  for (const i of coins(m)) {
    if (pose.collected.includes(i)) continue
    const x = px(m, i),
      y = 126 + Math.round(Math.sin(time / 310 + i) * 2)
    oval(x, 149, 8, 1, '#26444566')
    sprite(c, coin, coinColors, x - 9, y - 9, 1.5)
    for (const k of [-1, 1]) {
      const a = Math.round(Math.sin(time / 190 + i + k) + 1)
      rect(x + k * 11 - a, y + k * 8, a * 2 + 1, 1, '#fffbd1')
      rect(x + k * 11, y + k * 8 - a, 1, a * 2 + 1, '#fffbd1')
    }
  }
  const x = px(m, pose.x),
    y = ground - Math.round(pose.lift)
  oval(x, 149, 18, 2, '#1f415580')
  const bob = pose.moving ? Math.round(Math.sin(time / 50) * 1.5) : Math.round(wave)
  drawBot(c, x, y, 1.7, robot, bob, Math.floor(time / 115) % 35 === 0)
}
export function drawCoin(c: Ctx, x: number, y: number, scale = 1) {
  sprite(c, coin, coinColors, x, y, scale)
}
export function drawBot(
  c: Ctx,
  x: number,
  y: number,
  scale: number,
  robot: Robot,
  bob = 0,
  blink = false,
) {
  const [w, b, a] = suits[robot.suit].colors
  const colors = { ...botColors, w, b, a }
  const left = Math.round(x - 12 * scale)
  const top = Math.round(y - 27 * scale) + bob
  sprite(c, bot.slice(0, 24), colors, left, top, scale)
  sprite(c, bot.slice(24), colors, left, y - Math.floor(3 * scale), scale)
  if (blink) {
    const { rect } = brush(c)
    for (const i of [9, 16]) {
      rect(
        left + Math.floor(i * scale),
        top + Math.floor(11 * scale),
        Math.ceil(2 * scale),
        Math.ceil(4 * scale),
        colors.n,
      )
      rect(
        left + Math.floor(i * scale),
        top + Math.floor(13 * scale),
        Math.ceil(2 * scale),
        Math.ceil(scale),
        colors.m,
      )
    }
  }
  if (robot.part === 1)
    sprite(
      c,
      [' kkkk ', 'kbbbbk', 'kammak', ' kkkk '],
      colors,
      left,
      top + Math.floor(scale * 11),
      scale,
    )
  if (robot.part === 2)
    sprite(
      c,
      ['  m  ', ' mtm ', 'mtttm', ' mtm ', '  m  '],
      colors,
      left + Math.floor(7 * scale),
      top - scale,
      scale,
    )
}
