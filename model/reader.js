// HP 9100B service manual, figures 6 and 30. A40 is the transverse unit
// just behind the keyboard. Its logic board faces the rear of the machine.
// Component banks after PA4TIM's cardreaderlogic.jpg and AnalogMiko's photo 11.
import * as THREE from 'three'
import { box, cylinder, group, label, material, mesh } from './parts.js'
import { circuit } from './pcb.js'

export function addReader(base) {
  const b = circuit(base,'A40','Magnetic card reader',
    'Reads programs from magnetic cards and records them back onto a card. The motor pulls the card past the magnetic head.','-Z')
  const {card,laminate,block,pin,pad,can,track,axial,finger,silver,red,black,sand} = b
  card.position.set(-50,64,76)
  card.rotation.y = Math.PI

  // A front backing plate carries the circuit board and the transport.
  const steel = material(0xadada3,.37,.46)
  const frame = group(card,'Reader mounting plate')
  box(frame,steel,322,50,2,-49,0,-5,1)
  box(frame,steel,322,2,9,-49,-24,-8)
  for (const x of [-202,-184,78,100]) {
    pin(silver,x,0,-6.6,2.7,1.4)
    block(black,x,0,-7.33,3.5,.6,.12)
  }
  laminate(0,0,222,48)
  laminate(-25,-27,62,6)
  for (let i=0; i<20; i++) {
    const x=-53.5+3*i
    finger(x,-26,2.3,7)
    track(x,-23,x+i*.4-4,-18)
    pad(x,-22)
  }
  for (const y of [-19,-5,7,19]) {
    for (let x=-107;x<100;x+=36) {
      track(x,y,x+18,y)
      track(x+18,y,x+22,y+3)
      track(x+22,y+3,x+32,y+3)
      track(x+32,y+3,x+36,y)
    }
  }
  for (const [x,y,n] of [[-104,-12,13],[-88,-2,10],[-30,-12,10],[14,-12,24],[52,-1,15],[-93,12,12],[4,11,8]]) {
    for (let i=0;i<n;i++) axial(x+i*4,y,i%3?sand:black,5,1)
  }
  for (const [x,y,n] of [[-107,-21,9],[-103,4,9],[-31,0,9],[53,6,9]]) {
    for (let i=0;i<n;i++) can(x+i*6.35,y,1.93)
  }
  for (const x of [-41,-17,5,24,46,65,91,103]) can(x,18,3.6,silver)
  for (const x of [-106,-100,-27,-7,38,76]) axial(x,15,red,9,2.5,'y',false)
  axial(-37,-7,silver,16,3.1,'y',false)
  label(card,'MADE IN U.S.A.',19,2.9,83,-22,.2,'#fae4a3')
  for (const x of [-101,98]) pin(silver,x,0,1.3,2,2.5)
  b.finish()

  const drive = group(card,'Card transport',-160,2,31)
  const dark = material(0x343537)
  const ivory = material(0xe1d9b6)
  const shaft = (mat,x,z,r,w) => {
    cylinder(drive,mat,r,w,x,0,z,24).rotation.z=Math.PI/2
  }
  // Aluminium motor housing, clamping band and drive cam.
  shaft(steel,0,13,17.5,33)
  for (const x of [-16,16]) shaft(silver,x,13,18,2)
  shaft(steel,18,13,17,3)
  shaft(dark,-19,13,9,5)
  shaft(silver,-24,13,3,6)
  for (const x of [-28,27]) {
    box(drive,steel,3,37,55,x,2.5,-4,.65)
    for(const z of [-25,18]) cylinder(drive,silver,2.4,1.6,x,21,z)
  }
  box(drive,steel,60,35,4,0,1,-6,.6)
  box(drive,dark,51,33,2,0,0,-9)
  box(drive,steel,59,38,5,0,2,-15,.6)
  for (const x of [-18,18]) {
    cylinder(drive,ivory,3.2,9,x,11,-11,16)
    box(drive,silver,6,6,14,x,16,-13)
  }
  box(drive,black,51,3,8,0,20,-11)
  for (const z of [-16,-5]) box(drive,steel,59,2,2,0,21,z)
  box(card,dark,12,8,4,-126,-11,-2,.6)
  // Short wires terminate at the motor and feedthrough on the plate.
  for (const [i,mat] of [ivory,black,red].entries()) {
    const path = [[-128,-11,-4],[-133,0,9],[-134,20,23],[-150,22,37],[-172,20,39],[-174,13,45]]
      .map(([x,y,z]) => new THREE.Vector3(x+i*1.8,y,z+i*2))
    mesh(card,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path),22,.84,6),mat)
  }
}
