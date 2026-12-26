const FPS = 60
export const FRAME = 1000/FPS
// Integer positions put every power of ten on an exact slider tick.
const DECADE = 100
export const DEFAULT = 4 * DECADE // 10 kHz, or 100 µs per step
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

export function maxPosition(limit) {
  return Math.ceil(DECADE * Math.log10(FPS * limit))
}

export function frequencyAt(position, limit) {
  // Only the final tick needs clipping to the measured batch size.
  return Math.min(10 ** (position/DECADE), FPS * limit)
}

export function describeFrequency(hz) {
  const value = Number(hz.toPrecision(3))
  if (value >= 1e6) return value/1e6+' MHz'
  if (value >= 1e3) return value/1e3+' kHz'
  return value+' Hz'
}

// Below 60 Hz, send a single step at its own deadline. Above 60 Hz,
// carry the fractional part between frames (10 kHz gives 166, 167, 167).
export function playbackPace(hz) {
  const rate = Math.max(FPS,hz)
  let remainder = 0
  return {
    interval: Math.max(FRAME,1000/hz),
    nextCount() {
      remainder += rate
      const count = Math.floor(remainder/FPS)
      remainder %= FPS
      return count
    }
  }
}
