import * as THREE from 'three'
import { box, cylinder, group, material, mesh } from './parts.js'
import { addBackplane } from './backplane.js'
import { addMemory } from './memory.js'
import { addLogic } from './logic.js'
import { deckY, deckZ, romY } from './rack.js'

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
  // Keep the folded handles inside the two end plates. The return on
  // each plate faces out so the cards can slide straight into B6.
  for (const [x,w] of [[-136,56],[39,62]]) {
    for (const end of [-1,1]) {
      const z = deckZ + end*137
      const foot = end < 0 ? 2 : 0
      box(frame,alloy,w,60-foot,2,x,deckY+30+foot/2,z,.75)
      box(frame,alloy,w,2,6,x,deckY+60,z+end*2,.6)
      for (const dx of [-w/2+5,w/2-5]) {
        cylinder(frame,nickel,2.3,1.2,x+dx,deckY+61.6,z+end*2,12)
      }
    }
    cylinder(frame,alloy,2.25,272,x-w/2+1,deckY+46,deckZ).rotation.x = Math.PI/2
  }

  // Edge channels support the rack over the ROM. Bosses rise from the
  // shallow floor of the lower casting to the amplifier mounting holes.
  for (const side of [-1,1]) {
    box(frame,alloy,3,7.5,265,side*168,deckY-4.55,deckZ,.6)
    for (const z of [-95.4,110.5]) {
      cylinder(frame,alloy,3.4,romY-8,side*101.25,(romY+6)/2,z,12)
    }
  }
  box(frame,alloy,340,3,4,0,deckY-2,deckZ+135,.5)
  box(frame,alloy,340,2.5,1.8,0,deckY-1.25,deckZ-134,.5)
  // Edge connector for the reader tongue between rack and keyboard.
  for (const z of [72.3,78.3]) {
    box(frame,black,65,8,3,-25,33,z,.6)
  }

  function wire(parent,mat,r,points) {
    const spline = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)))
    mesh(parent,new THREE.TubeGeometry(spline,points.length*5,r,6),mat)
  }
  // Wiring harness from the rear of the sideboard to the lid connection.
  box(frame,ivory,11,47,11,-170,61,-224,1)
  for (const [i,mat] of [ivory,red,blue,black,gold,ivory].entries()) {
    const x = -174+i*1.65
    wire(frame,mat,.9,[[x,83,-224],[x,95,-221],[x,102,-206],[x,98,-184],
      [x,89,-170],[x,75,-158]])
  }
  box(frame,black,11,5,2.6,-170,98,-184,.9)
}
