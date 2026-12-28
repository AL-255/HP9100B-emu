import {CLOCK_HZ, FRAME} from './pace.js'

// Pace completed work in the worker, including the display scan before
// each key and the last partial slice. Carry timer rounding across slices,
// but never bank a long stall (e.g. a laptop sleeping) as extra CPU time.
export function clockDeadline(previous, start, ticks) {
  const base = start - previous > FRAME ? start : previous
  return base + 1000 * ticks / CLOCK_HZ
}

const resume = {type:'resume'}

export function runPanel(dispatch, initial, publish, failed) {
  const queue = []
  let state = initial, active = false, unlimited = false, wake
  // Use an ordinary message task, at the same priority as panel input.
  // Repeated scheduler.yield() continuations can starve STOP in Chromium.
  const turn = new MessageChannel()
  function yieldToPanel() {
    return new Promise(resolve => {
      turn.port1.onmessage = resolve
      turn.port2.postMessage(null)
    })
  }

  async function drain() {
    active = true
    let deadline = performance.now(), lastUpdate = deadline
    do {
      const action = queue.shift()
      const start = performance.now(), before = state.ticks
      state = dispatch(action ?? resume)
      // Flow Chart schedules its own individual steps and traced batches.
      // Finish key and closing the chart return to normal CPU timing.
      if (!unlimited && action?.type !== 'step') {
        deadline = clockDeadline(deadline,start,Math.max(0,state.ticks-before))
        let remaining
        while (!unlimited && (remaining = deadline-performance.now()) > 0) {
          await new Promise(resolve => {
            const timer = setTimeout(resolve,Math.ceil(remaining))
            wake = () => { clearTimeout(timer); resolve() }
          })
          wake = undefined
        }
      } else deadline = performance.now()

      // Always answer each input in order. Coalesce only intermediate
      // program displays, so Unlimited cannot flood the render thread.
      const now = performance.now()
      if (action || !state.running || now-lastUpdate >= FRAME-.5) {
        publish(action ? state : {...state,continuation:true})
        lastUpdate = now
      }
      if (state.running && !queue.length) await yieldToPanel()
    } while (state.running || queue.length)
    active = false
  }

  return action => {
    if (action.type === 'speed') {
      unlimited = action.unlimited
      if (unlimited) wake?.()
      return
    }
    queue.push(action)
    if (!active) drain().catch(failed)
  }
}
