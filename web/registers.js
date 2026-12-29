// The PCB address is two octal fields. It may hold an operand or return
// vector while the drawing continues to show the calling instruction.
const fields = [
  ['P','Primary',  'F04–F00',5],
  ['S','Secondary','F13–F10',4],
  ['B','Buffer',   'F25–F20',6],
  ['C','Character','F34–F30',5],
  ['W','Word',     'F45–F40',6],
  ['F','Flags',    'F54–F50',5],
  ['U','Control',  'F65–F60',6],
  ['E','Counter',  'F73–F70',4]
]
const $ = id => document.getElementById(id)
const inspector = $('cpu-detail'), button = $('inspect'), bank = $('bank')
const octal = value => value.toString(8).padStart(2,'0')
const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
const internal = ['X','Y','Z','T','A','P','Yc','Zc']
let snapshot, previous, cells

function cell(parent, tag, text) {
  const child = document.createElement(tag)
  child.textContent = text
  parent.append(child)
  return child
}

const outputs = fields.map(([name,functionName,bits]) => {
  const item = cell($('latches'),'div','')
  item.title = functionName+' · '+bits+' (octal)'
  cell(item,'dt',name)
  const row = $('bit-values').insertRow()
  cell(row,'th',name+' · '+functionName)
  cell(row,'td',bits)
  return {value:cell(item,'dd',''), octal:row.insertCell(), binary:row.insertCell()}
})

function update(element, text, changed) {
  if (element.textContent !== text) element.textContent = text
  element.classList.toggle('changed',changed)
}

function buildBank() {
  const first = Number(bank.value)
  const table = $('cells')
  table.replaceChildren()
  const header = table.createTHead().insertRow()
  for (const label of ['','D0','D1','D2','D3','D4','D5','D6','D7','D8','D9','E0','E1','G0','G1','IA1','IA2']) {
    cell(header,'th',label)
  }
  const body = table.createTBody()
  cells = []
  for (let i=0; i<(first ? 16 : 8); i++) {
    const row = body.insertRow()
    const name = first ? (first === 8 ? '+' : '−')+i.toString(16) : internal[i]
    cell(row,'th',name)
    for (let j=0; j<16; j++) cells.push(row.insertCell())
  }
}

function renderDetails() {
  if (!cells) buildBank()
  const {values,core,key,wheel,error} = snapshot
  for (const [i,value] of values.entries()) {
    const {octal:display,binary} = outputs[i]
    const changed = !!previous && previous.values[i] !== value
    update(display,octal(value),changed)
    update(binary,value.toString(2).padStart(fields[i][3],'0'),changed)
  }
  update($('inputs'),'Key '+octal(key)+'  ·  Decimal wheel '+wheel+'  ·  Error '+Number(error),false)
  const start = Number(bank.value)*16
  for (let i=0; i<cells.length; i++) {
    const code = core[start+i]
    const changed = !!previous && code !== previous.core[start+i]
    if (changed || !cells[i].textContent || cells[i].classList.contains('changed')) {
      update(cells[i],octal(alphabet.indexOf(code)),changed)
    }
  }
}

function expand(open) {
  button.setAttribute('aria-expanded',open)
  inspector.hidden = !open
  if (open) {
    cells = null
    renderDetails()
  }
}
button.onclick = () => expand(inspector.hidden)
$('show-core').onclick = () => bank.parentElement.scrollIntoView({block:'start'})
$('close-detail').onclick = () => { expand(false); button.focus() }
bank.onchange = () => { buildBank(); renderDetails(); bank.blur() }
addEventListener('keydown', event => {
  if (event.key !== 'Escape' || inspector.hidden || document.querySelector('dialog[open]')) return
  // Dismissing the inspector must not also press the calculator's CLR key.
  event.stopImmediatePropagation()
  expand(false)
}, true)

export function showRegisters({flow,settings,error}) {
  if (!flow) {
    expand(false)
    previous = snapshot = null
    return
  }
  const {pc,control,registers:{b,c,w,f,e,key},core} = flow
  const values = [parseInt(pc.slice(0,2),8),parseInt(pc.slice(2),8),b,c,w,f,parseInt(control,8),e]
  previous = snapshot
  snapshot = {values,core,key,wheel:settings.digits,error}
  for (const [i,value] of values.entries()) {
    update(outputs[i].value,octal(value),!!previous && value !== previous.values[i])
  }
  if (!previous) expand(true)
  else if (!inspector.hidden) renderDetails()
}
