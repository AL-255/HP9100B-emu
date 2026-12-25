import {banks} from './layout.js'

const $ = selector => document.querySelector(selector)
const body = document.body
const status = $('#status')
const help = $('#help')
const notice = $('#notice')
const worker = new Worker('./worker.js', {type: 'module'})
let model, state, timer
const pending = []

const switches = {
  power:['Off','On'], mode:['Program','Run'], angle:['Degrees','Radians'],
  format:['Floating','Fixed']
}
const keys = new Map()
// Keep Enter available for stack lift after pointer input.
addEventListener("click", event => {
  if (event.detail) event.target.closest("button")?.blur()
})
for (const rows of banks) {
  const bank = document.createElement('div')
  bank.className = 'bank'
  for (const [id,legend,color] of rows.flat()) {
    const key = document.createElement('button')
    key.dataset.key = id
    key.textContent = legend
    key.className = color === 'ivory' ? 'cream' : color
    if (key.textContent.length === 1 || id === 'SQRT') key.classList.add('symbol')
    key.onclick = () => send({type:'key', id})
    bank.append(key)
    keys.set(id,key)
  }
  $('#banks').append(bank)
}
for (const control of document.querySelectorAll('[data-switch]')) {
  const id = control.dataset.switch
  control.onclick = () => send({type:'change', id, value:control.dataset.value !== 'true'})
  setControl(id, id === 'power' || id === 'mode')
}
for (let i=0; i<=9; i++) $('#digits').add(new Option(i,i))
$('#digits').value = '2'
$('#digits').onchange = event => send({type:'change', id:'digits', value:+event.target.value})

function showMessage(text) {
  clearTimeout(timer)
  notice.hidden = !text
  notice.textContent = text
  timer = setTimeout(() => { notice.hidden = true }, 5000)
}

function showStatus(text, kind) {
  status.textContent = text
  status.dataset.state = kind
}

function send(action) {
  if (!state && status.dataset.state === 'error') return
  // Buffer input while the Python runtime loads. The worker processes it
  // in order, including switch changes interleaved with keystrokes.
  pending.push(action)
  if (action.type === 'change') setControl(action.id, action.value)
  if (!state) return
  showStatus('Running', 'busy')
  worker.postMessage(action)
}

function setControl(id, value) {
  if (id === 'digits') $('#digits').value = value
  else {
    const button = $('[data-switch="'+id+'"]')
    button.dataset.value = value
    button.textContent = switches[id][+value]
    button.title = 'Switch to ' + switches[id][+!value]
  }
  if (model && model.settings[id] !== value) model.setControl(id,value,false)
}

function update() {
  if (!state) return
  const {rows, error, settings} = state
  const lines = rows.map(row => row.replace(/^([+-]) \./, (_,sign) => sign+'0.'))
  $('.screen span').textContent = settings.mode ? 'Z' : 'P'
  for (const [i,name] of ['z','y','x'].entries()) $('#reg-'+name).textContent = lines[i]
  // A response to an earlier key must not move a switch back mid-turn.
  const controls = {...settings}
  for (const action of pending) if (action.type === 'change') controls[action.id] = action.value
  for (const [id,value] of Object.entries(controls)) setControl(id,value)
  if (model) model.setDisplay(...lines)
  if (!pending.length) {
    if (!settings.power) showStatus('Off','off')
    else if (error) showStatus('Error','error')
    else showStatus(settings.mode ? 'Ready' : 'Program','ready')
  }
  status.title = state.ticks.toLocaleString()+' firmware clocks'
}

function switchView(name) {
  body.dataset.interface = name
  $('#model-view').setAttribute('aria-pressed', name === 'model')
  $('#panel-view').setAttribute('aria-pressed', name === 'panel')
  if (name === 'model') window.dispatchEvent(new Event('resize'))
}
$('#panel-view').onclick = () => switchView('panel')
$('#model-view').onclick = () => switchView('model')
$('#guide').onclick = () => help.showModal()

// The viewer handles key travel and computer keyboard input in 3D mode.
const keyboard = {Enter:'UP',Escape:'CLR',Backspace:'CLRX','.':'DEC','+':'+','-':'-','*':'*','/':'/'}
addEventListener('keydown', event => {
  if (help.open || event.target.tagName === 'SELECT') {
    event.stopImmediatePropagation()
    return
  }
  if (body.dataset.interface === 'model') return
  event.stopImmediatePropagation()
  if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return
  if (event.key === 'Enter' && event.target.matches('button, a')) return
  const id = /^[0-9a-f]$/.test(event.key) ? event.key : keyboard[event.key]
  if (!id) return
  event.preventDefault()
  const key = keys.get(id)
  key.classList.add('pressed')
  setTimeout(() => key.classList.remove('pressed'),120)
  send({type:'key', id})
},true)

async function connectViewer() {
  if (!$('#machine').getContext('webgl2', {alpha:true,antialias:false})) return
  const viewer = await import('./viewer.js')
  model = viewer.model
  model.setDisplay('','','')
  model.addEventListener('press', ({id}) => send({type:'key',id}))
  model.addEventListener('change', ({id,value}) => send({type:'change',id,value}))
  $('#switcher').hidden = false
  if (innerWidth > 600) switchView('model')
}
const viewerReady = connectViewer().catch(error => {
  console.error(error)
  showMessage('Unable to open the 3D view. The keypad is still available.')
})

function failed() {
  delete body.dataset.ready
  state = null
  showStatus('Unavailable','error')
  notice.textContent = 'Unable to start the emulator. Reload the page to try again.'
  notice.hidden = false
}
worker.onerror = failed
worker.onmessage = async ({data}) => {
  if (data.failed) return failed()
  await viewerReady
  $('#orbit-help').hidden = !model
  if (state) pending.shift()
  else if (pending.length) {
    showStatus('Running', 'busy')
    for (const action of pending) worker.postMessage(action)
  }
  state = data
  update()
  showMessage(data.message)
  body.dataset.ready = ''
}
