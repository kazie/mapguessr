/**
 * One colour per player, indexed by `PlayerView.color`. Each was chosen as the one furthest, to the eye, from all
 * those before it, so a small group gets the most different ones.
 */
export const PIN_COLORS = [
  '#e62e1e',
  '#1220ee',
  '#2fdc48',
  '#8ab0fe',
  '#056513',
  '#ba03e1',
  '#fcb452',
  '#67386c',
  '#18ac77',
  '#0d7ac1',
  '#fb6fce',
  '#2ee8d8',
  '#a2790d',
  '#a66897',
  '#953400',
  '#8a70fc',
  '#f3b6d4',
  '#6b2eca',
  '#b00d6b',
  '#a3c003',
  '#aea489',
  '#045c72',
  '#ea02a1',
  '#f97772',
  '#5c7c73',
  '#1640ad',
  '#06aac7',
  '#3e891a',
  '#fb2af4',
  '#c1d2a8',
] as const

/** The colours repeat in a room that had more players than there are. */
export const pinColor = (index: number): string => PIN_COLORS[index % PIN_COLORS.length] ?? PIN_COLORS[0]
