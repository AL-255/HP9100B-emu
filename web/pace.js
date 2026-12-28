const FPS = 60
export const FRAME = 1000/FPS
// Integer positions put every power of ten on an exact slider tick.
export const DECADE = 100
export const DEFAULT = 4 * DECADE // 10 kHz, or 100 µs per step
// HP control logic drawing D-09100-66551, p. 6 of the factory schematics.
// A ROM clock is 560 ns + 280 ns, or three crystal periods.
const PERIOD_NS = 840
export const CLOCK_HZ = 1e9 / PERIOD_NS
export const PROBE_LIMIT = Math.ceil(CLOCK_HZ / FPS)

export async function profileLimit(sample, maximum = PROBE_LIMIT) {
  // The probe includes the worker round trip. Reserve the rest of each
  // frame for the two sheets, register tables, WebGL and timing variation.
  const budget = FRAME * .6
  let count = 20
  await sample(count) // warm up WASM and the message channel
  let elapsed
  for (;;) {
    elapsed = Math.min(await sample(count),await sample(count))
    if (elapsed >= budget/2 || count >= maximum) break
    count = Math.min(count*4,maximum)
  }
  // Validate the estimate across different sections of the ROM loop.
  if (elapsed > 0) count = Math.max(1,Math.min(maximum,Math.floor(count*budget/elapsed)))
  const times = []
  for (let i=0; i<7; i++) times.push(await sample(count))
  const upper = times.sort((a,b) => a-b)[5]
  if (!(upper > 0)) return 20
  return Math.max(1, Math.min(maximum, Math.floor(count*budget/upper)))
}

function ceiling(limit) {
  return Math.min(CLOCK_HZ,FPS*limit)
}

export function maxPosition(limit) {
  return Math.ceil(DECADE * Math.log10(ceiling(limit)))
}

export function frequencyAt(position, limit) {
  return Math.min(10 ** (position/DECADE), ceiling(limit))
}

// A drag within five pixels of a decade settles on the marked rate. Leave
// room for the hardware endpoint even when it is close to the last mark.
export function detent(position, max, width) {
  const mark = Math.round(position/DECADE)*DECADE
  const distance = Math.abs(position-mark)
  if (mark >= max || distance >= max-position) return position
  return distance <= Math.min(15,5*max/width) ? mark : position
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
  const rate = Math.min(CLOCK_HZ,Math.max(FPS,hz))
  let remainder = 0, clockRemainder = 0, tickBudget = 0
  // Keep the fractional clock in integer nanosecond units. Exactly 63
  // frames at full speed consume 1,250,000 control clocks.
  function nextClockBudget() {
    clockRemainder += 1e9
    const count = Math.floor(clockRemainder/(PERIOD_NS*FPS))
    clockRemainder %= PERIOD_NS*FPS
    return count
  }
  return {
    interval: Math.max(FRAME,1000/hz),
    get tickBudget() { return tickBudget },
    nextCount() {
      tickBudget = nextClockBudget()
      if (rate === CLOCK_HZ) return tickBudget
      remainder += rate
      const count = Math.floor(remainder/FPS)
      remainder %= FPS
      return count
    }
  }
}
