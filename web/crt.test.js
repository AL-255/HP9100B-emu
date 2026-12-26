import assert from 'node:assert/strict'
import {test} from 'node:test'
import {registerGlyphs} from '../model/crt.js'

test('floating mantissas retain blank positions, signs and three grouping gaps', () => {
  const full = registerGlyphs('-1.234567890  -12')
  assert.deepEqual(full.map(([,x]) => x),
    [-1,0,.75,1.5,2.5,3.5,5.5,6.5,7.5,9.5,10.5,11.5,13.5,14.5,15.5])
  const short = registerGlyphs('+1.  +12')
  assert.deepEqual(short, [['1',0],['.',.75],['1',14.5],['2',15.5]])
  assert.deepEqual(registerGlyphs('1.  12'), short)
  assert.deepEqual(registerGlyphs('+1.2 45  -12'), full.filter(([,x]) =>
    [0,.75,1.5,3.5,5.5,13.5,14.5,15.5].includes(x)))
  assert.deepEqual(registerGlyphs(''), [])
})

test('fixed decimals line up and all readings end at the E0 position', () => {
  for (const value of ['+0.12', '-31.12', '+12345678.12']) {
    const marks = registerGlyphs(value)
    assert.deepEqual(marks.slice(0,3), [['2',15.5], ['1',14.5], ['.',13.75]])
  }
})

test('PROGRAM omits spacing pulses and keeps the code at the right', () => {
  assert.deepEqual(registerGlyphs('-2.0          31', true),
    [['-',2], ['2',3], ['.',3.75], ['0',4.5], ['3',14.5], ['1',15.5]])
})
