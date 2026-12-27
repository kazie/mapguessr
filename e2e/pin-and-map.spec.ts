import type { Page } from '@playwright/test'
import { expect, pin, test } from './table.ts'

const ownPin = (page: Page) => page.locator('.maplibregl-marker')

/** The middle of the pin's head, well away from the tip that marks the place. */
async function pinHead(page: Page): Promise<{ x: number; y: number }> {
  const box = await ownPin(page).boundingBox()
  if (!box) throw new Error('There is no pin')
  return { x: box.x + box.width / 2, y: box.y + box.height / 3 }
}

test('a tap on your own pin leaves it where it is', async ({ table }) => {
  const { page } = await table.host('Anna')
  await page.getByRole('button', { name: 'Start the game' }).click()
  await pin(page)
  const before = await pinHead(page)
  await page.mouse.click(before.x, before.y)
  await page.waitForTimeout(300)
  expect(await pinHead(page)).toEqual(before)
})

test('a map whose code did not load comes back with Try again, and the seat is kept', async ({ table }) => {
  const { page } = await table.host('Anna')
  const mapCode = /assets\/GuessMap-.*\.js/
  await page.route(mapCode, (route) => route.fulfill({ status: 404, body: '' }))
  await page.reload()
  await page.getByRole('button', { name: 'Start the game' }).click()
  const tryAgain = page.getByRole('button', { name: 'Try again' })
  await expect(tryAgain).toBeVisible()
  await page.unroute(mapCode)
  await tryAgain.click()
  await pin(page)
  await expect(ownPin(page)).toBeVisible()
  // The browser reports the failed downloads by itself.
  table.problems.length = 0
})
