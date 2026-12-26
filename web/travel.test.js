import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile,readdir} from 'node:fs/promises'
import {framePaths,journey,legs,resting} from './travel.js'

const read = async file => JSON.parse(await readFile(new URL('./charts/'+file+'.json',import.meta.url)))
const parts = await readdir(new URL('./charts/',import.meta.url))
const merge = async type => Object.assign({},...await Promise.all(parts.filter(p => p.startsWith(type+'-')).map(p => read(p.slice(0,-5)))))
const routes = await merge('routes')
const boxes = await merge('positions')
const state = (key,branch=0) => ({key,box:boxes[key],sheet:boxes[key][0],branch})
function motion(a,b,fixed=true,budget=Infinity) {
  return journey(legs(routes,state(a),state(b)),boxes[a],boxes[b],.1,fixed,budget)
}

test('collapse and grow around the correct centres, even for a self-loop', () => {
  const {marker,cameras} = motion('0001','0001')
  assert.equal(marker[0].transform,marker.at(-1).transform)
  assert.equal(marker[0].width,resting(boxes['0001'],.1,true).marker.width)
  assert.equal(marker[1].borderRadius,'50%')
  assert.equal(marker.at(-2).width,'7px')
  assert.equal(marker.at(-1).width,marker[0].width)
  assert.ok(marker.some(point => point.transform !== marker[0].transform))
  assert.deepEqual(cameras,[[]])
})

test('long wires get more time, bounded by playback and with non-linear travel', () => {
  const {duration,marker} = motion('00','42')
  assert.ok(motion('42','00').duration > duration)
  assert.ok(motion('42','00',true,300).duration < 300)
  const x = frame => parseFloat(frame.transform.split('(')[1])
  const y = frame => parseFloat(frame.transform.split(',')[1])
  // The printed bus turns left at y=476. No diagonal across the corner.
  assert.ok(marker.some(f => Math.abs(x(f)+37.7)<.4 && Math.abs(y(f)+101.45)<.4))
  const {marker:straight} = motion('0301','0003')
  const quarter = straight.find(frame => frame.offset >= (straight[1].offset+.5)/2)
  assert.ok((y(quarter)-y(straight[1]))/(y(straight.at(-2))-y(straight[1])) < .21)
})

test('cross-sheet travel separates exit, entry and camera tracks', () => {
  const paths = legs(routes,state('0301'),state('0001'))
  assert.deepEqual(paths[0].at(-1),[760,917])
  assert.deepEqual(paths[1][0],routes['*>0001'][0])
  const {marker,cameras} = motion('0301','0001',false)
  assert.equal(cameras.length,2)
  assert.equal(cameras[0][0].transform,resting(boxes['0301'],.1,false).image)
  assert.equal(cameras[1].at(-1).transform,resting(boxes['0001'],.1,false).image)
  assert.equal(marker.filter(f => f.opacity === 0).length,2)
  assert.equal(legs({},state('00'),state('42')).length,2)
})

test('use the sampled qualifier for branches that rejoin at the same box', () => {
  const from = state('3212')
  assert.notDeepEqual(legs(routes,from,state('3110')),legs(routes,from,state('3110',1)))
})

test('every recorded route produces finite, monotonic animation keyframes', () => {
  for (const edge of Object.keys(routes)) {
    if (edge.includes('*') || edge.includes('>>')) continue
    const [source,dest] = edge.split(':')[0].split('>')
    const from = state(source), to = state(dest,Number(edge.split(':')[1]) || 0)
    const paths = legs(routes,from,to)
    for (const fixed of [true,false]) {
      const {marker,cameras} = journey(paths,from.box,to.box,fixed ? .08 : 1.6,fixed,1000)
      for (const frames of [marker,...cameras]) {
        let last = 0
        for (const frame of frames) {
          assert.ok(frame.offset >= last && frame.offset <= 1,edge)
          assert.doesNotMatch(frame.transform,/NaN|Infinity/,edge)
          last = frame.offset
        }
      }
    }
  }
})

test('a merged frame follows the intermediate boxes even when the address repeats', () => {
  const paths = framePaths(routes,boxes,state('00'),[['42',0],['00',0]])
  assert.deepEqual(paths,[...legs(routes,state('00'),state('42')),...legs(routes,state('42'),state('00'))])
})

test('a merged frame draws only connectors on the visible sheet and retains individual branches', () => {
  const paths = framePaths(routes,boxes,state('0301'),[['0001',0],['0001',0]])
  assert.deepEqual(paths,[legs(routes,state('0301'),state('0001'))[1],...legs(routes,state('0001'),state('0001'))])
  assert.deepEqual(framePaths(routes,boxes,state('3212'),[['3110',1]]),legs(routes,state('3212'),state('3110',1)))
})

test('a compact frame uses explicit sources when repeated edges have been removed', () => {
  const edges = [['00','42',0],['42','00',0],['42','00',0]]
  const paths = framePaths(routes,boxes,state('00'),edges,1)
  assert.deepEqual(paths.at(-1),legs(routes,state('42'),state('00'))[0])
  const crossed = [['0301','0001',0],['0301','0003',1]]
  assert.deepEqual(framePaths(routes,boxes,state('0301'),crossed,2),
                   [legs(routes,state('0301'),state('0001'))[1]])
})
