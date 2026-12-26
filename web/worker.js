// All emulator state stays on this thread. A long ROM operation must leave
// the render loop free to animate the keys and camera.
import {loadPyodide} from './runtime/pyodide.mjs'
import {profileLimit,PROBE_LIMIT} from './pace.js'

let profilePort
self.onmessage = event => { profilePort = event.ports[0] }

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

async function profile(py) {
  // Run real display/keyboard cycles in a disposable machine. Only the
  // measured limits reach the live controller, never the probe's state.
  const probe = py.runPython('Controller(max_batch='+PROBE_LIMIT+').dispatch')
  const limits = {}
  try {
    probe('{"type":"debug","enabled":true}')
    for (const level of ['control','main']) {
      limits[level] = await profileLimit(async count => {
        const start = performance.now()
        const data = JSON.parse(probe(JSON.stringify({type:'step',level,count})))
        if (data.message) throw new Error(data.message)
        const elapsed = performance.now()-start
        return elapsed + await deliveryTime(data)
      })
    }
    return limits
  } finally {
    probe.destroy()
    closeProfilePort()
  }
}

async function boot() {
  const [py, files] = await Promise.all([
    loadPyodide({indexURL: new URL('runtime/', self.location.href).href}),
    fetch('./firmware.json').then(response => {
      if (!response.ok) throw new Error('Missing firmware')
      return response.json()
    })
  ])
  py.FS.mkdir('hp9100b')
  for (const [name, contents] of Object.entries(files)) py.FS.writeFile(name, contents)
  py.runPython('from controller import Controller')
  const limits = await profile(py).catch(error => {
    console.warn('Using the default playback range', error)
    return {control:20,main:20}
  })
  const maxBatch = Math.max(limits.control,limits.main)
  const dispatch = py.runPython('Controller(max_batch='+maxBatch+').dispatch')
  self.onmessage = ({data}) => {
    try {
      self.postMessage(JSON.parse(dispatch(JSON.stringify(data))))
    } catch (error) {
      console.error(error)
      self.postMessage({failed: true})
    }
  }
  self.postMessage({...JSON.parse(dispatch('{"type":"init"}')),limits})
}

boot().catch(error => {
  console.error(error)
  self.postMessage({failed: true})
})
