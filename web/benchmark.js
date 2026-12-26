// Repeatable measurements of the compiled modules, independent of vsync,
// network, WebGL and canvas upload. Run after npm run build.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {createSimulator} from './dist/simulator.js'

const read = file => readFile(new URL('dist/'+file,import.meta.url))
const cpu = await WebAssembly.compile(await read('simulator.wasm'))
const renderer = await WebAssembly.compile(await read('renderer.wasm'))
const count = 250000

function measure(samples, perform) {
  for (let i = 0; i < 20; ++i) perform(i)
  const start = performance.now()
  for (let i = 0; i < samples; ++i) perform(i)
  return (performance.now()-start)/samples
}

console.log('Display and keyboard polling loop with debugger snapshots')
for (const level of ['control','main']) {
  const dispatch = createSimulator(cpu,count)
  dispatch({type:'debug',enabled:true})
  const action = {type:'step',level,count}
  const ms = measure(120, () => {
    const result = dispatch(action)
    assert.equal(result.message,'')
    assert.ok(result.flow.edges[level].length)
  })
  const rate = Math.round(count*1000/ms)
  console.log(level, rate.toLocaleString('en-US'), 'steps/s')
}

const api = new WebAssembly.Instance(renderer).exports
const sheet = await read('charts/01.bin')
new Uint8Array(api.memory.buffer,api.sheet_input(),sheet.length).set(sheet)
assert.equal(api.sheet_load(0,sheet.length),1)
const a = 512, b = a+0o42
for (const [width,height] of [[460,320],[920,640]]) {
  console.log('Control sheet at',width+'×'+height,'pixels')
  for (const fixed of [true,false]) {
    api.configure(width,height,width/460,fixed,1)
    const duration = api.move(a,0,b,0,0,1000,false)
    // Sample a moving camera or marker on the middle half of the path.
    const ms = measure(180, i => api.draw(duration*(.25+.5*(i%60)/60)))
    console.log(fixed ? '  Whole sheet' : '  Local view ', ms.toFixed(3),'ms/frame')
  }
}
