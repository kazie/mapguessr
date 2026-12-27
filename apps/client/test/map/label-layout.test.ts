import { describe, expect, it } from 'vitest'
import { layOutLabels, type Box, type Label, type Placement } from '@/map/labelLayout.ts'

const SCREEN = { width: 800, height: 600 }
const MARK = { x: -15, y: -40, width: 30, height: 40 }
const label = (id: string, x: number, y: number): Label => ({
  id,
  tip: { x, y },
  size: { width: 90, height: 24 },
  mark: MARK,
})
const none = new Map<string, Placement>()

function boxes(labels: Label[], placements: ReadonlyMap<string, Placement>): Box[] {
  return labels.flatMap(({ id, tip, size }) => {
    const placement = placements.get(id)
    return placement ? [{ x: tip.x + placement.x, y: tip.y + placement.y, ...size }] : []
  })
}
const anyOverlap = (all: Box[]) =>
  all.some((a, i) =>
    all
      .slice(i + 1)
      .some((b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height),
  )

describe('layOutLabels', () => {
  it('puts a lonely label to the right of its pin', () => {
    const [box] = boxes([label('a', 400, 300)], layOutLabels([label('a', 400, 300)], SCREEN, none))
    expect(box?.x).toBeGreaterThan(400 + 15)
  })

  it('keeps labels on the screen', () => {
    const corners = [label('a', 790, 50), label('b', 10, 590), label('c', 400, 45)]
    const placed = boxes(corners, layOutLabels(corners, SCREEN, none))
    expect(placed).toHaveLength(3)
    for (const { x, y, width, height } of placed) {
      expect(x >= 0 && y >= 0 && x + width <= 800 && y + height <= 600).toBe(true)
    }
  })

  it('stays out of the reserved parts of the screen', () => {
    const buttons = { x: 0, y: 450, width: 64, height: 150 }
    const labels = [label('a', 40, 470)]
    expect(anyOverlap([...boxes(labels, layOutLabels(labels, SCREEN, none)), buttons])).toBe(true)
    const placed = boxes(labels, layOutLabels(labels, SCREEN, none, [buttons]))
    expect(placed).toHaveLength(1)
    expect(anyOverlap([...placed, buttons])).toBe(false)
  })

  it('never lets labels cover each other, and gives the first ones room first', () => {
    const crowd = Array.from({ length: 30 }, (_, i) => label(`p${i}`, 400, 300))
    const placements = layOutLabels(crowd, SCREEN, none)
    expect(anyOverlap(boxes(crowd, placements))).toBe(false)
    expect(placements.size).toBeGreaterThanOrEqual(8)
    expect([...placements.keys()]).toEqual(crowd.slice(0, placements.size).map(({ id }) => id))
  })

  it("doesn't cover another player's pin", () => {
    const [a, b] = [label('a', 400, 300), label('b', 470, 300)]
    const [box] = boxes([a], layOutLabels([a, b], SCREEN, none))
    expect(anyOverlap([...(box ? [box] : []), { ...MARK, x: 470 - 15, y: 300 - 40 }])).toBe(false)
  })

  it('leaves a label where it was while there is room, also when a better spot comes free', () => {
    const [a, b] = [label('a', 400, 300), label('b', 470, 300)]
    const before = layOutLabels([a, b], SCREEN, none)
    const after = layOutLabels([a, { ...b, tip: { x: 700, y: 300 } }], SCREEN, before)
    expect(after.get('a')).toEqual(before.get('a'))
    expect(before.get('a')).not.toEqual(layOutLabels([a], SCREEN, none).get('a'))
  })
})
