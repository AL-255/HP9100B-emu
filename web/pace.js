// A frame is also the default step duration. Give sub-frame intervals
// 40% of the track so they remain selectable even on a phone.
export const FRAME = 1000/60
export const DEFAULT = 400
// Stop probe growth on privacy-rounded timers. This guard is well beyond
// the number of control clocks that fit into a display refresh.
export const PROBE_LIMIT = 1 << 24

export async function profileLimit(sample) {
  // The probe includes the worker round trip. Reserve the rest of each
  // frame for the two sheets, register tables, WebGL and timing variation.
  const budget = FRAME * .6
  let count = 20
  await sample(count) // warm up WASM and the message channel
  let elapsed
  for (;;) {
    elapsed = Math.min(await sample(count),await sample(count))
    if (elapsed >= budget/2 || count >= PROBE_LIMIT) break
    count = Math.min(count*4,PROBE_LIMIT)
  }
  if (!(elapsed > 0)) return 20
  // Validate the estimate across different sections of the ROM loop.
  count = Math.max(1,Math.min(PROBE_LIMIT,Math.floor(count*budget/elapsed)))
  const times = []
  for (let i=0; i<7; i++) times.push(await sample(count))
  const upper = times.sort((a,b) => a-b)[5]
  if (!(upper > 0)) return 20
  return Math.max(1, Math.min(PROBE_LIMIT, Math.floor(count*budget/upper)))
}

export function delayMs(position, limit=20) {
  if (position <= DEFAULT) {
    // Keep the original 1/1200 s setting reachable halfway along the
    // fast range even when a device can execute thousands per frame.
    const fast = 1-position/DEFAULT
    const steps = limit <= 20 ? limit ** fast :
      fast <= .5 ? 20 ** (2*fast) : 20 * (limit/20) ** (2*fast-1)
    return 1000/Math.round(60*steps)
  }
  const ms = FRAME * 60 ** ((position-DEFAULT)/(1000-DEFAULT))
  return ms >= 100 ? Math.round(ms/10)*10 : Math.round(ms*10)/10
}

export function describeDelay(ms) {
  if (ms < .001) return parseFloat((ms*1e6).toPrecision(3))+' ns'
  if (ms < .1) return parseFloat((ms*1000).toPrecision(3))+' µs'
  if (ms < FRAME) return parseFloat(ms.toFixed(3))+' ms'
  return (ms/1000).toFixed(4).replace(/0{1,3}$/, '')+' s'
}

// The worker gets one request per display interval. Carry the fractional
// part in sixtieths, so e.g. 90 steps/s alternates between 1 and 2.
export function playbackPace(position,limit) {
  const ms = delayMs(position,limit)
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
