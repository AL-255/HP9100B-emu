import * as THREE from 'three'
import { box, cylinder, group, material, mesh, plate } from './parts.js'
import { addVentedLiner } from './underside.js'

// The sloping keyboard cassette stays bolted to the lower tray. Its felt
// strip and brackets are hidden by the front of the casting when closed.
export function addTray(root) {
  const tray = group(root,'Chassis tray')
  const alloy = material(0xbab7a5,.48,.45)
  const nickel = material(0xb8b9b7,.32,.7)
  const felt = material(0x2c2c29,.95)
  const rubber = material(0x17191a,.76)
  const paint = material(0xbdbbad,.55,.08)
  // The card rack bolts to the bottom of the well. Only the keyboard
  // has a raised bed. The two long ROM sense boards pass underneath it.
  addVentedLiner(tray,alloy)
  plate(tray,paint,393,471,2.5,7,0,32.6,0,.4,
    [[0,68,376,316,6]]).rotation.x = -Math.PI/2
  for (const x of [-182,182]) {
    box(tray,alloy,4,23,140,x,19.5,155,.65)
  }

  const cassette = group(tray,'Keyboard cassette')
  // The pan stops inboard of the decimal drum. The two flanged feet
  // straddle the shaft, leaving the selector visible from the right.
  const pan = new THREE.Shape([[-91,39],[-91,104],[-207,75],[-207,39]]
    .map(p=>new THREE.Vector2(...p)))
  mesh(cassette,new THREE.ExtrudeGeometry(pan,{depth:324,bevelSize:.75,
    bevelThickness:.75,bevelSegments:2}),rubber,-162).rotation.y = Math.PI/2
  box(cassette,rubber,327,4,117,0,86,148,.7).rotation.x = Math.atan(.25)
  box(cassette,felt,351,12,20,0,50,215,2)
  box(cassette,rubber,345,5,21,0,43,215,1)
  box(cassette,alloy,355,31,2,0,78,89,.8)
  for (const x of [-192,192]) {
    const side = Math.sign(x)
    box(tray,paint,6,5,451,x,33,0,1)
    for (const z of [106,195]) {
      const top = 91+(148-z)/4-3.5
      box(cassette,rubber,23,3,22,side*174.5,35.35,z,.65)
      box(cassette,rubber,5,top-36,18,side*165.5,(top+36)/2,z,.6)
      for (const dz of [-10,10]) {
        const y = top-dz/4
        const web = new THREE.Shape([[163,36],[186,36],[186,39],
          [176,y-4],[176,y],[163,y]].map(([x,h])=>new THREE.Vector2(side*x,h)))
        mesh(cassette,new THREE.ExtrudeGeometry(web,{depth:2,bevelEnabled:false}),rubber,0,0,z+dz-1)
      }
      cylinder(cassette,nickel,4.3,.75,side*178,37.2,z,20)
      cylinder(cassette,alloy,3.7,2.8,side*178,38.95,z,6)
    }
  }
  box(tray,paint,386,6,4,0,33,232,.75)
  box(tray,alloy,252,3.5,18,0,35,-232,.6)
  for (const x of [-105,-65,65,105]) {
    cylinder(tray,nickel,3,1.2,x,37,-233,16)
  }
}

export function addLidMounts(lid) {
  const frame = group(lid,'Lid mounting rails')
  const enamel = material(0xd7d5c6,.54,.1)
  const dark = material(0x3c3b32,.63)
  const steel = material(0xa8aaaa,.32,.58)
  // Folded shield under the shelf. The dark lip wraps around the edge
  // of the plate and stands slightly proud of the steel on both sides.
  const shield = group(frame,'Shelf shield',0,105.3,64)
  shield.rotation.x = -Math.atan(.02)
  box(shield,steel,363,2,38,0,0,0,.65)
  box(shield,dark,363,5,9,0,-2,15,1.25)
  box(shield,dark,347,5,7,0,-2,-15,1)
  for (const x of [-156,28,158]) {
    box(shield,steel,11,4,28,x,-2,-2,.8)
    for (const z of [-12,9]) {
      cylinder(shield,dark,3,.9,x,-4,z)
      cylinder(shield,steel,2.4,1.5,x,-4,z)
      box(shield,dark,3,.2,.6,x,-4.8,z).rotation.y = x
    }
  }
  for (const x of [-53,94]) {
    box(shield,steel,124,3,25,x,-1,-2,1)
    for (const dx of [-54,54]) {
      box(shield,steel,3,4,23,x+dx,-4,-2,1)
      cylinder(shield,dark,2,1,x+dx,-6,-10)
    }
  }
  // Bosses around the removable keyboard insert face down into the case.
  function boss(x,y,z) {
    cylinder(frame,enamel,5,8,x,y,z)
    cylinder(frame,dark,2.6,.6,x,y-4,z)
    cylinder(frame,steel,1.7,.75,x,y-4,z)
    box(frame,dark,2.6,.2,.5,x,y-4.45,z)
  }
  for (const x of [-183,-105,0,105,183]) boss(x,71,219)
  for (const side of [-1,1]) {
    box(frame,enamel,10,45,11,side*194,58.5,71,2)
    boss(side*194,41,71)
    box(frame,enamel,10,59,12,side*193,68,-135,2)
    boss(side*193,41,-135)
    boss(side*167,162,-132)
    box(frame,steel,3,36,40,side*188,53,-146,1)
    for (const z of [-156,-136]) {
      cylinder(frame,dark,3,3.5,side*188,49,z,16).rotation.z = Math.PI/2
    }
  }
  // Moving leaf reaches the fixed hinge barrel through alternating tabs.
  box(frame,steel,251,23,2,0,49,-238,.7)
  for (let i = -8; i <= 8; i += 2) {
    box(frame,steel,13,6,5,i*13.4,37,-240,.6)
  }
}
