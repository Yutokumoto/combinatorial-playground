import { catalog } from './catalog'
import { certify } from './certify'
let grade: ReturnType<typeof certify> | undefined
self.onmessage = ({ data }) => {
  try {
    if (data.id) {
      const q = catalog.find((x) => x.id === data.id && x.version === data.version)
      if (!q) throw Error('問題が見つかりません')
      grade = certify(q)
      self.postMessage({ ready: true })
    } else if (grade && typeof data.answer === 'string') {
      self.postMessage({ correct: grade(data.answer) })
    } else throw Error('未判定')
  } catch (error) {
    self.postMessage({ error: String(error) })
  }
}
