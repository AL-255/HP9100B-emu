import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {createSimulator} from './simulator.js'
import {clockDeadline} from './clock.js'
import {
  CLOCK_HZ, DEFAULT, FRAME, PROBE_LIMIT, detent, maxPosition, frequencyAt, describeFrequency, playbackPace, profileLimit
} from './pace.js'

test('normal execution accounts for every clock without banking idle time', async () => {
  const module = await WebAssembly.compile(await readFile(new URL('dist/simulator.wasm',import.meta.url)))
  const send = createSimulator(module,PROBE_LIMIT,PROBE_LIMIT)
  const baseline = createSimulator(module)
  const first = send({type:'init'}).ticks
  let previous = first, deadline = 0
  for (const id of ['3','5','SIN']) {
    let actual = send({type:'key',id}), expected = baseline({type:'key',id})
    while (expected.running) expected = baseline({type:'resume'})
    // Simulate rounding the timer up every slice, even for a short key.
    for (;;) {
      deadline = clockDeadline(deadline,Math.ceil(deadline),actual.ticks-previous)
      previous = actual.ticks
      assert.ok(Math.abs(deadline-(previous-first)*840/1e6)<1e-8)
      if (!actual.running) break
      actual = send({type:'resume'})
    }
    assert.deepEqual(actual,expected)
  }
  assert.ok(deadline>200)
  assert.equal(clockDeadline(deadline,10000,1250000),11050)
})

test('Unlimited can use the measured chart throughput above the hardware clock', async () => {
  const count = await profileLimit(n => n/5000,1 << 20)
  assert.equal(count,50000)
  assert.equal(frequencyAt(maxPosition(count),count),CLOCK_HZ)
})

test('a timed key scan can be inspected, paused and resumed without skipping clocks', async () => {
  const module = await WebAssembly.compile(await readFile(new URL('dist/simulator.wasm',import.meta.url)))
  const send = createSimulator(module,PROBE_LIMIT,PROBE_LIMIT)
  const initial = send({type:'init'})
  const first = send({type:'key',id:'7',runSlice:0})
  assert.equal(first.ticks,initial.ticks)
  assert.equal(first.running,true)
  const tick = send({type:'resume',runSlice:1})
  assert.equal(tick.ticks,first.ticks+1)
  assert.equal(clockDeadline(0,0,tick.ticks-first.ticks,1),1000)
  const paused = send({type:'debug',enabled:true})
  assert.equal(paused.flow.key,'7')
  assert.equal(paused.ticks,tick.ticks)
  let current = send({type:'debug',enabled:false,runSlice:0})
  assert.equal(current.ticks,paused.ticks)
  while (current.running) {
    const previous = current
    current = send({type:'resume',runSlice:167})
    assert.ok(current.ticks > previous.ticks && current.ticks-previous.ticks<=167)
  }
  assert.deepEqual(current,createSimulator(module)({type:'key',id:'7'}))
  assert.equal(clockDeadline(0,0,current.ticks-first.ticks,10000),(current.ticks-first.ticks)/10)
})

test('the slider starts at 1 Hz, reaches each decade exactly and defaults to the hardware clock', () => {
  const rates = [1,10,100,1000,10000,100000,1000000]
  const labels = ['1 Hz','10 Hz','100 Hz','1 kHz','10 kHz','100 kHz','1 MHz']
  for (const [i,hz] of rates.entries()) {
    assert.equal(frequencyAt(i*100,PROBE_LIMIT),hz)
    assert.equal(describeFrequency(hz),labels[i])
  }
  assert.equal(frequencyAt(DEFAULT,PROBE_LIMIT),CLOCK_HZ)
  assert.equal(frequencyAt(DEFAULT,167),10020)
  assert.equal(frequencyAt(DEFAULT,166),9960)
  assert.equal(frequencyAt(DEFAULT,20),1200)
  assert.equal(describeFrequency(1200),'1.2 kHz')
  assert.equal(describeFrequency(1234567),'1.23 MHz')
})

test('every tick follows a logarithmic scale up to the calibrated maximum', () => {
  for (const limit of [1,20,166,167,365,2167,829345,PROBE_LIMIT]) {
    const max = maxPosition(limit)
    assert.equal(frequencyAt(max,limit),Math.min(CLOCK_HZ,60*limit))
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
  const initial = playbackPace(10000)
  assert.deepEqual(Array.from({length:6},() => initial.nextCount()),[166,167,167,166,167,167])
})

test('pointer detents settle on decades while leaving both endpoints reachable', () => {
  for (const width of [135,260,340]) {
    for (const mark of [0,100,200,300,400,500,600]) {
      assert.equal(detent(mark+2,608,width),mark)
      if (mark) assert.equal(detent(mark-2,608,width),mark)
    }
    assert.equal(detent(608,608,width),608)
    assert.equal(detent(399,400,width),399)
    assert.equal(detent(335,608,width),335)
  }
})

test('the 840 ns control clock limits fast browsers and preserves fractional clocks', async () => {
  const probes = []
  const limit = await profileLimit(n => { probes.push(n); return n/100000 })
  assert.equal(Math.max(...probes),19842)
  assert.equal(limit,19842)
  assert.equal(maxPosition(limit),608)
  assert.equal(frequencyAt(608,limit),1e9/840)
  assert.equal(describeFrequency(CLOCK_HZ),'1.19 MHz')
  const pace = playbackPace(50e6)
  let clocks = 0
  for (let frame=1; frame<=630; ++frame) {
    clocks += pace.nextCount()
    assert.equal(clocks,Math.floor(frame*1e9/(60*840)))
  }
})

test('Main playback stops on a whole instruction within the control clock budget', async () => {
  const module = await WebAssembly.compile(await readFile(new URL('dist/simulator.wasm',import.meta.url)))
  const init = () => {
    const dispatch = createSimulator(module,PROBE_LIMIT)
    dispatch({type:'debug',enabled:true})
    dispatch({type:'key',id:'PI'})
    return dispatch
  }
  // The first seven Main instructions use 22 clocks. The next @CONST
  // sequence takes 111. A budget of 132 must leave it entirely untouched.
  for (const [budget,count] of [[132,7],[133,8]]) {
    const timed = init(), manual = init()
    const a = timed({type:'step',level:'main',count:20,tickBudget:budget})
    const b = manual({type:'step',level:'main',count})
    assert.deepEqual(a,b)
    assert.deepEqual(timed({type:'finish'}),manual({type:'finish'}))
  }
  const send = init(), pace = playbackPace(CLOCK_HZ)
  let previous = send({type:'init'}).ticks
  for (let i=0; i<63; ++i) {
    const count = pace.nextCount()
    const result = send({type:'step',level:'main',count,tickBudget:pace.tickBudget})
    assert.equal(result.message,'')
    assert.equal(result.flow.control,'00')
    assert.ok(result.ticks > previous && result.ticks-previous <= pace.tickBudget)
    previous = result.ticks
  }
})
