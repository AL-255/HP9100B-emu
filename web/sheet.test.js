import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile,readdir} from 'node:fs/promises'
import {canRetain} from './dist/memory-policy.js'

const read = file => readFile(new URL('./dist/'+file,import.meta.url))
const {instance,module} = await WebAssembly.instantiate(await read('renderer.wasm'))
const {memory,sheet_input,sheet_capacity,sheet_load,sheet_draw} = instance.exports
const input = sheet_input()
const charts = new URL('./charts/',import.meta.url)
const positions = []
const keys = []
for (const name of await readdir(charts)) {
  if (!name.startsWith('positions-')) continue
  for (const [key,box] of Object.entries(JSON.parse(await readFile(new URL(name,charts))))) {
    positions.push(box)
    keys[box[0]] ??= key
  }
}

async function load(number,slot) {
  const bytes = await read('charts/'+String(number).padStart(2,'0')+'.bin')
  assert.ok(bytes.length <= sheet_capacity())
  new Uint8Array(memory.buffer,input,bytes.length).set(bytes)
  assert.equal(sheet_load(slot,bytes.length),1)
  return bytes.length
}

// Uploaded bytes are disposable after sheet_load. Reuse that space for
// small test viewports, independent of the animation renderer's framebuffer.
function draw(slot,w,h,scale,x,y,stride=w) {
  assert.ok(stride*h*4 <= sheet_capacity())
  sheet_draw(input,stride,w,h,slot,scale,x,y)
  return new Uint32Array(memory.buffer,input,stride*h)
}

test('bad packets and invalid slots cannot replace either cached drawing', async () => {
  await load(1,0)
  const original = draw(0,400,260,1,1828,288).slice()
  const size = await load(2,1)
  assert.equal(sheet_load(2,size),0)
  assert.equal(sheet_load(0,sheet_capacity()+1),0)
  assert.equal(sheet_load(0,size-1),0)
  new Uint8Array(memory.buffer,input,1)[0] ^= 1
  assert.equal(sheet_load(0,size),0)
  assert.notDeepEqual(draw(1,400,260,1,1828,288),original)
  assert.deepEqual(draw(0,400,260,1,1828,288),original)
})

test('whole sheets are opaque grayscale and the measured instruction boxes align', async () => {
  for (let sheet=1; sheet<=18; ++sheet) {
    await load(sheet,0)
    const overview = draw(0,440,320,.1,2200,1490.5)
    assert.ok(overview.every(p => p >>> 24 === 255 && (p & 0xffffff) === (p & 255)*0x010101))
    assert.ok(overview.some(p => (p & 255) < 160), 'empty sheet '+sheet)
    assert.ok(overview.subarray(0,440*10).every(p => p === 0xffffffff))

    // Follow the top and bottom edges of every measured box. Allow for
    // slight skew and the occasional missing line in the original scan.
    let hits = 0, samples = 0
    for (const [page,x,y,w,h] of positions) {
      if (page !== sheet) continue
      const crop = draw(0,192,140,1,x,y)
      for (const edge of [70-h/2,70+h/2]) {
        for (let i=96-Math.floor(w*.4); i<=96+Math.floor(w*.4); ++i) {
          ++samples
          for (let j=Math.round(edge)-4; j<=Math.round(edge)+4; ++j) {
            if ((crop[j*192+i] & 255) < 200) { ++hits; break }
          }
        }
      }
    }
    assert.ok(hits/samples > .90, 'misaligned sheet '+sheet)
  }
})

test('at 2× zoom a seven-unit pan shifts the drawing 14 pixels and preserves row padding', async () => {
  await load(1,0)
  const before = draw(0,320,180,2,1828,288).slice()
  new Uint32Array(memory.buffer,input,324*180).fill(0)
  const after = draw(0,320,180,2,1835,288,324)
  for (let row=0; row<180; ++row) {
    assert.deepEqual(after.subarray(row*324,row*324+306),before.subarray(row*320+14,row*320+320))
    assert.equal(after[row*324+320],0)
  }
})

