import { expect, test as base, type Browser, type Page } from '@playwright/test'

export const PHONE = { width: 360, height: 740 }
export const LAPTOP = { width: 1280, height: 800 }
export const TV = { width: 1920, height: 1080 }

/** Everyone around the table, each with a browser of their own. */
export class Table {
  private readonly browser: Browser
  private readonly origin: string
  /** Page errors, console errors and requests to other hosts. */
  readonly problems: string[] = []

  constructor(browser: Browser, origin: string) {
    this.browser = browser
    this.origin = origin
  }

  async open(who: string, path: string, viewport = PHONE): Promise<Page> {
    const context = await this.browser.newContext({ viewport, baseURL: this.origin })
    const page = await context.newPage()
    page.on('pageerror', (error) => this.problems.push(`${who}: ${error.message}`))
    page.on('console', (message) => {
      if (message.type() === 'error') this.problems.push(`${who}: ${message.text()}`)
    })
    page.on('request', (request) => {
      const { protocol, host } = new URL(request.url())
      if (protocol.startsWith('http') && host !== new URL(this.origin).host) {
        this.problems.push(`${who}: request to ${host}`)
      }
    })
    await page.goto(path)
    return page
  }

  async host(name: string, viewport = LAPTOP): Promise<{ page: Page; code: string }> {
    const page = await this.open(name, '/', viewport)
    await page.getByRole('button', { name: 'Host a new game' }).click()
    await takeSeat(page, name)
    await expect(page.getByRole('button', { name: 'Start the game' })).toBeVisible()
    const code = new URL(page.url()).pathname.split('/').at(-1) ?? ''
    return { page, code }
  }

  async join(name: string, code: string): Promise<Page> {
    const page = await this.open(name, `/room/${code}`)
    await takeSeat(page, name)
    return page
  }

  async clear(): Promise<void> {
    await Promise.all(this.browser.contexts().map((context) => context.close()))
  }
}

async function takeSeat(page: Page, name: string): Promise<void> {
  await page.getByLabel('Your name').fill(name)
  await page.keyboard.press('Enter')
}

export const lockButton = (page: Page) => page.getByRole('button', { name: /^(Lock in|Tap the map)/ })
export const nextButton = (page: Page) => page.getByRole('button', { name: /^(Next question|Show the final result)/ })

/** Pins near the middle of the map, `offset` pixels to the side so that players differ. */
export async function pin(page: Page, offset = 0): Promise<void> {
  const canvas = page.locator('canvas')
  // The map can still be the last screen's, or have no size yet.
  await expect(async () => {
    const box = await canvas.boundingBox()
    if (!box) throw new Error('The map has no size')
    await canvas.click({ position: { x: box.width / 2 + offset, y: box.height / 2 }, timeout: 5000 })
    await expect(lockButton(page)).toBeEnabled({ timeout: 2000 })
  }).toPass()
}

export async function expectNoSidewaysScroll(page: Page): Promise<void> {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
}

export const test = base.extend<{ table: Table }>({
  table: async ({ browser, baseURL }, use) => {
    if (!baseURL) throw new Error('playwright.config.ts sets no baseURL')
    const table = new Table(browser, baseURL)
    await use(table)
    await table.clear()
    expect(table.problems).toEqual([])
  },
})
export { expect }
