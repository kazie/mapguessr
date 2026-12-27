import type { Phase } from '@mapguessr/shared'
import { winnerLine } from './finalRanking.ts'

/**
 * What a screen reader hears when the game moves on. It names no answer: during a reveal the screen itself brings
 * those, in step with the map.
 */
export function announcement(phase: Phase): string {
  switch (phase.kind) {
    case 'lobby':
      return 'Lobby'
    case 'read':
      return `Question ${phase.round.index + 1} of ${phase.round.count}. ${phase.question.question}`
    case 'guess':
      return phase.hurry ? 'Final countdown. Lock in your pin.' : 'The map is open. Place your pin.'
    case 'reveal':
      return 'Time is up. The answer is coming.'
    case 'final':
      return `Final result. ${winnerLine(phase.ranking)}.`
    default:
      return phase satisfies never
  }
}
