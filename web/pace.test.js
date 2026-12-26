import test from 'node:test'
import assert from 'node:assert/strict'
import {DEFAULT, FRAME, delayMs, describeDelay, playbackPace} from './pace.js'

test('delay spans 1/1200 s to 1 s and starts at one 60 Hz frame', () => {
  assert.equal(delayMs(0),1000/1200)
  assert.equal(delayMs(DEFAULT),FRAME)
  assert.equal(delayMs(1000),1000)
  assert.equal(describeDelay(delayMs(0)),'0.833 ms')
  assert.equal(describeDelay(delayMs(DEFAULT)),'0.0167 s')
  assert.equal(describeDelay(delayMs(1000)),'1.0 s')
})

test('batch sizes preserve the requested rate at every slider setting', () => {
  for (let p=0; p<=1000; p++) {
    const ms = delayMs(p)
    if (p > 0) assert.ok(ms >= delayMs(p-1))
    const pace = playbackPace(p)
    assert.equal(pace.interval,Math.max(FRAME,ms))
    const batches = Array.from({length:60},() => pace.nextCount())
    assert.ok(batches.every(n => Number.isInteger(n) && n >= 1 && n <= 20))
    assert.equal(batches.reduce((a,b) => a+b),Math.max(60,Math.round(1000/ms)))
    assert.ok(Math.max(...batches)-Math.min(...batches) <= 1)
  }
})

test('fractional steps carry over, resetting on a change of speed', () => {
  const pace = playbackPace(346) // 90 steps per second
  assert.deepEqual(Array.from({length:5},() => pace.nextCount()),[1,2,1,2,1])
  assert.equal(playbackPace(DEFAULT).nextCount(),1)
  assert.equal(playbackPace(0).nextCount(),20)
})
