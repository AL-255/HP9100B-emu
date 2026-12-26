import test from 'node:test'
import assert from 'node:assert/strict'
import {
  DEFAULT, FRAME, PROBE_LIMIT, maxPosition, frequencyAt, describeFrequency, playbackPace, profileLimit
} from './pace.js'

test('the slider starts at 1 Hz, reaches each decade exactly and defaults to 100 µs per step', () => {
  const rates = [1,10,100,1000,10000,100000,1000000]
  const labels = ['1 Hz','10 Hz','100 Hz','1 kHz','10 kHz','100 kHz','1 MHz']
  for (const [i,hz] of rates.entries()) {
    assert.equal(frequencyAt(i*100,PROBE_LIMIT),hz)
    assert.equal(describeFrequency(hz),labels[i])
  }
  assert.equal(frequencyAt(DEFAULT,167),10000)
  assert.equal(frequencyAt(DEFAULT,166),9960)
  assert.equal(frequencyAt(DEFAULT,20),1200)
  assert.equal(describeFrequency(1200),'1.2 kHz')
  assert.equal(describeFrequency(1234567),'1.23 MHz')
})

test('every tick follows a logarithmic scale up to the calibrated maximum', () => {
  for (const limit of [1,20,166,167,365,2167,829345,PROBE_LIMIT]) {
    const max = maxPosition(limit)
    assert.equal(frequencyAt(max,limit),60*limit)
    for (let p=0; p<max; p++) {
      const hz = frequencyAt(p,limit)
      assert.ok(hz < frequencyAt(p+1,limit))
      assert.ok(Math.abs(Math.log10(hz)-p/100) < 1e-12)
    }
  }
})

test('batches preserve the selected frequency without exceeding the frame budget', () => {
  for (const limit of [1,20,365,2167,829345,PROBE_LIMIT]) for (let p=0; p<=maxPosition(limit); p++) {
    const hz = frequencyAt(p,limit)
    const pace = playbackPace(hz)
    assert.equal(pace.interval,Math.max(FRAME,1000/hz))
    const batches = Array.from({length:60},() => pace.nextCount())
    assert.ok(batches.every(n => Number.isInteger(n) && n >= 1 && n <= limit))
    assert.equal(batches.reduce((a,b) => a+b),Math.max(60,Math.floor(hz)))
    assert.ok(Math.max(...batches)-Math.min(...batches) <= 1)
  }
})

test('the startup profile sets the right edge independently for each step cost', async () => {
  for (const cost of [.005,.01,.05,.2]) {
    const limit = await profileLimit(n => cost*n)
    assert.equal(limit,Math.floor(10/cost))
    const hz = frequencyAt(maxPosition(limit),limit)
    assert.equal(hz,60*limit)
    assert.equal(playbackPace(hz).nextCount(),limit)
  }
})

test('a single late reply does not determine the limit and a stalled timer falls back', async () => {
  let samples = 0
  assert.equal(await profileLimit(n => n === 500 && ++samples === 3 ? 70 : n*.02),500)
  assert.equal(samples,7)
  assert.equal(await profileLimit(() => 0),20)
})

test('fractional steps carry over, resetting on a change of speed', () => {
  const pace = playbackPace(90)
  assert.deepEqual(Array.from({length:5},() => pace.nextCount()),[1,2,1,2,1])
  const initial = playbackPace(frequencyAt(DEFAULT,200))
  assert.deepEqual(Array.from({length:6},() => initial.nextCount()),[166,167,167,166,167,167])
})
