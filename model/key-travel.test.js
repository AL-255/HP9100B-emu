import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Group} from 'three'
import {HP9100B, keyDownSeconds} from './machine.js'

// Exercise one moving key without constructing the case or CRT textures.
function fixture() {
  const model = Object.assign(Object.create(HP9100B.prototype), {
    controls:new Map(), hinge:new Group(), lidOpen:false, lidProgress:0,
    crt:{update:()=>false}
  })
  const key = new Group()
  key.position.set(12,34,5)
  model.register(key,'1','button','1')
  return {model,key}
}

test('a tap between frames strikes the stop before the original 85 ms return', () => {
  const {model,key} = fixture()
  model.press('1')
  model.release('1')
  assert.equal(keyDownSeconds,.020)
  assert.equal(model.update(.010),true)
  assert.equal(key.position.z,3.75)
  assert.equal(model.update(.010),true)
  assert.equal(key.position.z,0)
  model.update(.0425)
  assert.equal(key.position.z,2.5)
  assert.equal(model.update(.0425),false)
  assert.equal(key.position.z,5)
})

test('a held key stays down and can be struck again partway up', () => {
  const {model,key} = fixture()
  model.press('1')
  assert.equal(model.update(.5),false)
  assert.equal(key.position.z,0)
  model.release('1')
  model.update(.0425)
  model.press('1')
  model.update(.001)
  assert.ok(key.position.z>0 && key.position.z<2.5)
  model.update(.020)
  assert.equal(key.position.z,0)
})

test('GLB samples the same strike curve and preserves release timing', () => {
  const {model} = fixture()
  const [clip] = model.keyClips()
  const track = clip.tracks[0].createInterpolant()
  for (const [t,z] of [[0,5],[.010,3.75],[.020,0],[.130,0],[.1725,2.5],[.215,5]]) {
    const [x,y,depth] = track.evaluate(t)
    assert.deepEqual([x,y],[12,34])
    assert.ok(Math.abs(depth-z)<1e-5)
  }
})

test('wheel detents change precision during travel, wrap and snap without duplicate updates', () => {
  const {model} = fixture()
  model.settings = {digits:9}
  const ticks = [], changes = []
  model.addEventListener('detent',({count}) => ticks.push(count))
  model.addEventListener('change',({id,value}) => {
    assert.equal(id,'digits')
    assert.equal(value,model.settings.digits)
    changes.push(value)
  })
  model.register(new Group(),'digits','wheel','DECIMAL DIGITS')
  model.press('digits')
  assert.equal(model.settings.digits,0)
  assert.equal(model.positionWheel(-.6),9)
  assert.equal(model.positionWheel(-.7),9)
  assert.equal(model.settings.digits,9)
  assert.deepEqual(changes,[0,9])
  model.setControl('digits',-.7)
  assert.deepEqual(changes,[0,9])
  assert.deepEqual(ticks,[1,1])
  assert.equal(model.positionWheel(12.2),2)
  model.positionWheel(9,{snap:true,sound:false}) // Cancel the drag.
  assert.deepEqual(changes,[0,9,2,9])
  model.setControl('digits',4,false)
  model.press('digits')
  assert.deepEqual(changes,[0,9,2,9,5])
  assert.deepEqual(ticks,[1,1,3,1])
})
