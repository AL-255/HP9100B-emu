import * as THREE from 'three'
import { box, cylinder, group, material, mesh } from './parts.js'
import { addBackplane } from './backplane.js'
import { addMemory } from './memory.js'
import { addLogic } from './logic.js'

// HP service manual figures 4–8. Two card cages sit on B6 above the
// program memory assembly, with an interconnect at each outside edge.
export function addChassis(root) {
  const frame = group(root,'Logic chassis')
  addLogic(frame)
  addMemory(frame)
  addBackplane(frame)
  const alloy = material(0xc1bfb0,.38,.53)
  const nickel = material(0xe2dfd2,.22,.62)
  const gold = material(0xe7bc67,.27,.56)
  const black = material(0x26252b,.62)
  const ivory = material(0xdcd6b8,.56)
  const blue = material(0x244e91,.43)
  const red = material(0xa43421,.3)
  for (const [x,w] of [[-136,56],[39,62]]) {
    for (const z of [-210,51]) {
      box(frame,alloy,w-.4,43,2,x,64.5,z,.8)
      box(frame,alloy,w,2,8,x,86,z,.6)
      for (const dx of [-w/2+5,w/2-5]) cylinder(frame,nickel,2.3,1.2,x+dx,87.5,z,8)
    }
    cylinder(frame,alloy,2.25,260,x-w/2+1,73,-80).rotation.x = Math.PI/2
  }

  function wire(parent,mat,r,points) {
    const spline = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)))
    mesh(parent,new THREE.TubeGeometry(spline,points.length*5,r,6),mat)
  }
  // Wiring harness from the rear of the sideboard to the lid connection.
  box(frame,ivory,22,47,12,-172,58,-214,1)
  for (const [i,mat] of [ivory,red,blue,black,gold,ivory].entries()) {
    const x = -176+i*1.65
    wire(frame,mat,.9,[[x,80,-214],[x,92,-213],[x,96,-199],[x,91,-177],
      [x,81,-164],[x,69,-157]])
  }
  box(frame,black,11,5,2.6,-172,91,-177,.9)
}
