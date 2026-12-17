import { test, expect } from '@playwright/test'
test('Rush presets, cumulative promotion clears prefetch and PB survives reload', async ({
  page: p,
}) => {
  await p.goto('/')
  const click = (name: string) => p.getByRole('button', { name, exact: true }).click()
  await click('Rush')
  await p.getByRole('button', { name: /Blitz/ }).click()
  await expect(p.locator('.rushOptions p')).toContainText('無制限')
  await p.getByRole('button', { name: /Custom/ }).click()
  await p.getByLabel('Rushライフ').selectOption('1')
  await click('石取り')
  await click('直和のGrundy数')
  await click('スタート')
  for (let i = 1; i <= 3; i++) {
    await expect(p.locator('.scorebar strong')).toHaveText('第 ' + i + ' 問')
    const heaps = await p
      .locator('.piece')
      .evaluateAll((nodes) => nodes.map((n) => n.ariaLabel!.split('・')[0]))
    const sg = [...new Set(heaps)].reduce((x, h) => x ^ heaps.filter((n) => n === h).length, 0)
    await p.locator('.sgFields input').fill(String(sg))
    await click('解答を確定')
  }
  await expect(p.locator('.tags')).toContainText('初級')
  await click('スキップ（−1 ライフ）')
  await expect(p.locator('.personal')).toContainText('初記録')
  await p.reload()
  await click('試遊記録')
  await p.getByText('過去の盤面を振り返る').click()
  await p.locator('details button:visible').first().click()
  await expect(p.locator('.personal')).toContainText('同じ条件の推移')
})
