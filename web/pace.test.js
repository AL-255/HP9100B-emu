import test from 'node:test'
import assert from 'node:assert/strict'
import {DEFAULT, FRAME, delayMs, describeDelay, playbackPace, profileLimit} from './pace.js'

test('fallback range spans 1/1200 s to 1 s and starts at one 60 Hz frame', () => {
  assert.equal(delayMs(0),1000/1200)
  assert.equal(delayMs(DEFAULT),FRAME)
  assert.equal(delayMs(1000),1000)
  assert.equal(describeDelay(delayMs(0)),'0.833 ms')
  assert.equal(describeDelay(delayMs(DEFAULT)),'0.0167 s')
  assert.equal(describeDelay(delayMs(1000)),'1.0 s')
})

test('batch sizes preserve the requested rate at every slider setting', () => {
  for (const max of [1,20,365,2167,829345]) for (let p=0; p<=1000; p++) {
    const ms = delayMs(p,max)
    if (p > 0) assert.ok(ms >= delayMs(p-1,max))
    const pace = playbackPace(p,max)
    assert.equal(pace.interval,Math.max(FRAME,ms))
    const batches = Array.from({length:60},() => pace.nextCount())
    assert.ok(batches.every(n => Number.isInteger(n) && n >= 1 && n <= max))
    assert.equal(batches.reduce((a,b) => a+b),Math.max(60,Math.round(1000/ms)))
    assert.ok(Math.max(...batches)-Math.min(...batches) <= 1)
  }
})

test('the startup profile scales with the measured cost, preserving the 60 Hz default', async () => {
  for (const cost of [.005,.01,.05]) {
    const limit = await profileLimit(n => cost*n)
    assert.equal(limit,Math.floor(10/cost))
    assert.equal(playbackPace(0,limit).nextCount(),limit)
    assert.equal(delayMs(0,limit),1000/(60*limit))
    assert.equal(delayMs(DEFAULT/2,limit),1000/1200)
    assert.equal(delayMs(DEFAULT,limit),FRAME)
    assert.equal(delayMs(1000,limit),1000)
  }
  assert.equal(describeDelay(delayMs(0,1000000)),'16.7 ns')
  assert.equal(describeDelay(delayMs(0,1000)),'16.7 µs')
})

test('a single late reply does not determine the limit and a stalled timer falls back', async () => {
  let samples = 0
  assert.equal(await profileLimit(n => n === 500 && ++samples === 3 ? 70 : n*.02),500)
  assert.equal(samples,7)
  assert.equal(await profileLimit(() => 0),20)
})

test('fractional steps carry over, resetting on a change of speed', () => {
  const pace = playbackPace(346) // 90 steps per second
  assert.deepEqual(Array.from({length:5},() => pace.nextCount()),[1,2,1,2,1])
  assert.equal(playbackPace(DEFAULT).nextCount(),1)
  assert.equal(playbackPace(0).nextCount(),20)
})
