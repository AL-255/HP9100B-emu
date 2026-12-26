// A frame is also the default step duration. Give sub-frame intervals
// 40% of the track so they remain selectable even on a phone.
export const FRAME = 1000/60
export const DEFAULT = 400

export function delayMs(position) {
  if (position <= DEFAULT) {
    const rate = Math.round(60 * 20 ** (1 - position/DEFAULT))
    return 1000/rate
  }
  const ms = FRAME * 60 ** ((position-DEFAULT)/(1000-DEFAULT))
  return ms >= 100 ? Math.round(ms/10)*10 : Math.round(ms*10)/10
}

export function describeDelay(ms) {
  if (ms < FRAME) return parseFloat(ms.toFixed(3))+' ms'
  return (ms/1000).toFixed(4).replace(/0{1,3}$/, '')+' s'
}

// The worker gets one request per display interval. Carry the fractional
// part in sixtieths, so e.g. 90 steps/s alternates between 1 and 2.
export function playbackPace(position) {
  const ms = delayMs(position)
  const rate = ms < FRAME ? Math.round(1000/ms) : 60
  let remainder = 0
  return {
    interval: Math.max(FRAME,ms),
    nextCount() {
      remainder += rate
      const count = Math.floor(remainder/60)
      remainder %= 60
      return count
    }
  }
}
