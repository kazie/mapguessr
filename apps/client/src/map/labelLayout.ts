export interface Point {
  x: number
  y: number
}
export interface Size {
  width: number
  height: number
}
export interface Box extends Point, Size {}

export interface Label {
  id: string
  /** The point on the map that the label's pin stands on. */
  tip: Point
  size: Size
  /** The mark on the map that the label belongs to, relative to `tip`. */
  mark: Box
}

/** The label's top left corner, relative to its `tip`. */
export interface Placement extends Point {
  /** Which of the possible spots this is. */
  spot: number
}

const GAP = 5

const overlaps = (a: Box, b: Box) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height

const isInside = (box: Box, { width, height }: Size) =>
  box.x >= 0 && box.y >= 0 && box.x + box.width <= width && box.y + box.height <= height

/** Beside the mark, along its sides, over and under it, then further along its sides. In order of preference. */
function spots({ size: { width, height }, mark }: Label): Point[] {
  const right = mark.x + mark.width + GAP
  const left = mark.x - GAP - width
  const middle = mark.y + (mark.height - height) / 2
  const centered = mark.x + (mark.width - width) / 2
  const row = height + 3
  const beside = (rows: number): Point[] => [
    { x: right, y: middle + rows * row },
    { x: left, y: middle + rows * row },
  ]
  return [
    ...beside(0),
    ...beside(-1),
    ...beside(1),
    { x: centered, y: mark.y - GAP - height },
    { x: centered, y: mark.y + mark.height + GAP },
    ...beside(-2),
    ...beside(2),
  ]
}

const boxAt = ({ tip, size }: Label, { x, y }: Point): Box => ({ x: tip.x + x, y: tip.y + y, ...size })

/**
 * Finds room for each label next to its pin, outside the `reserved` parts of the screen. The first ones get it first; one without room is left out. A label stays
 * in the spot it had in `previous` while that still works, so that it doesn't jump about as the map moves.
 */
export function layOutLabels(
  labels: readonly Label[],
  screen: Size,
  previous: ReadonlyMap<string, Placement>,
  reserved: readonly Box[] = [],
): Map<string, Placement> {
  const marks = labels.map(({ id, tip, mark }) => ({ id, box: { ...mark, x: tip.x + mark.x, y: tip.y + mark.y } }))
  const taken = [...reserved]
  const placements = new Map<string, Placement>()
  for (const label of labels) {
    const obstacles = [...taken, ...marks.filter(({ id }) => id !== label.id).map(({ box }) => box)]
    const isFree = (point: Point) => {
      const box = boxAt(label, point)
      return isInside(box, screen) && !obstacles.some((obstacle) => overlaps(box, obstacle))
    }
    const candidates = spots(label).map((point, spot): Placement => ({ ...point, spot }))
    const before = candidates.find(({ spot }) => spot === previous.get(label.id)?.spot)
    const placement = before && isFree(before) ? before : candidates.find(isFree)
    if (!placement) continue
    placements.set(label.id, placement)
    taken.push(boxAt(label, placement))
  }
  return placements
}
