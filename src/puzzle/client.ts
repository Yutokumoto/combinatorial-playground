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
