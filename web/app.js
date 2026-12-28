import {connectFlow} from './flow.js'

const $ = selector => document.querySelector(selector)
const status = $('#status')
const help = $('#help')
const notice = $('#notice')
const unlimited = $('#unlimited')
let timer

$('#guide').onclick = () => help.showModal()
// Keep Enter available for stack lift after clicking a camera button.
addEventListener('click', event => {
  if (event.detail) event.target.closest('button')?.blur()
})
addEventListener('keydown', event => {
  if (help.open || event.target.tagName === 'SELECT') event.stopImmediatePropagation()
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
  let lastRows, lastMode
  const pending = []
  // Collect input in order while the firmware starts.
  function send(action, automatic = false) {
    if (automatic && pending.length) return
    pending.push(action)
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
  })
  unlimited.onchange = () => worker.postMessage({type:'speed',unlimited:unlimited.checked})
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
    if (ready) {
      if (!data.continuation) action = pending.shift()
    } else {
      ready = true
      unlimited.disabled = false
      for (const action of pending) worker.postMessage(action)
      document.body.dataset.ready = ''
    }
    updateFlow(data, action)
    display(data, action)
  }
  // A slow GPU can take several CPU slices to paint a frame. Draw only
  // the latest intermediate reading, and let input replies, STOP and the
  // final answer supersede any frame that hasn't been painted yet.
  let frame, latest
  worker.onmessage = ({data}) => {
    if (data.continuation && data.running) {
      latest = data
      frame ??= requestAnimationFrame(() => {
        frame = undefined
        update(latest)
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
  worker.postMessage('profile',[port2])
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
