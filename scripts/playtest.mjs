// Run against a built site, optionally passing an older dist directory.
import { preview } from 'vite'
import { chromium } from '@playwright/test'
const server = await preview({
  build: { outDir: process.argv[2] ?? 'dist' },
  preview: { host: '127.0.0.1', port: 4291, strictPort: true },
})
const browser = await chromium.launch(
  process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {},
)
try {
  const page = await browser.newPage()
  page.setDefaultTimeout(8000)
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
  await page.goto('http://127.0.0.1:4291/')
  const click = (name) => page.getByRole('button', { name, exact: true }).click()
  await click('調整')
  await page.getByLabel('ライフ').fill('40')
  await click('適用して戻る')
  for (const name of ['チョコ取り', '上級', '勝ち手', 'Rush', 'スタート']) await click(name)
  const gaps = []
  let last
  for (let i = 1; i <= 40; i++) {
    await page.getByText('第 ' + i + ' 問', { exact: true }).waitFor()
    if (last) gaps.push((await page.evaluate(() => performance.now())) - last)
    await page.waitForTimeout(400)
    last = await page.getByRole('button', { name: /^スキップ/ }).evaluate((b) => {
      const t = performance.now()
      b.click()
      return t
    })
  }
  await page.getByText('ライフ終了', { exact: true }).waitFor()
  const entries = await page.evaluate(
    () => JSON.parse(localStorage.getItem('playground.trials.v1'))[0].entries,
  )
  const keys = [],
    targets = [],
    forms = {},
    steps = {}
  const canon = (ids) =>
    [
      ids.slice().sort().join(';'),
      ids
        .map((s) => s.split(',').reverse().join(','))
        .sort()
        .join(';'),
    ].sort()[0]
  let adjacent = 0
  for (const { question: q, solution } of entries) {
    const ids = q.variants[0].board.nodes
    keys.push(canon(ids))
    const rows = [...new Set(ids.map((id) => +id.split(',')[0]))].map(
      (y) => ids.filter((id) => id.startsWith(y + ',')).length,
    )
    const form =
      rows[1] === 1
        ? 'hook'
        : Math.min(rows.length, rows[0]) === 2
          ? 'two'
          : new Set(rows).size === 1
            ? 'rectangle'
            : 'other'
    forms[form] = (forms[form] ?? 0) + 1
    const changes = new Set(rows).size - 1
    steps[changes] = (steps[changes] ?? 0) + 1
    const wins = q.variants[0].board
    const dest = solution.answers.map((id) => {
      const [y, x] = id.split(',').map(Number)
      return canon(
        wins.nodes.filter((z) => {
          const [j, i] = z.split(',').map(Number)
          return i < x || j < y
        }),
      )
    })
    if (dest.some((d) => targets.at(-1)?.includes(d))) adjacent++
    targets.push(dest)
  }
  const summary = (list) => ({
    mean: list.reduce((a, b) => a + b, 0) / list.length,
    p95: [...list].sort((a, b) => a - b)[Math.ceil(list.length * 0.95) - 1],
  })
  console.log({
    questions: entries.length,
    exact: new Set(entries.map((e) => JSON.stringify(e.question.variants[0].board.nodes))).size,
    unique: new Set(keys).size,
    forms,
    steps,
    uniqueTargets: new Set(targets.flat()).size,
    adjacent,
    first: entries[0].wait,
    wait: summary(entries.slice(1).map((e) => e.wait)),
    gaps: summary(gaps),
  })
} finally {
  await browser.close()
  await server.close()
}
