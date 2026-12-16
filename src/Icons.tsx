const paths = {
  walk: 'M1 7h8V3h2v2h2v2h2v2h-2v2h-2v2H9V9H1z',
  jump: 'M1 13V8h2V6h2V4h5V2h2v2h2v2h2v2h-2v2h-2v2h-2V9H8V7H6v2H4v4z',
  repeat: 'M1 5h2V3h7V1h2v2h2v2h-2v2h-2V5H4v3H1zM15 11h-2v2H6v2H4v-2H2v-2h2V9h2v2h6V8h3z',
  ai: 'M7 0h2v3h4v2h2v2h1v4h-1v2h-2v1H3v-1H1v-2H0V7h1V5h2V3h4zM3 6v6h10V6zM5 7h2v3H5zM9 7h2v3H9z',
  play: 'M3 1h2v1h2v2h3v2h3v1h2v2h-2v1h-3v2H7v2H5v1H3z',
  star: 'M7 0h2v2h1v2h1v1h5v2h-2v2h-2v3h1v3h-2v-1H9v-1H7v1H5v1H3v-3h1V9H2V7H0V5h5V4h1V2h1z',
  flag: 'M2 1h2v1h5v1h5v7H9V9H4v6H2z',
}
export function Pixel({ kind, size = 22 }: { kind: keyof typeof paths; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="currentColor"
      shapeRendering="crispEdges"
    >
      <path fillRule="evenodd" d={paths[kind]} />
    </svg>
  )
}
export function Professor() {
  const palette: Record<string, string> = {
    k: '#231d42',
    h: '#653449',
    a: '#ae503b',
    b: '#f18448',
    y: '#ffc263',
    g: '#fca933',
    d: '#44507c',
    l: '#7beeff',
    s: '#ffba88',
    p: '#ffddae',
    r: '#fc8175',
    w: '#ffffff',
    u: '#99aadd',
    t: '#16b7bc',
  }
  const rows = [
    '          kk       kk    ',
    '          kbkk  kkkyk    ',
    '       kkkkybbkkabyhk    ',
    '      kbyyyyybbbbbbakk   ',
    '     kyybyybbbbbbbbbbak  ',
    '    kybbbbbbaaaaaaabbak  ',
    '   kbbkkkbbkkkkkkkaaaak  ',
    '   khkdddkkdllllldkddkkk ',
    '  khkdlwldkdllwlldkdlwldk',
    '  khkdllldkdllllldkdllldk',
    '  khhkdddkkddddddkkddddk ',
    '  kbhakkkbaakkkkkbbakkak ',
    '  khbaaabbbbybabbbaahhk  ',
    '  khaahaaapsbaaphhaaahk  ',
    '  khahhaapspppppspphhhk  ',
    '  kshkhppspppppppppphhk  ',
    '  kpskhpppkkpppppkkpphk  ',
    '   kpsspppkkpppppkkppk   ',
    '   khhppprrpppppppprrk   ',
    '    khhspppppkkkppppk    ',
    '   kkhhhssppppppppsk     ',
    '  khhhkkwwssssssskk      ',
    '  khakwwwkttttttkwwk     ',
    '  khkwwwwukddddkuwwwk    ',
    '   kwwwkuwwkddkwuwkwwk   ',
    '   kwwwkuwwukkwuwwkwwk   ',
  ]
  return (
    <svg viewBox="0 0 26 26" shapeRendering="crispEdges" aria-hidden="true">
      {rows.map((row, y) =>
        [...row].map(
          (v, x) =>
            palette[v] && <rect key={x} x={x} y={y} width="1" height="1" fill={palette[v]} />,
        ),
      )}
    </svg>
  )
}
