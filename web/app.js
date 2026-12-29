import {connectFlow} from './flow.js'
import {openStorage} from './storage.js'
import {DEFAULT} from './pace.js'

const $ = selector => document.querySelector(selector)
const status = $('#status')
const help = $('#help')
const about = $('#about')
const notice = $('#notice')
const storage = openStorage(message => { $('#storage-status').textContent = message })
let timer

$('#guide').onclick = () => help.showModal()
$('#about-button').onclick = () => { location.hash = 'about' }
// A linkable About page keeps the WebGL viewer and live machine in place.
function route() {
  if (location.hash === '#about') {
    help.close()
    about.showModal()
  } else about.close()
}
about.onclose = () => {
  if (location.hash === '#about') history.replaceState(null,'',location.pathname+location.search)
}
addEventListener('hashchange',route)
route()
$('#reset').onclick = () => {
  if (!confirm('Delete the saved HP 9100B, including all programs, registers and settings? This cannot be undone.')) return
  if (!storage.reset()) return
  history.replaceState(null,'',location.pathname+location.search)
  location.reload()
}
// Keep Enter available for stack lift after clicking a camera button.
addEventListener('click', event => {
  if (event.detail) event.target.closest('button')?.blur()
})
addEventListener('keydown', event => {
  if (help.open || about.open || event.target.tagName === 'SELECT' ||
      (event.key === 'Enter' && event.target.tagName === 'A')) event.stopImmediatePropagation()
}, true)

function showStatus(text, kind) {
  if (status.textContent === text && status.dataset.state === kind) return
  status.textContent = text
  status.dataset.state = kind
}

function failed(message) {
  clearTimeout(timer)
  delete document.body.dataset.ready
  showStatus('Unavailable','error')
  notice.textContent = message
  notice.hidden = false
}

