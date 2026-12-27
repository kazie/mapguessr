/** An error whose message never holds question content, so it may be printed. */
export class SafeError extends Error {
  override name = 'SafeError'
}

/** The Claude account has reached a usage limit. Everything finished so far is saved. */
export class UsageLimitError extends SafeError {
  override name = 'UsageLimitError'
}
