/** Browsers throw when storage is blocked, as in some private windows. The game must still work then. */

export function readStored(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

export function writeStored(key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
  } catch {
    // The value then lasts as long as the page.
  }
}
