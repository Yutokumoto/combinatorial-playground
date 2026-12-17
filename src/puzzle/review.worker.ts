import { inspect, type ReviewRequest } from './review'
self.onmessage = ({ data }: MessageEvent<ReviewRequest>) => {
  try {
    self.postMessage(inspect(data))
  } catch {
    self.postMessage(null)
  }
}
