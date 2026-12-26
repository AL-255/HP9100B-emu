import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile, readdir} from 'node:fs/promises'

const read = path => readFile(new URL(path,import.meta.url))
const parts = await readdir(new URL('charts/',import.meta.url))
async function collect(prefix) {
  const entries = parts.filter(name => name.startsWith(prefix+'-'))
  return Object.assign({},...await Promise.all(entries.map(async name => JSON.parse(await read('charts/'+name)))))
}
const boxes = await collect('positions'), routes = await collect('routes')
const module = await WebAssembly.compile(await read('dist/renderer.wasm'))
assert.deepEqual(WebAssembly.Module.imports(module),[])
const api = new WebAssembly.Instance(module).exports
const id = key => key.length === 2 ? 512+parseInt(key,8) : 16*parseInt(key.slice(0,2),8)+parseInt(key.slice(2),8)
const pixels = () => new Uint32Array(api.memory.buffer,api.frame_buffer(),460*320)
const cyan = p => ((p>>>16)&255) - (p&255) > 75

function motion(a,b,fixed=true,budget=Infinity,branch=0) {
  const scale = api.configure(460,320,1,fixed,1)
  const duration = api.move(id(a),0,id(b),Number(boxes[a][0] !== boxes[b][0]),branch,budget,false)
  const sample = t => {
    const [x,y,w,h,ball,alpha,ax,ay,bx,by,fade] =
      new Float64Array(api.memory.buffer,api.pose(duration*t),11)
    return {x,y,w,h,ball,alpha,ax,ay,bx,by,fade}
  }
  return {sample,duration,scale}
}

test('all 574 addresses select the measured sheet and marker', () => {
  assert.equal(Object.keys(boxes).length,574)
  for (const [key,[sheet,x,y,w,h]] of Object.entries(boxes)) {
    assert.equal(api.page_number(id(key)),sheet,key)
    const {sample,scale} = motion(key,key)
    const pose = sample(1)
    assert.deepEqual([pose.x,pose.y,pose.w,pose.h],[x,y,w*scale+2,h*scale+2],key)
  }
  assert.equal(api.page_number(576),0)
  assert.equal(api.page_number(-1),0)
})

test('self-loop collapses, travels around its wire and expands over the same box', () => {
  assert.ok(api.has_loop(id('0001')))
  const {sample} = motion('0001','0001')
  const start = sample(0), mid = sample(.5), end = sample(1)
  assert.deepEqual([start.x,start.y,start.w,start.h],[end.x,end.y,end.w,end.h])
  assert.deepEqual([mid.w,mid.h,mid.ball,mid.alpha],[7,7,1,1])
  assert.ok(mid.x < start.x-90)
  assert.ok(sample(.1).w < start.w && sample(.9).w < end.w)
})

test('time depends on length and budget, speed eases at the ends and the ball follows a bend', () => {
  const short = motion('00','42')
  let distance = Infinity
  for (let i = 0; i <= 500; ++i) {
    const p = short.sample(i/500)
    distance = Math.min(distance,Math.hypot(p.x-1823,p.y-476))
  }
  assert.ok(distance < 4)
  assert.ok(motion('42','00').duration > short.duration)
  assert.ok(motion('42','00',true,300).duration < 300)
  const {sample,duration} = motion('0301','0003',false)
  const phase = Math.min(.24,132/duration)
  const quarter = sample(phase+(1-2*phase)/4)
  const progress = (quarter.y-sample(0).y)/(sample(1).y-sample(0).y)
  assert.ok(progress > .1 && progress < .21)
  assert.notEqual(quarter.ay,quarter.y)
})

test('the outgoing and incoming cameras hold their connectors through the page dissolve', () => {
  const {sample} = motion('0301','0001',false)
  const phases = Array.from({length:101},(_,i) => sample(i/100))
  const faded = phases.filter(p => p.alpha === 0)
  assert.ok(faded.length >= 5)
  for (const p of faded) {
    assert.deepEqual([p.ax,p.ay,p.bx,p.by],[760,917,...routes['*>0001'][0]])
    assert.ok(p.fade > 0 && p.fade < 1)
    assert.equal(p.w,12)
  }
  assert.equal(sample(0).fade,0)
  assert.equal(sample(1).fade,1)
})

test('the sampled qualifier selects the correct wire where branches rejoin', () => {
  const lowerTurn = branch => {
    const {sample} = motion('3212','3110',true,Infinity,branch)
    return Math.max(...Array.from({length:201},(_,i) => sample(i/200).y))
  }
  assert.ok(lowerTurn(0)>1910)
  assert.ok(lowerTurn(1)<1820)
  assert.equal(lowerTurn(1),lowerTurn(2))
})

test('all recorded connections have finite poses and stationary whole-sheet cameras', () => {
  for (const edge of Object.keys(routes)) {
    if (edge.includes('*') || edge.includes('>>')) continue
    const [a,b] = edge.split(':')[0].split('>')
    for (const fixed of [true,false]) {
      const {sample,duration} = motion(a,b,fixed,1000,Number(edge.split(':')[1])||0)
      assert.ok(duration > 0 && duration <= 940,edge)
      let fade = 0
      for (let i = 0; i <= 40; ++i) {
        const p = sample(i/40)
        assert.ok(Object.values(p).every(Number.isFinite), edge)
        assert.ok(p.fade >= fade && p.fade <= 1 && p.alpha >= 0 && p.alpha <= 1, edge)
        if (fixed) assert.ok(p.ax === 2200 && p.ay === 1490.5 && p.ax === p.bx && p.ay === p.by)
        fade = p.fade
      }
    }
  }
})

test('a composite trace includes intermediate states and expires on the destination', () => {
  api.configure(460,320,1,true,1)
  const count = () => pixels().reduce((n,p) => n+cyan(p),0)
  assert.ok(api.move(id('00'),0,id('00'),0,0,16,true) < 0)
  api.add_edge(id('00'),id('42'),0)
  api.add_edge(id('42'),id('00'),0)
  api.draw(0)
  const trace = count()
  api.draw(1)
  const box = count()
  assert.ok(trace > box+100 && box > 30)
  api.move(id('00'),0,id('00'),0,0,0,false)
  api.draw(0)
  assert.equal(count(),box)
  api.move(id('00'),0,id('00'),0,0,16,true)
  api.add_edge(id('0301'),id('0001'),0)
  api.draw(0)
  assert.equal(count(),box,'hidden sheet leaked into trace')
})

test('loaded sheets crossfade, local edges feather and drawing stays inside the viewport', async () => {
  for (const [slot,sheet] of ['03','02'].entries()) {
    const data = await read('dist/charts/'+sheet+'.bin')
    new Uint8Array(api.memory.buffer,api.sheet_input(),data.length).set(data)
    assert.equal(api.sheet_load(slot,data.length),1)
  }
  const {sample,duration} = motion('0301','0001',false)
  const colors = []
  for (let i = 0; i <= 100; ++i) {
    const t = i/100, p = sample(t)
    if (p.alpha !== 0) continue
    api.draw(duration*t)
    assert.equal(pixels()[0]>>>24,0)
    assert.equal(pixels()[160*460+230]>>>24,255)
    assert.ok(!pixels().some(cyan))
    colors.push(pixels().reduce((n,c) => n+(c&255),0))
  }
  assert.ok(new Set(colors).size > 2)
  assert.equal(api.configure(1921,1440,1,true,1),0)
  assert.equal(api.configure(1920,1441,1,true,1),0)
  assert.equal(api.configure(800,600,0,false,1),0)
})
