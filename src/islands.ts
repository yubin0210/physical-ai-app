import { brush, rng, sprite } from './art'
type C = CanvasRenderingContext2D
export const islands = [
  [101, 138],
  [270, 97],
  [439, 138],
]
export const worldWidth = 540,
  worldHeight = 224

export function drawWorld(c: C) {
  const { rect, oval, dot } = brush(c)
  const rand = rng(4567)
  const gradient = c.createLinearGradient(0, 0, 0, 224)
  for (const [p, color] of [
    [0, '#419cff'],
    [0.217, '#b1f1ff'],
    [0.22, '#4ad8eb'],
    [0.43, '#22b7e6'],
    [0.74, '#138edd'],
    [1, '#135fc4'],
  ] as const)
    gradient.addColorStop(p, color)
  c.fillStyle = gradient
  c.fillRect(0, 0, 540, 224)
  function cloud(x: number, y: number, k: number) {
    const lumps = [
      [0, 0, 30, 6],
      [-21, -3, 11, 6],
      [-13, -7, 10, 10],
      [0, -10, 12, 11],
      [13, -5, 10, 8],
      [20, -2, 10, 5],
    ]
    for (const [dx, dy, w, h] of lumps) oval(x + dx * k, y + dy * k, w * k, h * k, '#a3d9ff')
    for (const [dx, dy, w, h] of lumps)
      oval(x + dx * k, y + dy * k - 3 * k, w * k, Math.max(1, h * k - 1), '#e1f7ff')
    for (const [dx, dy, w, h] of lumps)
      oval(x + dx * k, y + dy * k - 6 * k, w * k, Math.max(1, h * k - 2), '#ffffff')
    rect(x - 35 * k, y + 2 * k, 72 * k, 2 * k, '#dcf5ff')
  }
  for (const [x, y, k] of [
    [0, 33, 2],
    [53, 34, 1],
    [130, 44, 1],
    [205, 49, 1],
    [315, 46, 1],
    [396, 41, 1],
    [487, 33, 1],
    [523, 36, 2],
  ])
    cloud(x, y, k)
  for (let i = 0; i < 3; i++)
    for (let x = 0; x < 540; x++) {
      const h = Math.round(
        6 +
          4 * Math.sin(x * 0.081 + i * 3) +
          2 * Math.cos(x * 0.22) +
          6 * Math.cos(i + x * 0.035) +
          rand(2) -
          i * 3,
      )
      if (h > 0) rect(x, 49 - h, 1, h, ['#86ceef', '#62bddc', '#50aacd'][i])
    }
  for (let i = 0; i < 480; i++) {
    const x = rand(540),
      y = 49 + rand(175)
    rect(x, y, rand(13) + 3, 1, ['#17e4fa66', '#a0fbff70', '#005eb53d'][rand(3)])
    if (!rand(5)) rect(x + 4, y - 2, 5, 1, '#90fdff77')
  }
  function beach(x: number, y: number, w: number, h: number, kind: number) {
    const turf = ['#91db3b', '#ffc657', '#d8fcff'][kind]
    const shade = ['#50b648', '#f49338', '#8ad5f8'][kind]
    oval(x, y + 6, w + 14, h + 7, '#04c4dc')
    oval(x, y + 5, w + 8, h + 5, '#51e9e3')
    oval(x, y + 4, w + 3, h + 3, '#baffee')
    for (let i = 0; i < 34; i++) {
      const a = (i / 34) * Math.PI * 2
      const dx = x + Math.cos(a) * (w + 6),
        dy = y + 6 + Math.sin(a) * (h + 4)
      rect(dx, dy, rand(7) + 2, 1, '#eaffff')
    }
    oval(x, y + 5, w, h, '#bd753e')
    oval(x, y + 3, w, h, '#ffbf61')
    oval(x, y, w, h, '#ffe395')
    for (let i = 0; i < w * 2; i++)
      rect(x - w * 0.8 + rand(w * 1.6), y + rand(h * 0.9), 2, 1, '#eab66e')
    oval(x, y - 4, w - 6, h - 4, '#98653d')
    oval(x, y - 7, w - 6, h - 5, shade)
    oval(x, y - 10, w - 6, h - 5, turf)
    for (let i = 0; i < w * 2; i++) {
      const a = rand(630) * 0.01,
        r = rand(100) * 0.009
      rect(
        x + (w - 7) * Math.cos(a) * r,
        y - 10 + (h - 5) * Math.sin(a) * r,
        rand(3) + 1,
        1,
        rand(2) ? shade : '#ffffbc',
      )
    }
  }
  function pine(x: number, y: number, k: number, snow = false) {
    oval(x, y, 7 * k, 2 * k, snow ? '#8cc2eb' : '#51a33e')
    rect(x - k, y - 8 * k, 3 * k, 8 * k, '#674239')
    for (let j = 0; j < 3; j++)
      for (let i = 0; i < 10 - j; i++) {
        const a = i * 0.84 * k
        const top = y - (13 + j * 5) * k + i * k
        rect(x - a, top, a * 2 + 1, k + 1, snow ? '#285791' : '#105945')
        rect(x - a, top, a * 1.55 + 1, k, snow ? '#4187bb' : '#0f9160')
        if (i < 7 - j) {
          rect(x - a, top, a * 1.85 + 1, k, snow ? '#b8e8ff' : '#49ba39')
          rect(x - a, top, a * 0.85 + 1, k, snow ? '#f5ffff' : '#9deb38')
        }
      }
  }
  function rock(x: number, y: number, r: number) {
    oval(x, y + 1, r + 3, 3, '#9cfff7')
    oval(x, y - r * 0.45, r, Math.ceil(r * 0.8), '#315b87')
    oval(x - 1, y - r * 0.7, r - 1, Math.ceil(r * 0.62), '#779bb2')
    rect(x - r + 2, y - r, r - 1, 2, '#bcddde')
  }
  for (const [x, y, r] of [
    [34, 80, 5],
    [42, 81, 3],
    [155, 74, 3],
    [183, 190, 6],
    [192, 191, 3],
    [355, 190, 4],
    [364, 187, 6],
    [505, 73, 4],
    [496, 75, 3],
    [270, 166, 4],
  ])
    rock(x, y, r)
  beach(4, 209, 51, 20, 0)
  pine(6, 196, 2)
  pine(29, 206, 1)
  beach(537, 196, 41, 21, 2)
  pine(526, 186, 2, true)
  pine(508, 194, 1, true)
  for (let side = 0; side < 2; side++) {
    for (let i = 0; i <= 14; i++) {
      const x = 157 + i * 5
      const y = 132 - i * 2.5 + 10 * Math.sin(i * 0.26)
      dot(side ? 540 - x : x, y, 3, '#1065aa')
      dot(side ? 540 - x : x, y - 1, 3, '#fffabb')
    }
  }
  // Meadow village
  beach(101, 138, 72, 27, 0)
  for (const [x, y, k] of [
    [58, 121, 1],
    [75, 122, 2],
    [103, 113, 2],
    [145, 120, 2],
    [159, 132, 1],
    [46, 136, 1],
    [134, 124, 1],
  ])
    pine(x, y, k)
  function cabin(x: number, y: number) {
    oval(x, y, 23, 4, '#509c2f')
    rect(x - 17, y - 20, 35, 20, '#693638')
    rect(x - 15, y - 19, 30, 17, '#ffbf60')
    rect(x - 13, y - 19, 17, 17, '#ffedab')
    rect(x + 5, y - 35, 6, 15, '#713835')
    rect(x + 6, y - 35, 2, 8, '#e0955d')
    rect(x + 4, y - 36, 8, 3, '#ffdb92')
    for (let i = 0; i < 17; i++) {
      rect(x - 5 - i, y - 34 + i, 10 + 2 * i, 3, '#893544')
      rect(x - 5 - i, y - 34 + i, 10 + 2 * i, 1, '#fa4d32')
      rect(x - 5 - i, y - 34 + i, i + 3, 1, '#ff8939')
      if (i % 4 === 0) rect(x - 5 - i, y - 34 + i, 10 + i * 2, 1, '#d43829')
    }
    rect(x - 10, y - 13, 8, 13, '#653942')
    rect(x - 9, y - 12, 6, 11, '#a75b32')
    dot(x - 5, y - 6, 2, '#ffdf57')
    rect(x + 3, y - 13, 9, 9, '#723d2e')
    rect(x + 4, y - 12, 7, 7, '#83faff')
    rect(x + 7, y - 12, 1, 7, '#fffbe5')
    rect(x + 4, y - 9, 7, 1, '#fffbe5')
  }
  cabin(84, 132)
  pine(58, 146, 1)
  pine(145, 143, 1)
  for (let i = 0; i < 13; i++) rect(73 + i, 132 + i, 9, 2, '#ffcf66')
  for (let i = 0; i < 28; i++) dot(54 + rand(92), 135 + rand(9), 2, rand(2) ? '#fffde3' : '#ff6c2e')
  // Sandstone mesas
  beach(270, 97, 70, 26, 1)
  function mesa(x: number, y: number, w: number, h: number) {
    oval(x, y, w + 5, 4, '#cf6735')
    for (let j = 0; j < h; j++) {
      const size = w + Math.floor(j * 0.18) + (j > h - 8 ? 3 : 0)
      const color = ['#de5834', '#c6432c', '#ed7437', '#e45b2e', '#fc9240'][Math.floor(j / 5) % 5]
      rect(x - size, y - h + j, size * 2, 2, '#943239')
      rect(x - size, y - h + j, size * 1.52, 2, color)
      rect(x - size + 1, y - h + j, 4, 1, '#ff9843')
      rect(x + size * 0.25, y - h + j, 3, 1, '#ab3434')
      if (j % 13 === 0) rect(x - size - 1, y - h + j, size * 2 + 2, 2, '#ffaf55')
    }
    oval(x, y - h, w + 2, 4, '#f28838')
    oval(x, y - h - 2, w + 1, 3, '#ffe180')
  }
  mesa(242, 79, 12, 42)
  mesa(271, 72, 14, 39)
  mesa(295, 80, 11, 57)
  mesa(313, 86, 8, 29)
  mesa(221, 91, 7, 23)
  for (const [x, y] of [
    [243, 98],
    [315, 100],
    [291, 92],
    [230, 94],
  ]) {
    rect(x - 1, y - 18, 4, 18, '#157457')
    rect(x - 1, y - 17, 2, 16, '#79c845')
    rect(x - 5, y - 8, 12, 3, '#279b47')
    rect(x - 5, y - 12, 3, 6, '#52b940')
    rect(x + 5, y - 14, 3, 8, '#268a43')
  }
  // Glacial research station
  beach(439, 138, 71, 27, 2)
  for (const [x, y, h] of [
    [406, 121, 43],
    [424, 119, 59],
    [456, 113, 41],
    [471, 121, 54],
  ]) {
    for (let i = 0; i < h; i++) {
      const w = Math.round(i * 0.55)
      rect(x - w, y - h + i, w * 2 + 1, 1, i < h * 0.4 ? '#a9deff' : '#468aca')
      rect(x - w, y - h + i, w, 1, i < h * 0.49 ? '#fff' : '#91cafa')
      if (i > h * 0.45) rect(x - w + 3, y - h + i, w * 0.4, 1, '#ddfbff')
    }
  }
  pine(392, 132, 1, true)
  pine(484, 123, 2, true)
  pine(468, 133, 1, true)
  rect(412, 97, 45, 30, '#2c4070')
  rect(414, 96, 41, 28, '#aec7ee')
  rect(415, 111, 39, 10, '#faffff')
  for (let i = 0; i < 3; i++) {
    rect(417 + 12 * i, 110, 10, 8, '#153968')
    rect(419 + 12 * i, 111, 7, 3, '#57defd')
  }
  oval(434, 94, 21, 20, '#234379')
  oval(434, 94, 19, 18, '#1f94cb')
  oval(430, 89, 13, 12, '#42e6ff')
  oval(425, 85, 5, 4, '#ecffff')
  rect(409, 96, 51, 10, '#2b4481')
  rect(411, 96, 47, 6, '#f9ffff')
  rect(432, 69, 3, 9, '#364868')
  dot(431, 67, 5, '#ff4263')
  rect(461, 83, 3, 40, '#2c497e')
  rect(457, 120, 12, 4, '#5672ae')
  for (let i = 0; i < 18; i++)
    rect(453 + i, 79 + Math.floor(i * 0.5), 2, Math.round(Math.sin(i * 0.18) * 8) + 1, '#ffffff')
  pine(401, 143, 1, true)
  pine(486, 141, 1, true)
  // Sailing outposts
  for (const [x, y] of [
    [199, 159],
    [351, 65],
    [302, 196],
  ]) {
    sprite(
      c,
      [
        '      k    ',
        '     wk    ',
        '    wwkf   ',
        '   wwwkff  ',
        '  wwwwkfff ',
        ' wwwwwkffff',
        '      k    ',
        'bbyyyyyyyyb',
        ' bbbbbbbbb ',
      ],
      { k: '#354173', w: '#fff', f: '#ff6054', y: '#ffce58', b: '#6a3840' },
      x,
      y,
      1.3,
    )
    rect(x - 3, y + 12, 21, 1, '#adf8ff')
  }
  cloud(28, 226, 2)
  cloud(117, 233, 1)
  cloud(450, 236, 1)
  cloud(516, 231, 2)
}