function connect(model, worker, firstState) {
  let ready = false, playing = false, waitingForPoll = false
  const {snapshot:base,pending:replay,...preferences} = storage.saved ?? {
    snapshot:null,pending:[],position:DEFAULT,unlimited:false,playing:false,level:'control'
  }
  const pending = replay.slice()
  let lastRows, lastMode, snapshot = base, position
  function save(immediate = false) {
    if (!ready && !pending.length) return
    const options = ready ? {
      position,unlimited:$('#unlimited').checked,playing,level:$('#stride').value
    } : preferences
    // Copy the queue that belongs to this exact worker snapshot. A reload
    // can interrupt the round trip even on the very first digit.
    const inputs = pending.filter(action => action.type !== 'resume' && action.count === undefined)
    storage.save(snapshot,{...options,pending:inputs},immediate)
  }
  // Collect input in order while the firmware starts.
  function send(action, automatic = false) {
    if (automatic && pending.length) return
    pending.push(action)
    if (!automatic) save(true)
    if (!ready) return
    if (!automatic && !playing) showStatus('Running', 'busy')
    worker.postMessage(action)
  }
  model.setDisplay('','','')
  model.addEventListener('press', ({id}) => send({type:'key',id}))
  model.addEventListener('change', ({id,value}) => send({type:'change',id,value}))
  const updateFlow = connectFlow(send, active => {
    playing = active
    showStatus(playing ? 'Slow speed' : 'Paused', 'ready')
    save(true)
  }, (hz,unlimited,preferred) => {
    position = preferred
    worker.postMessage({type:'speed',hz,unlimited})
    save()
  })
  for (const id of ['#stride','#frequency','#unlimited']) {
    $(id).addEventListener('change',() => save(true))
  }
  model.addEventListener('lid', ({open}) => {
    if (open && document.body.hasAttribute('data-stepping')) send({type:'debug', enabled:false})
  })

  function display({rows, settings, error, message, ticks, flow, busy, running}, action) {
    // The physical controls already reflect any later inputs in the queue.
    // Synchronize them only once the worker has caught up.
    if (!pending.length) {
      for (const [id,value] of Object.entries(settings)) {
        if (model.settings[id] !== value) model.setControl(id,value,false)
      }
      if (!settings.power) showStatus('Off','off')
      else if (running) showStatus('Running','busy')
      else if (error) showStatus(playing ? 'Slow speed · Error' : 'Error','error')
      else if (document.body.hasAttribute('data-stepping')) showStatus(playing ? 'Slow speed' : 'Paused','ready')
      else showStatus(settings.mode ? 'Ready' : 'Program','ready')
    } else if (!playing) showStatus('Running', 'busy')
    // Board 9 can set or clear the lamp before the next display scan.
    model.setErrorLamp(error)
    // A control clock rarely changes what is on the CRT. Don't redraw or
    // re-announce the same three registers on every animation frame.
    if (lastMode !== settings.mode || rows.some((row,i) => row !== lastRows[i])) {
      const lines = rows.map(row => row.replace(/^([+-]) \./, (_,sign) => sign+'0.'))
      model.setDisplay(...lines)
      const names = settings.mode ? 'ZYX' : 'PYX'
      $('#registers').textContent = settings.power
        ? lines.map((line,i) => names[i]+' '+line).join(', ') : ''
      lastMode = settings.mode
      lastRows = rows
    }
    status.title = ticks.toLocaleString()+' firmware clocks'
    // A busy warning expires at the next poll. Other notices (for example
    // PRINT without a printer) must survive the next automatic clock too.
    if (!message && (notice.hidden || (waitingForPoll ? flow?.key || running : action?.type === 'step'))) return
    waitingForPoll = busy
    clearTimeout(timer)
    notice.hidden = !message
    notice.textContent = message
    if (message) timer = setTimeout(() => { notice.hidden = true }, 5000)
  }

  function update(data) {
    if (data.failed) return failed('Unable to run the emulator. Reload the page to try again.')
    let action
    if (ready && !data.continuation) action = pending.shift()
    if (data.limits && base && !data.restored) {
      pending.splice(0,replay.length)
      storage.invalid()
    }
    // Retire a command and install its result together, before any
    // playback or clock callbacks can trigger another save.
    snapshot = data.snapshot
    updateFlow(data, action, data.restored ? preferences : undefined)
    if (!ready) {
      // Queue the restored clock rate before any early panel inputs.
      ready = true
      for (const action of pending) worker.postMessage(action)
      document.body.dataset.ready = ''
    }
    display(data, action)
    if (data.limits) {
      // Start only once the model is ready and the saved clock has been set.
      if (data.running) send({type:'resume'},true)
    } else {
      // Even the first slice of a long CONT is an acknowledged keypress.
      // Only continuous playback and intermediate slices can wait.
      save(!playing || action?.type !== 'step')
    }
  }
  // A slow GPU can take several CPU slices to paint a frame. Draw only
  // the latest intermediate reading, and let input replies, STOP and the
  // final answer supersede any frame that hasn't been painted yet.
  let frame, latest
  worker.onmessage = ({data}) => {
    if (data.continuation && data.running) {
      snapshot = data.snapshot
      save()
      latest = data
      frame ??= requestAnimationFrame(() => {
        frame = undefined
        updateFlow(latest)
        display(latest)
      })
    } else {
      cancelAnimationFrame(frame)
      frame = undefined
      update(data)
    }
  }
  if (firstState) update(firstState)
}

async function start() {
  // Load the viewer and the emulation worker in parallel.
  const worker = new Worker('./worker.js', {type:'module'})
  // Return each disposable profiling snapshot over a private channel. This
  // includes browser message delivery without feeding the probe to the UI.
  const {port1,port2} = new MessageChannel()
  port1.onmessage = ({data}) => {
    if (data) port1.postMessage(data.ticks)
    else port1.close()
  }
  worker.postMessage({type:'profile',saved:storage.saved?.snapshot},[port2])
  let initial
  worker.onmessage = ({data}) => { initial = data }
  worker.onerror = () => failed('Unable to start the emulator. Reload the page to try again.')
  const {model} = await import('./viewer.js')
  connect(model, worker, initial)
}

start().catch(error => {
  if (error.name === 'NotSupportedError') return failed(error.message)
  console.error(error)
  failed('Unable to load the 3D calculator. Reload the page to try again.')
})
