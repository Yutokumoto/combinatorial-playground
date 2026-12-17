import type { Session } from './session'
import type { Question, RequestSpec, Solution } from './types'

export async function prepare(spec: RequestSpec, signal: AbortSignal, timeout = 5000) {
  const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
  const stop = () => {
    worker.terminate()
    signal.removeEventListener('abort', stop)
  }
  signal.addEventListener('abort', stop)
  function send<T>(message: RequestSpec | 'submit') {
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => fail('計算時間の上限に達しました'), timeout)
      const abort = () => fail('計算を中止しました')
      function cleanup() {
        clearTimeout(timer)
        signal.removeEventListener('abort', abort)
      }
      function fail(message: string) {
        cleanup()
        stop()
        reject(new Error(message))
      }
      if (signal.aborted) return abort()
      signal.addEventListener('abort', abort)
      worker.onerror = () => fail('計算用 Worker を起動できませんでした')
      worker.onmessage = ({ data }) => {
        if (data.error) return fail(data.error)
        cleanup()
        resolve(data)
      }
      worker.postMessage(message)
    })
  }
  return send<Question>(spec).then((question) => {
    let result: Promise<Solution> | undefined
    const submit = () => (result ??= send<Solution>('submit').finally(stop))
    return { question, submit, hint: spec.mode === 'Practice' ? submit : undefined }
  })
}
export type Ready = Awaited<ReturnType<typeof prepare>>

// One queue per session and difficulty. Each pending job reserves its board
// before the next job runs. No answer to an unplayed puzzle crosses the boundary.
type Slot = { item: Ready } | { error: unknown }
export class PuzzleQueue {
  private slots: { promise: Promise<Slot>; value?: Ready }[] = []
  private failed = false
  peek() {
    return this.slots[0]?.value
  }
  private tail = Promise.resolve()
  private history: NonNullable<RequestSpec['history']>
  private controller = new AbortController()
  constructor(private readonly initial: Session) {
    this.history = initial.entries.map((e) => ({
      question: e.question,
      ...(e.solution?.profile ? { profile: e.solution.profile } : {}),
    }))
  }
  get cancelled() {
    return this.controller.signal.aborted
  }
  stop() {
    this.controller.abort()
    this.slots = []
  }
  private reserve() {
    const { settings: s, level } = this.initial
    const slot = this.tail
      .then(async (): Promise<Slot> => {
        if (this.cancelled || this.failed) return { error: 'cancelled' }
        const item = await prepare(
          {
            seed: crypto.getRandomValues(new Uint32Array(1))[0]!,
            mode: s.mode,
            game: s.game,
            format: s.format,
            onlyN: s.format === 'all' && !!s.onlyN,
            divisorStage: s.game === 'divisor' ? (s.divisorStage ?? 'mixed') : 'mixed',
            level,
            structure: s.game === 'general' ? (s.structure ?? 'Mixed') : 'Mixed',
            rootPoison: s.game !== 'general' || (s.rootPoison ?? true),
            recent: [],
            history: this.history,
            weights: s.balance.weights[s.division],
          },
          this.controller.signal,
        )
        this.history.push({ question: item.question })
        return { item }
      })
      .catch((error: unknown) => {
        this.failed = true
        return { error }
      })
    const cell: { promise: Promise<Slot>; value?: Ready } = { promise: slot }
    this.tail = slot.then((result) => {
      if ('item' in result) cell.value = result.item
    })
    this.slots.push(cell)
  }
  async take(session: Session) {
    if (this.cancelled || this.initial.id !== session.id || this.initial.level !== session.level)
      throw new Error('古い設定')
    const last = session.entries.at(-1)
    if (last?.solution?.profile && this.history[session.entries.length - 1])
      this.history[session.entries.length - 1]!.profile = last.solution.profile
    while (this.slots.length < 3) this.reserve()
    const slot = await this.slots.shift()!.promise
    if ('error' in slot) throw slot.error
    return slot.item
  }
}
