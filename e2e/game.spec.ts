import type { Page } from '@playwright/test'
import { expect, expectNoSidewaysScroll, LAPTOP, lockButton, nextButton, pin, test, TV } from './table.ts'

const choose = (page: Page, group: string, option: string) =>
  page.getByRole('group', { name: group }).getByText(option, { exact: true }).click()

/** Skips the break. Returns whether that was the last question. */
async function goOn(host: Page): Promise<boolean> {
  const next = nextButton(host)
  await expect(next).toBeEnabled()
  const last = (await next.innerText()).includes('final')
  await next.click()
  return last
}

test('three friends play a battle with every extra on, and look back at it', async ({ table }) => {
  test.slow()
  const { page: anna, code } = await table.host('Anna')
  const [bo, cim] = await Promise.all([table.join('Bo', code), table.join('Cim', code)])
  await expect(anna.getByText('Cim')).toBeVisible()
  await choose(anna, 'Questions', '5')
  await anna.getByText('Extras and timing').click()
  await choose(anna, 'Speed bonus', 'On')
  await choose(anna, 'Confidence circle', 'On')
  await choose(anna, 'Time to talk after an answer', 'Host decides')
  await anna.getByRole('button', { name: 'Start the game' }).click()

  for (let last = false, round = 0; !last; round++) {
    await Promise.all([pin(anna, -40), pin(bo), pin(cim, 40)])
    await bo.getByText('Large').click()
    if (round === 0) await expectNoSidewaysScroll(bo)
    await lockButton(anna).click()
    await expect(anna.getByText('You have locked in')).toBeVisible()
    await expect(cim.getByText('Last seconds')).toBeHidden()
    await lockButton(bo).click()
    await expect(cim.getByText('Last seconds')).toBeVisible()
    await lockButton(cim).click()
    await expect(nextButton(anna)).toBeDisabled()
    await expect(bo.getByRole('region', { name: 'Your result' })).toContainText('points')
    if (round === 0) await expectNoSidewaysScroll(bo)
    last = await goOn(anna)
  }

  await expect(bo.getByRole('heading', { name: /wins?$/ })).toBeVisible()
  const [recap] = await Promise.all([
    bo.context().waitForEvent('page'),
    bo.getByRole('link', { name: 'See all questions and answers' }).click(),
  ])
  await expect(recap).toHaveURL(/\/game\//)
  await expect(recap.locator('canvas')).toHaveCount(1)
})

test('one person plays alone on flat maps, and the game moves on by itself', async ({ table }) => {
  const { page } = await table.host('Solo')
  await choose(page, 'Questions', '5')
  await page.getByText('Extras and timing').click()
  await choose(page, 'Globe', 'Off')
  await page.getByRole('button', { name: 'Start the game' }).click()
  for (let round = 1; round <= 5; round++) {
    await expect(page.getByText(`Question ${round} of 5`, { exact: true })).toBeVisible()
    await pin(page)
    await lockButton(page).click()
  }
  await expect(page.getByRole('button', { name: 'Play again' })).toBeVisible()
})

test('a hosted game waits for its host, with a TV in the room', async ({ table }) => {
  const { page: host, code } = await table.host('Kim')
  const [guest, tv] = await Promise.all([table.join('Robin', code), table.open('TV', `/screen/${code}`, TV)])
  await expect(tv.getByRole('heading', { name: code })).toBeVisible()
  await choose(host, 'Who plays', 'All but the host')
  await choose(host, 'Questions', '5')
  await host.getByRole('button', { name: 'Start the game' }).click()

  const openMap = host.getByRole('button', { name: 'Open the map' })
  await expect(openMap).toBeVisible()
  await guest.waitForTimeout(2000)
  await expect(guest.locator('canvas')).toBeHidden()
  await openMap.click()

  await pin(guest)
  await expect(host.locator('canvas')).toBeHidden()
  await expect(tv.locator('.maplibregl-marker')).toHaveCount(0)
  await host.getByRole('button', { name: /^Hurry/ }).click()
  await expect(tv.getByText('Last seconds')).toBeVisible()
  await lockButton(guest).click()

  await expect(nextButton(host)).toBeEnabled()
  await expect(tv.locator('.maplibregl-marker').first()).toBeVisible()
  await guest.waitForTimeout(6000)
  await expect(nextButton(host)).toBeVisible()
  await nextButton(host).click()
  await expect(openMap).toBeVisible()
})

test('a reload in the middle of a question keeps your seat and your pin', async ({ table }) => {
  const { page: anna, code } = await table.host('Anna', LAPTOP)
  const bo = await table.join('Bo', code)
  await anna.getByRole('button', { name: 'Start the game' }).click()
  await pin(bo)
  await bo.waitForTimeout(500)
  await bo.reload()
  await expect(lockButton(bo)).toBeEnabled()
  await expect(bo.locator('.maplibregl-marker')).toBeVisible()
  await lockButton(bo).click()
  await expect(bo.getByText('You have locked in')).toBeVisible()
})
