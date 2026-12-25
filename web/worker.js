// All emulator state stays on this thread. A long ROM operation must leave
// the render loop free to animate the keys and camera.
import {loadPyodide} from './runtime/pyodide.mjs'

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
  const dispatch = py.runPython('from controller import Controller\nController().dispatch')
  self.onmessage = ({data}) => {
    try {
      self.postMessage(JSON.parse(dispatch(JSON.stringify(data))))
    } catch (error) {
      console.error(error)
      self.postMessage({failed: true})
    }
  }
  self.postMessage(JSON.parse(dispatch('{"type":"init"}')))
}

boot().catch(error => {
  console.error(error)
  self.postMessage({failed: true})
})
