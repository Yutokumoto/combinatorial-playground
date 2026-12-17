import { test, expect, type Page } from '@playwright/test'

const click = (p: Page, name: string) => p.getByRole('button', { name, exact: true }).click()
async function choose(p: Page, ...items: string[]) {
  for (const item of items) await click(p, item)
}

test('fixed controls on different boards, rotation and phone without page scrolling', async ({
  page,
}) => {
  await page.addInitScript(() => {
    let seed = 7123
    const original = crypto.getRandomValues.bind(crypto)
    crypto.getRandomValues = (values) => {
      if (!(values instanceof Uint32Array && values.length === 1)) return original(values)
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      values[0] = seed
      return values
    }
  })
  await page.goto('/')
  await click(page, '調整')
  await page.getByLabel('ライフ').fill('20')
  await choose(page, '適用して戻る', 'Rush', 'チョコ取り', '上級', '勝ち手', 'スタート')
  let i = 1
  for (const [width, height] of [
    [390, 780],
    [740, 355],
    [1280, 800],
    [360, 640],
  ] as const) {
    await page.setViewportSize({ width, height })
    let first: number[] | undefined
    const sizes = new Set<string>()
    for (let j = 0; j < 4; j++) {
      await expect(page.getByText('第 ' + i + ' 問', { exact: true })).toBeVisible()
      const positions = await page.evaluate(() => {
        const controls = document.querySelectorAll(
          '.scorebar strong,.scorebar span,.last,.question button',
        )
        return Array.from(controls, (button) => Math.round(button.getBoundingClientRect().y))
      })
      if (first) expect(positions).toEqual(first)
      first = positions
      sizes.add(String(await page.locator('.piece').count()))
      expect(
        await page.evaluate(
          () =>
            document.documentElement.scrollHeight <= innerHeight &&
            document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true)
      await expect(page.locator('.question .primary')).toBeInViewport({ ratio: 1 })
      await expect(page.locator('.question .link')).toBeInViewport({ ratio: 1 })
      await page.getByRole('button', { name: /スキップ/ }).click()
      i++
    }
    expect(sizes.size).toBeGreaterThan(1)
  }
})

test('instant preference survives reload, dragging does not submit and analysis stays isolated', async ({
  page,
}) => {
  await page.goto('/')
  await click(page, '即時解答')
  await page.reload()
  await expect(page.getByRole('button', { name: '即時解答' })).toHaveAttribute('aria-pressed', 'true')
  await choose(page, 'Rush', '石取り', '勝ち手', '試して考える', 'スタート', '仮想盤面で試す')
  const piece = page.locator('.piece').first()
  await piece.click()
  await click(page, '仮に取る')
  await click(page, '元の盤面に戻って解答')
  const box = (await piece.boundingBox())!
  await page.mouse.move(box.x + 10, box.y + 10)
  await page.mouse.down()
  await page.mouse.move(box.x + 23, box.y + 10)
  await page.mouse.up()
  await expect(page.getByText('第 1 問')).toBeVisible()
  await piece.click()
  await expect(page.getByText('第 2 問')).toBeVisible()
  await expect(page.locator('.last')).toContainText('正解')
  await expect(page.locator('.review,.openReview')).toHaveCount(0)
})

test('PN shortcuts, prefetch, cancel and reconfigure', async ({ page }) => {
  let workers = 0
  page.on('worker', () => workers++)
  await page.goto('/')
  await choose(page, 'Rush', '勝敗予想', 'スタート')
  await expect(page.locator('.board')).toBeVisible()
  await expect.poll(() => workers).toBeGreaterThanOrEqual(3)
  // Wait for the newly mounted controls to be stable before sending each shortcut.
  await page.getByRole('button', { name: '必勝', exact: true }).hover()
  await page.keyboard.press('n')
  await expect(page.getByText('第 2 問')).toBeVisible()
  await page.getByRole('button', { name: '必敗', exact: true }).hover()
  await page.keyboard.press('p')
  await expect(page.getByText('第 3 問')).toBeVisible()
  await click(page, '終了')
  await choose(page, '設定に戻る', 'Practice', 'つながる駒', 'Rooted', '勝ち手', 'スタート')
  await expect(page.getByRole('button', { name: '毒 R' })).toBeVisible()
  await expect(page.locator('.question .primary')).toBeDisabled()
})

for (const expired of [false, true])
  test('post-game review, restore and retry ' + (expired ? 'timeout' : 'skip'), async ({ page }) => {
    await page.goto('/')
    await click(page, '調整')
    await page.getByLabel('ライフ').fill('1')
    await page.getByLabel('Rush 秒数').fill('2')
    await choose(page, '適用して戻る', 'チョコ取り', 'Rush', '勝ち手', 'スタート')
    const pieces = page.locator('.piece')
    await expect(pieces.first()).toBeVisible()
    const ids = await pieces.evaluateAll((ns) => ns.map((n) => n.ariaLabel))
    if (!expired) await page.getByRole('button', { name: /スキップ/ }).click()
    await expect(page.locator('.thumb')).toBeVisible()
    await page.getByLabel('判定で絞り込み').selectOption(expired ? 'time' : 'skip')
    await click(page, '第1問の詳細レビュー')
    await expect(page.getByText(/全勝ち手　/)).toBeVisible()
    expect(await pieces.evaluateAll((ns) => ns.map((n) => n.ariaLabel))).toEqual(ids)
    await page.locator('.piece.winning').first().click()
    await click(page, '仮に取る')
    await expect(page.getByText(/仮想盤面 ・ P ・ Grundy数 0/)).toBeVisible()
    await choose(page, '戻す', 'リセット', '復習に保存', '正解を隠して再挑戦')
    await expect(page.locator('.winning,.comparison,table')).toHaveCount(0)
    await pieces.last().click()
    await click(page, '再解答を確定')
    await expect(page.locator('.comparison')).toContainText('再解答')
    await page.reload()
    await click(page, '試遊記録')
    await page.getByText(/保存した復習/).click()
    await page.locator('details button').first().click()
    await expect(page.locator('.piece.winning').first()).toBeVisible()
  })

test('opens legacy v1 history without trusting the cached answer or changing the original', async ({
  page,
}) => {
  await page.goto('/')
  const id = 'playground.trials.v1'
  const entry = {
    question: {
      id: 'p1-test',
      generator: 'seeded-nim',
      seed: 22,
      game: 'nim',
      format: 'best',
      level: 1,
      rule: '旧盤面',
      parameter: '',
      variants: [
        {
          value: '2',
          board: {
            nodes: ['0:1', '1:1', '1:2'],
            relations: [['1:1', '1:2']],
            piles: [['0:1'], ['1:1', '1:2']],
          },
        },
      ],
    },
    answer: '0:1',
    result: 'wrong',
    elapsed: 3021,
    wait: 30,
    trials: 0,
    hints: 0,
    changes: 0,
    delta: -150,
  }
  const log = JSON.stringify([
    {
      id: 'old',
      created: '2026-12-16',
      versions: { generator: 1, difficulty: 1, rules: 1, scoring: 1 },
      device: 'pointer',
      settings: { mode: 'Rush', division: 'Mental', terms: '一般', balance: {} },
      reason: 'lives',
      entries: [entry],
      score: -150,
      correct: 0,
    },
  ])
  await page.evaluate(([key, value]) => localStorage.setItem(key!, value!), [id, log])
  await page.reload()
  await click(page, '試遊記録')
  await page.getByText('過去の盤面を振り返る').click()
  await page.locator('details button:visible').click()
  await click(page, '第1問の詳細レビュー')
  await expect(page.locator('.piece.winning')).toHaveAttribute('aria-label', '山2・2')
  await expect(page.locator('.piece.mine')).toHaveAttribute('aria-label', '山1・1')
  expect(await page.evaluate((key) => localStorage.getItem(key), id)).toBe(log)
})

test('level change discards prefetched questions and preserves the target of a completion', async ({
  page,
}) => {
  await page.goto('/')
  await click(page, '調整')
  await page.getByLabel('難度上昇間隔').fill('1')
  await choose(page, '適用して戻る', 'チョコ取り', '穴埋め', 'スタート')
  await expect(page.locator('.piece.target').first()).toBeVisible()
  await choose(page, 'ヒント', '正解例を見る')
  const hint = page.getByRole('status')
  await expect(hint).toContainText('正解の例：')
  await click(page, (await hint.innerText()).split('：')[1]!)
  await choose(page, '解答を確定', '次の問題へ')
  await expect(page.locator('.tags')).toContainText('初級')
  await expect(page.locator('.piece.target').first()).toBeVisible()
})
