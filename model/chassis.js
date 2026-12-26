import * as THREE from 'three'
import { box, cylinder, group, material, mesh } from './parts.js'
import { addBackplane } from './backplane.js'
import { addMemory } from './memory.js'
import { addLogic } from './logic.js'
import { cardZ, deckY, deckZ, ejectorPivots, romY } from './rack.js'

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
  const ends = [
    {z:cardZ-6,top:deckY+65,out:-1},
    {z:cardZ+259,top:deckY+68,out:1}
  ]
  addEjectors(frame,ends,{B1:blue,B2:red,B3:ivory,B4:ivory,B5:red},nickel)

  // Keep the folded handles inside the two end plates. The return on
  // each plate faces out so the cards can slide straight into B6.
  for (const [x,w] of [[-136,56],[39,62]]) {
    for (const {z,top,out} of ends) {
      const foot = deckY+2
      box(frame,alloy,w,top-foot,2,x,(foot+top)/2,z,.75)
      box(frame,alloy,w,2,4.5,x,top,z+out*1.25,.6)
      if (out>0) box(frame,alloy,w,1.8,6,x,foot-.35,z+2,.5)
      for (const dx of [-w/2+5,w/2-5]) {
        cylinder(frame,nickel,2,1.2,x+dx,top+1.6,z+out*1.25,12)
      }
    }
    const [back,front] = ends
    cylinder(frame,alloy,2.25,front.z-back.z-2,x-w/2+1,deckY+46,
      (back.z+front.z)/2).rotation.x = Math.PI/2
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

// The folded pair on the core driver (PA4TIM, ControlCoreSet.jpg).
// Local +Y points up for both ends. Turning the moulding about Y puts
// its broad heel on the outboard side without reversing the taper.
function addEjectors(frame,ends,colors,nickel) {
  const profile = new THREE.Shape()
  profile.absarc(0,0,2.42,Math.PI/2,2*Math.PI,false)
  profile.quadraticCurveTo(5.25,.32,5.25,4.15)
  profile.lineTo(.65,19.45)
  profile.quadraticCurveTo(.45,20,.05,19.5)
  profile.lineTo(-.4,5.4)
  profile.closePath()
  const blade = new THREE.ExtrudeGeometry(profile,{
    depth:1.76,bevelThickness:.2,bevelSize:.18,bevelSegments:2,curveSegments:6
  }).translate(0,0,-.88)
  // Rolled rims on a hollow rivet pass through the common mounting bore.
  const rivet = new THREE.LatheGeometry([
    [.36,-1.16],[1.52,-1.16],[1.66,-1.06],[1.66,-.81],[.72,-.81],
    [.72,3.13],[1.12,3.13],[1.12,3.36],[.92,3.52],[.46,3.52],
    [.36,3.41],[.36,-1.16]
  ].map(([r,y])=>new THREE.Vector2(r,y)),16)
  const guides = group(frame,'Card guides')
  for (const card of frame.children) {
    const color = colors[card.userData.card?.id]
    if (!color) continue
    for (const [i,[x,y]] of ejectorPivots.entries()) {
      const lever = group(card,i ? 'Front ejector' : 'Rear ejector',x,y,0)
      mesh(lever,blade,color,0,0,2.04).rotation.y = i ? 0 : Math.PI
      mesh(lever,rivet,nickel).rotation.x = Math.PI/2

      // Matching channels on the end plates straddle each card edge.
      const {z,top,out} = ends[i]
      const guide = group(guides,'Guide '+card.userData.card.id,card.position.x,top-8,z-out)
      box(guide,color,6.4,14,2.5,0,0,-out*1.25,.35)
      const reach = out<0 ? 6 : 8
      for (const side of [-1,1]) box(guide,color,2.1,14,reach,side*2.15,0,-out*reach/2,.35)
    }
  }
}
