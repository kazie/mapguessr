import { expect, it } from 'vitest'
import { withoutSurplusFame } from '../questions/ideas.ts'

it('keeps at most half of the ideas famous', () => {
  const idea = (slot: number, internetFamous: boolean) => ({
    ...{ slot, internetFamous, subject: '', place: '', frameId: 'world', angle: '', why: '' },
  })
  const slots = (...famous: boolean[]) => withoutSurplusFame(famous.map((f, i) => idea(i, f))).map(({ slot }) => slot)
  expect(slots(true, true, true, false).toSorted()).toEqual([0, 3])
  expect(slots(true, false, false)).toHaveLength(3)
})
