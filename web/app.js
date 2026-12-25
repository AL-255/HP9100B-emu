const $ = selector => document.querySelector(selector)
const body = document.body
const status = $('#status')
const help = $('#help')
const notice = $('#notice')
const worker = new Worker('./worker.js', {type: 'module'})
let model, state, timer
let pending = 0

const banks = [
  'POLAR ABS ARC RECT INT HYPER RCL EX SIN ACC- LN COS ACC+ LOG TAN',
  'a b XY c d RDOWN e f RUP Y->() Y<>() DOWN STO X<-() UP',
  'SQRT CHS EXP CLRX / 7 8 9 * 4 5 6 - 1 2 3 + 0 DEC PI',
  'CLR IFFLAG SETFLAG FMT X<Y PAUSE PRINT X=Y STOP SUBRTN X>Y END CONT GOTO STEP'
]
const legends = {
  POLAR:'TO\nPOLAR', RECT:'TO\nRECT', EX:'eˣ', ABS:'|y|', INT:'int x', HYPER:'hyper',
  ARC:'arc', LN:'ln x', LOG:'log x', SIN:'sin x', COS:'cos x', TAN:'tan x',
  'ACC+':'ACC\n+', 'ACC-':'ACC\n−', XY:'x⇄y', RDOWN:'ROLL\n↓', RUP:'ROLL\n↑',
  'Y->()':'y→( )', 'Y<>()':'y⇄( )', STO:'x→( )', 'X<-()':'x←( )', DOWN:'↓', UP:'↑',
  SQRT:'√x', CHS:'CHG\nSIGN', EXP:'ENTER\nEXP', CLRX:'CLEAR\nx', CLR:'CLEAR',
  '/':'÷', '*':'×', '-':'−', DEC:'•', PI:'π', IFFLAG:'IF\nFLAG', SETFLAG:'SET\nFLAG',
  GOTO:'GO TO\n( )( )', STEP:'STEP\nPRGM', SUBRTN:'SUB\nRETURN', PRINT:'PRINT\nSPACE',
  'X=Y':'IF\nx=y', 'X>Y':'IF\nx>y', 'X<Y':'IF\nx<y'
}
const switches = {
  power:['Off','On'], mode:['Program','Run'], angle:['Degrees','Radians'],
  format:['Floating','Fixed']
}
const keys = new Map()
// Keep Enter available for stack lift after pointer input.
addEventListener("click", event => {
  if (event.detail) event.target.closest("button")?.blur()
})
for (const [bankIndex, names] of banks.entries()) {
  const bank = document.createElement('div')
  bank.className = 'bank'
  for (const [i,id] of names.split(' ').entries()) {
    const key = document.createElement('button')
    key.dataset.key = id
    key.textContent = legends[id] ?? id
    if (bankIndex === 1) key.className = i < 9 && i%3 !== 2 ? 'cream' : 'dark'
    if (bankIndex === 2) key.className = i%4 ? 'cream' : 'dark'
    if (key.textContent.length === 1 || id === 'SQRT') key.classList.add('symbol')
    key.onclick = () => send({type:'key', id})
    bank.append(key)
    keys.set(id,key)
  }
  $('#banks').append(bank)
}
for (const control of document.querySelectorAll('[data-switch]')) {
  const id = control.dataset.switch
  control.onclick = () => send({type:'change', id, value:!state?.settings[id]})
}
for (let i=0; i<=9; i++) $('#digits').add(new Option(i,i))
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
  if (!state) return showMessage('The emulator is starting. Try again in a moment.')
  pending++
  showStatus('Running', 'busy')
  worker.postMessage(action)
}

function update() {
  if (!state) return
  const {rows, error, settings} = state
  const lines = rows.map(row => row.replace('+ .','+0.'))
  for (const [i,name] of ['z','y','x'].entries()) $('#reg-'+name).textContent = lines[i]
  for (const [id,value] of Object.entries(settings)) {
    if (id === 'digits') $('#digits').value = value
    else {
      const button = $('[data-switch="'+id+'"]')
      button.textContent = switches[id][+value]
      button.title = 'Switch to ' + switches[id][+!value]
    }
    if (model && model.settings[id] !== value) model.setControl(id,value,false)
  }
  if (model) model.setDisplay(...lines)
  if (!pending) {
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
  if (!document.documentElement.hasAttribute('data-model')) return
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
  pending = Math.max(0,pending-1)
  state = data
  update()
  showMessage(data.message)
  body.dataset.ready = ''
}
