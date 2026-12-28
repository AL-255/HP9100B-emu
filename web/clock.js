import {CLOCK_HZ, FRAME} from './pace.js'

// Pace completed work in the worker, including the display scan before
// each key and the last partial slice. Carry timer rounding across slices,
// but never bank a long stall (e.g. a laptop sleeping) as extra CPU time.
export function clockDeadline(previous, start, ticks, hz = CLOCK_HZ) {
  const base = start - previous > FRAME ? start : previous
  return base + 1000 * ticks / hz
}

const resume = {type:'resume'}

export function runPanel(dispatch, initial, publish, failed) {
  const queue = []
  let state = initial, active = false, hz = CLOCK_HZ, wake, waitingForTick
  // Use an ordinary message task, at the same priority as panel input.
  // Repeated scheduler.yield() continuations can starve STOP in Chromium.
  const turn = new MessageChannel()
  function yieldToPanel() {
    return new Promise(resolve => {
      turn.port1.onmessage = resolve
      turn.port2.postMessage(null)
    })
  }

  async function waitUntil(deadline, beforeTick) {
    waitingForTick = beforeTick
    let remaining
    while ((remaining = deadline-performance.now()) > 0) {
      const interrupted = await new Promise(resolve => {
        const timer = setTimeout(resolve,Math.ceil(remaining))
        wake = () => { clearTimeout(timer); resolve(true) }
      })
      wake = undefined
      if (interrupted) return false
    }
    return true
  }

  async function drain() {
    active = true
    let deadline = performance.now(), lastUpdate = deadline
    do {
      const action = queue.shift()
      const request = action ?? resume
      const chart = request.type === 'debug' ? request.enabled : !!state.flow
      // The chart schedules traced batches itself. Explicit jumps like
      // Finish key use the original hardware speed unless unlimited.
      const rate = chart ? CLOCK_HZ : hz
      const before = state.ticks
      if (request.type === 'step' || hz === Infinity) {
        state = dispatch(request)
        deadline = performance.now()
      } else if (1000/rate > FRAME) {
        // Below one clock per frame, wait BEFORE executing the next
        // tick so power, debug and speed changes can interrupt the wait.
        if (!action) {
          const next = deadline + 1000/rate
          if (!await waitUntil(next,true)) continue
          const now = performance.now()
          deadline = now-next > FRAME ? now : next
        }
        state = dispatch({...request,runSlice:action ? 0 : 1})
      } else {
        const start = performance.now()
        const runSlice = Math.ceil(rate*FRAME/1000)
        state = dispatch({...request,runSlice})
        deadline = clockDeadline(deadline,start,Math.max(0,state.ticks-before),rate)
        if (!await waitUntil(deadline,false)) deadline = performance.now()
      }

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
      const next = action.unlimited ? Infinity : Math.min(CLOCK_HZ,Math.max(1,action.hz ?? CLOCK_HZ))
      if (next !== hz) {
        hz = next
        wake?.()
      }
      return
    }
    queue.push(action)
    if (waitingForTick) wake?.()
    if (!active) drain().catch(failed)
  }
}
