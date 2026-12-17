import { expect, test, type Page } from '@playwright/test'

const click = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click()

test('all 15 combinations allow practice, hints and grading on a narrow touch viewport', async ({
  browser,
}) => {
  const page = await browser.newPage({
    viewport: { width: 375, height: 812 },
    hasTouch: true,
    isMobile: true,
  })
  test.setTimeout(120000)
  await page.goto('/#/puzzle')
  for (const game of ['石取り', 'チョコ取り', 'つながる駒', '複数の山', '倍数取り']) {
    await click(page, game)
    for (const format of ['勝敗予想', '勝ち手', '穴埋め']) {
      await click(page, format)
      await page.getByRole('button', { name: 'スタート' }).tap()
      await expect(page.locator('.board')).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
      await expect(page.getByText('仮想盤面で試す')).toHaveCount(0)
      await click(page, 'ヒント')
      await expect(page.getByRole('status')).toBeVisible()
      if (format === '勝ち手') await page.locator('.piece:not(.poison)').first().tap()
      else await page.locator('.answers button').last().tap()
      if (format !== '勝敗予想') await page.locator('.question .primary').tap()
      await expect(page.getByText(/^正解：/)).toBeVisible()
      await click(page, '練習を終了')
      await click(page, '設定に戻る')
    }
  }
  await click(page, '試遊記録')
  await page.getByLabel('集計単位').selectOption('問題別')
  await expect(page.locator('tbody tr')).toHaveCount(15)
  for (const name of ['JSON', 'CSV']) {
    const download = page.waitForEvent('download')
    await click(page, name)
    expect((await download).suggestedFilename()).toBe('playtest.' + name.toLowerCase())
  }
  await page.close()
})

test('Analysis restores the original board and competition does not reveal solutions', async ({
  page,
}) => {
  await page.goto('/')
  for (const item of ['石取り', '勝ち手', 'Survival', '試して考える', 'スタート'])
    await click(page, item)
  const pieces = page.locator('.piece')
  await expect(pieces.first()).toBeVisible()
  const original = await pieces.evaluateAll((ns) => ns.map((n) => n.getAttribute('aria-label')))
  expect(original.length).toBeGreaterThan(1)
  await click(page, '仮想盤面で試す')
  await pieces.first().click()
  await click(page, '目印')
  await expect(page.locator('.marked')).toHaveCount(1)
  await click(page, '仮に取る')
  await expect(page.locator('.question .primary')).toBeDisabled()
  expect(await pieces.count()).toBeLessThan(original.length)
  await click(page, '戻す')
  await expect(pieces).toHaveCount(original.length)
  await pieces.first().click()
  await click(page, '仮に取る')
  await click(page, '元の盤面に戻って解答')
  expect(await pieces.evaluateAll((ns) => ns.map((n) => n.getAttribute('aria-label')))).toEqual(original)
  await expect(page.locator('.marked')).toHaveCount(0)
  await expect(page.getByText(/ヒント|正解：|解析を|Grundy/)).toHaveCount(0)
  await pieces.first().click()
  await page.locator('.question .primary').dblclick()
  await expect(page.getByText('第 2 問')).toBeVisible()
  await click(page, '終了')
  await expect(page.locator('tbody tr')).toHaveCount(2)
})

test('tuned Rush expires without automatic analysis or simulation', async ({ page }) => {
  await page.goto('/')
  await click(page, '調整')
  await page.getByLabel('Rush 秒数').fill('2')
  await click(page, '適用して戻る')
  for (const name of ['Rush', '勝敗予想', 'スタート']) await click(page, name)
  await expect(page.locator('.board')).toBeVisible()
  await expect(page.getByText(/仮に取る|ヒント|目印|仮想盤面|正解：|解析を/)).toHaveCount(0)
  await expect(page.getByText('タイムアップ')).toBeVisible()
  await expect(page.getByRole('cell', { name: '時間切れ' })).toBeVisible()
})

test('stalled Worker is terminated on cancel and on timeout, with a clean retry', async ({ page }) => {
  await page.addInitScript(() => {
    const Original = window.Worker
    let created = 0
    window.Worker = class extends Original {
      n = ++created
      override postMessage(message: unknown) {
        if (this.n > 2) super.postMessage(message)
      }
      override terminate() {
        sessionStorage.setItem('terminated', String(this.n))
        super.terminate()
      }
    }
  })
  await page.goto('/')
  await click(page, 'スタート')
  await click(page, '計算を中止')
  expect(await page.evaluate(() => sessionStorage.getItem('terminated'))).toBe('1')
  await click(page, 'もう一度')
  await expect(page.getByRole('alert')).toContainText('計算時間の上限', { timeout: 8000 })
  expect(await page.evaluate(() => sessionStorage.getItem('terminated'))).toBe('2')
  await click(page, 'もう一度')
  await expect(page.locator('.board')).toBeVisible()
})

test('only the public puzzle is sent to the competition UI until a single submission', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const Original = window.Worker
    window.Worker = class extends Original {
      constructor(url: string | URL, options?: WorkerOptions) {
        super(url, options)
        this.addEventListener('message', (e) =>
          sessionStorage.setItem('payload', JSON.stringify(e.data)),
        )
      }
    }
  })
  await page.goto('/#/puzzle')
  await click(page, '調整')
  await page.getByLabel('ライフ').fill('1')
  await click(page, '適用して戻る')
  for (const name of ['Survival', '勝敗予想', 'スタート']) await click(page, name)
  await expect(page.locator('.board')).toBeVisible()
  const payload = await page.evaluate(() => sessionStorage.getItem('payload'))
  expect(payload).toContain('"variants"')
  expect(payload).not.toMatch(/answers|solution|features|"sg"|"pn"|"wins"/)
  await click(page, 'スキップ（−1 ライフ）')
  await expect(page.getByText('ライフ終了')).toBeVisible()
  await page.reload()
  await click(page, '試遊記録')
  await expect(page.locator('tbody tr')).toHaveCount(1)
})
