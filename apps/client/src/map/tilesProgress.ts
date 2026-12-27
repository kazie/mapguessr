/** How far a source is with its tiles. `failed` means that there is nothing to see and nothing left to wait for. */
export type TilesProgress = 'loading' | 'shown' | 'failed'

export type TilesEvent =
  | { kind: 'loaded' }
  /** `isSettled` when the source has no more requests on their way. */
  | { kind: 'failed'; isSettled: boolean }

/** One tile is enough to call the map shown, so a few that fail among others don't raise an alarm. */
export function nextProgress(progress: TilesProgress, event: TilesEvent): TilesProgress {
  switch (event.kind) {
    case 'loaded':
      return 'shown'
    case 'failed':
      return progress !== 'shown' && event.isSettled ? 'failed' : progress
  }
}
