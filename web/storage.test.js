import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {createSimulator} from './simulator.js'

const module = await WebAssembly.compile(await readFile(new URL('dist/simulator.wasm',import.meta.url)))
const init = {type:'init'}
const resume = {type:'resume'}
const key = id => ({type:'key',id})
const change = (id,value) => ({type:'change',id,value})

function restore(send) {
  const next = createSimulator(module)
  const snapshot = send.save()
  assert.equal(next.restore(snapshot),true)
  assert.deepEqual(next(init),send(init))
  assert.deepEqual(next.save(),snapshot)
  return next
}

test('a saved control clock preserves the latched ROM word, live core and last complete display', () => {
  const send = createSimulator(module)
  send(change('angle',true))
  send(change('format',true))
  send(change('digits',6))
  send(key('4'))
  send({type:'debug',enabled:true})
  send(key('SIN'))
  const step = {type:'step',level:'control'}
  for (let i=0; i<160; ++i) {
    const copy = restore(send)
    assert.deepEqual(copy(step),send(step))
  }
  send(change('power',false))
  const copy = restore(send)
  for (const action of [change('power',true),{type:'finish'},resume,resume]) {
    assert.deepEqual(copy(action),send(action))
  }
})

test('a learned program survives saving, including a suspended keyboard scan and execution', () => {
  const send = createSimulator(module)
  send(key('END'))
  send(change('mode',false))
  for (const id of ['1','SIN','SIN','STOP']) send(key(id))
  send(change('mode',true))
  const copy = restore(send)
  copy(key('END'))
  assert.ok(copy({...key('CONT'),runSlice:0}).running)
  const scan = restore(copy)
  assert.ok(scan(resume).running)
  const running = restore(scan)
  let result
  do {
    result = running(resume)
    assert.deepEqual(result,scan(resume))
  } while (result.running)
  assert.equal(result.rows[2],'+3.046019500  -04')
})

test('a truncated or damaged record leaves the live machine unchanged', () => {
  const send = createSimulator(module)
  const old = send.save()
  const current = send(key('7'))
  assert.equal(send.restore(old.subarray(1)),false)
  assert.equal(send.restore(null),false)
  for (const offset of [0,7,8,56,804,old.length-1]) {
    const invalid = old.slice()
    invalid[offset] ^= 1
    assert.equal(send.restore(invalid),false)
    assert.deepEqual(send(init),current)
  }
})
