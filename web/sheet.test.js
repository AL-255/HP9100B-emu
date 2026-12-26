import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile,readdir} from 'node:fs/promises'

const read = file => readFile(new URL('./dist/'+file,import.meta.url))
const {instance} = await WebAssembly.instantiate(await read('renderer.wasm'))
const {memory,sheet_input,sheet_capacity,sheet_load,sheet_draw} = instance.exports
const input = sheet_input()
const charts = new URL('./charts/',import.meta.url)
const positions = []
for (const name of await readdir(charts)) {
  if (name.startsWith('positions-')) positions.push(...Object.values(JSON.parse(await readFile(new URL(name,charts)))))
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
