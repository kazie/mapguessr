import { revealTimeline, type PhaseOf, type RoomView } from '@mapguessr/shared'
import { computed } from 'vue'
import { useNow } from '@/connection/serverClock.ts'
import { revealPins } from '@/lib/revealPins.ts'
import { standings } from '@/lib/standings.ts'
import { hasReached, revealProgress, type RevealStage } from '@/map/revealProgress.ts'

/** What a reveal may show at this moment, for the phone and the TV alike. */
export function useReveal(view: () => RoomView, phase: () => PhaseOf<'reveal'>) {
  const now = useNow()
  const pins = computed(() => revealPins(phase().results, view().players))
  const progress = computed(() => revealProgress(now.value - phase().startedAt, pins.value.length))
  // The progress is new on every frame. These two only change when there is something else to show.
  const stage = computed(() => progress.value.stage)
  const landedCount = computed(() => progress.value.landed)
  const isLast = computed(() => phase().round.index === phase().round.count - 1)

  return {
    pins,
    reached: (target: RevealStage) => hasReached(stage.value, target),
    /** Players whose pins have dropped, the latest first. */
    landed: computed(() => pins.value.slice(0, landedCount.value).reverse()),
    closest: computed(() => pins.value.at(-1)),
    standings: computed(() =>
      standings(
        view().players.filter(({ plays }) => plays),
        phase().results,
      ),
    ),
    /** When the points count up, in server time. */
    counting: computed(() => {
      const { pointsAt, end } = revealTimeline(pins.value.length)
      return { from: phase().startedAt + pointsAt, until: phase().startedAt + end }
    }),
    isLast,
    nextLabel: computed(() => (isLast.value ? 'Final result in' : 'Next question in')),
  }
}
