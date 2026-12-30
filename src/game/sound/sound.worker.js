// Makes every sound away from the game's own thread, so nothing ever stutters for it.
import { SOUND } from './make.js'

self.onmessage = ({ data }) => {
  for (const id of data) {
    const samples = SOUND[id]()
    self.postMessage({ id, samples }, [samples.buffer])
  }
  self.close()
}
