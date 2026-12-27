import type { Ranked } from '@mapguessr/shared'
import { formatNumber } from './format.ts'

/** What to say in place of a ranking of one. The reader may be the host, or someone who came too late to play. */
export function onlyScoreLine({ id, name, score }: Ranked, youId: string | null): string {
  return `${id === youId ? 'You' : name} scored ${formatNumber(score)} points.`
}

export function winnerLine(ranking: readonly Ranked[]): string {
  if (ranking.length < 2) return 'The game is over'
  const winners = ranking.filter(({ place }) => place === 1)
  return winners.length === 1 ? `${winners[0]?.name} wins` : `${winners.length} players share the win`
}
