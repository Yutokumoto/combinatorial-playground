import { expect, test } from '@playwright/test'

for (const width of [390, 1280]) {
  test('fixed core example at width ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    await page.goto('/#/core')
    await expect(page.getByRole('img')).toBeVisible()
    const answer = page.getByText('必勝（N） · Grundy数 3 · 勝ち手 C')
    await expect(answer).toHaveCount(0)
    await page.getByRole('button', { name: 'この例を解析する' }).click()
    await expect(answer).toBeVisible()
    await page.getByRole('button', { name: '解析を閉じる' }).click()
    await expect(answer).toHaveCount(0)
  })
}
