// All emulator state stays on this thread. A long ROM operation must leave
// the render loop free to animate the keys and camera.
import {createSimulator} from './simulator.js'
import {compile} from './wasm.js'
import {profileLimit,PROBE_LIMIT} from './pace.js'
import {runPanel} from './clock.js'

let profilePort

function closeProfilePort() {
  profilePort?.postMessage(null)
  profilePort?.close()
  profilePort = null
}

// Cold WebGL initialization can occupy the main thread for seconds.
// In that case keep profiling the actual worker and snapshot clone,
// excluding the one-time wait for the viewer to start.
async function deliveryTime(data) {
  const start = performance.now()
  if (!profilePort) {
    structuredClone(data)
    return performance.now()-start
  }
  return new Promise(resolve => {
    const timeout = setTimeout(() => {
      closeProfilePort()
      resolve(0)
    },150)
    profilePort.onmessage = () => {
      clearTimeout(timeout)
      resolve(performance.now()-start)
    }
    profilePort.postMessage(data)
  })
}

async function profile(module) {
  // Run real display/keyboard cycles in a disposable machine. Only the
  // measured limits reach the live controller, never the probe's state.
  // Measure beyond the original clock rate for Unlimited chart playback.
  const maximum = 1 << 20
  const probe = createSimulator(module,maximum)
  const limits = {}
  try {
    probe({type:'debug',enabled:true})
    for (const level of ['control','main']) {
      limits[level] = await profileLimit(async count => {
        const start = performance.now()
        const data = probe({type:'step',level,count})
        if (data.message) throw new Error(data.message)
        const elapsed = performance.now()-start
        return elapsed + await deliveryTime(data)
      },maximum)
    }
    return limits
  } finally {
    closeProfilePort()
  }
}

async function boot(saved) {
  const module = await compile('simulator')
  const limits = await profile(module).catch(error => {
    console.warn('Using the default playback range', error)
    return {control:20,main:20}
  })
  const maxBatch = Math.max(limits.control,limits.main)
  const dispatch = createSimulator(module,maxBatch,PROBE_LIMIT)
  const restored = dispatch.restore(saved)
  const initial = dispatch({type:'init'})
  // Only checkpoint states published to the display, never internal slices.
  function publish(state) {
    const snapshot = dispatch.save()
    self.postMessage({...state,snapshot},[snapshot.buffer])
  }
  const submit = runPanel(dispatch,initial,publish,error => {
    console.error(error)
    self.postMessage({failed:true})
  })
  self.onmessage = ({data}) => submit(data)
  publish({...initial,limits,restored})
}

// Wait for the profiling channel before timing messages. With cached Wasm
// the worker can otherwise finish booting before the first message arrives
// and dispatch "profile" as a calculator command.
self.onmessage = event => {
  profilePort = event.ports[0]
  self.onmessage = null
  boot(event.data?.saved).catch(error => {
    console.error(error)
    self.postMessage({failed: true})
  })
}
