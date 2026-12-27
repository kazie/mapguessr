const ARMS = 'M16 4v6M16 22v6M4 16h6M22 16h6'
const stroke = (color: string, width: number) => `<path d="${ARMS}" stroke="${color}" stroke-width="${width}"/>`
const dot = (color: string, radius: number) => `<circle cx="16" cy="16" r="${radius}" fill="${color}"/>`

/**
 * A CSS cursor for placing a pin: a crosshair in the player's colour. The system's own is one pixel thin and gets lost
 * on a map. White within black shows on every theme. Browsers drop cursors over 32 px near the edge of the window.
 */
export function aimCursor(color: string): string {
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" stroke-linecap="round">' +
    [
      stroke('#000', 7),
      dot('#000', 3.75),
      stroke('#fff', 5.5),
      dot('#fff', 3),
      stroke(color, 3.25),
      dot(color, 1.75),
    ].join('') +
    '</svg>'
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") 16 16, crosshair`
}