test('the model and sheet caches respect device and heap limits when available', () => {
  const MiB = 1024*1024
  const heap = available => ({jsHeapSizeLimit:1024*MiB,usedJSHeapSize:(1024-available)*MiB})
  assert.equal(canRetain(null,null),true)
  assert.equal(canRetain(4,heap(256)),true)
  assert.equal(canRetain(2,heap(512)),false)
  assert.equal(canRetain(8,heap(255)),false)
})

test('hidden charts stop drawing, reuse visited pages and release idle memory under pressure', async t => {
  // Run the actual browser bindings and decoder against the built sheets.
  // Stub just the DOM, frame scheduling and network transport.
  const frames = new Set()
  let paints = 0, decodes = 0
  function element() {
    return {
      dataset:{}, clientWidth:120, clientHeight:80,
      querySelector:element, querySelectorAll:() => [{},{}],
      addEventListener(){}, setAttribute(){}, getContext:() => ({putImageData(){ paints++ }})
    }
  }
  const globals = {
    window:new EventTarget(), document:{querySelector:element},
    matchMedia:() => ({matches:false}), devicePixelRatio:1,
    ResizeObserver:class { observe(){} }, ImageData:class {},
    requestAnimationFrame(fn) { frames.add(fn); return fn },
    cancelAnimationFrame(fn) { frames.delete(fn) }
  }
  Object.assign(globalThis,globals)
  t.after(() => { for (const key of Object.keys(globals)) delete globalThis[key] })
  const requests = t.mock.method(globalThis,'fetch',async name => new Response(await read(name)))
  const Instance = WebAssembly.Instance
  const renderers = t.mock.method(WebAssembly,'Instance',function(module) {
    const {exports} = new Instance(module)
    return {exports:{...exports, sheet_load(...args) { decodes++; return exports.sheet_load(...args) }}}
  })
  const {chart} = await import('./dist/sheet-view.js')
  const panel = {classList:{contains:() => true}}
  const control = chart('control',panel), main = chart('main',panel)
  const show = (n,budget=0) => (n === 1 ? control : main).focus(module,keys[n],true,budget)
  const counts = () => [renderers.mock.callCount(), requests.mock.callCount(), decodes]

  assert.deepEqual(counts(),[0,0,0])
  // On a phone the selected renderer also looks up the main caption.
  assert.equal(control.pageNumber(module,keys[3]),3)
  await show(1)
  main.clear()
  assert.deepEqual(counts(),[1,1,1])
  await show(2)
  await show(3,400)
  assert.equal(frames.size,1)
  main.clear()
  control.clear()
  assert.equal(frames.size,0)
  const before = paints
  main.redraw()
  control.redraw()
  assert.equal(paints,before)
  for (const n of [1,2,3]) await show(n)
  assert.equal(paints,before+3)
  assert.deepEqual(counts(),[2,3,3])
  for (let n=4; n<=18; n++) await show(n)
  await show(2) // Decoded slots have rotated, but no second download.
  assert.deepEqual(counts(),[2,18,19])

  control.clear()
  window.dispatchEvent(new Event('memorypressure'))
  await show(2)
  await show(1)
  assert.deepEqual(counts(),[3,19,20])

  document.wasDiscarded = true
  control.clear()
  await show(1)
  assert.deepEqual(counts(),[4,19,21])
  // The constrained cache now holds sheets 1, 3, 4. Refresh 1 and add
  // 5, evicting 3. Reopening 3 must fetch fresh data.
  await show(3)
  await show(4)
  control.clear()
  await show(1)
  await show(5)
  await show(3)
  assert.deepEqual(counts(),[5,23,26])

  const pending = show(6)
  main.clear()
  const stopped = paints
  await pending
  assert.equal(paints,stopped)
})
