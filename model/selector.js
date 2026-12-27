import * as THREE from 'three'
import { box, cylinder, group, material, mesh, plate, texture } from './parts.js'

// A soft contact shadow under the hub and nuts keeps the scale of the
// details legible when they're smaller than a texel in the scene shadow.
function waferFinish() {
  const ceramic = material(0xffffff,.57)
  ceramic.map = texture(288,288,ctx => {
    ctx.translate(144,144)
    ctx.scale(12,-12)
    ctx.fillStyle = '#efdeb5'
    ctx.fillRect(-12,-12,24,24)
    function shadow(x,r) {
      const penumbra = ctx.createRadialGradient(x,0,r*.84,x,0,r+1.2)
      penumbra.addColorStop(0,'#472611b0')
      penumbra.addColorStop(.48,'#63360f45')
      penumbra.addColorStop(1,'#8a451400')
      ctx.fillStyle = penumbra
      ctx.fillRect(x-r-1.2,-r-1.2,2*r+2.4,2*r+2.4)
    }
    shadow(0,5)
    for (const x of [-9.45,9.45]) shadow(x,2.1)
  })
  return ceramic
}

// The right end of the DECIMAL DIGITS shaft carries a wafer switch.
// Use the side view as the construction plane, with +Z along the shaft.
export function addSelector(deck,wheel) {
  const fixed = group(deck,'Decimal selector')
  fixed.position.copy(wheel.position)
  const rotor = group(wheel,'Selector spindle and wiper')
  for (const part of [fixed,rotor]) part.quaternion.set(.5,.5,.5,.5)
  const dark = material(0x302820,.62)
  const nickel = material(0xc8c5be,.31,.62)
  const brass = material(0xb59157,.37,.61)
  const bronze = material(0x80603d,.43,.49)
  const post = (parent,mat,x,y,r,a,b,sides=20) =>
    cylinder(parent,mat,r,b-a,x,y,(a+b)/2,sides).rotateX(Math.PI/2)
  const turned = (parent,mat,x,section,sides=20) => mesh(parent,
    new THREE.LatheGeometry(section.map(p=>new THREE.Vector2(...p)),sides),mat,x).rotateX(Math.PI/2)

  // The bent bracket mounts under the keyboard. Two stand-offs clamp
  // the wafer independently of the drive shaft that runs between them.
  plate(fixed,material(0x212022),46,36,.7,3,0,-5,5.57,.12,[[0,5,7,7,3.4]])
  plate(fixed,nickel,23,22,1.5,3,0,1.9,6.68,.14,[[0,-1.9,6,6,2.9]])
  box(fixed,nickel,23,1,5.6,0,12.55,8.95,.14)
  post(fixed,dark,0,0,8.1,7.45,15.75,32)
  for (const x of [-9.45,9.45]) {
    post(fixed,brass,x,0,1.48,7.45,16.2)
    post(fixed,nickel,x,0,1.94,17.4,17.85)
    turned(fixed,nickel,x,[[1.5,17.85],[1.89,18.05],[1.89,19.05],[1.56,19.25],[.94,19.25]],6)
    turned(fixed,bronze,x,[[1,17.85],[1,19.8],[.8,20],[0,20]])
  }

  // Cut the radial windows and small eyelets through the cream insulator.
  const wafer = new THREE.Shape()
  const eyelet = new THREE.Path().absarc(0,0,.39,0,2*Math.PI,true).getPoints(4)
  wafer.absarc(0,0,11.75,0,2*Math.PI,false)
  wafer.holes.push(new THREE.Path().absarc(0,0,3,0,2*Math.PI,true))
  for (let i=0; i<10; i++) {
    const a = (i+.5)*Math.PI/5, c = Math.cos(a), s = Math.sin(a)
    const slot = [[4.65,-.34],[7.9,-.49],[7.9,.49],[4.65,.34]]
    wafer.holes.push(new THREE.Path(slot.map(([r,d]) => new THREE.Vector2(r*c-d*s,r*s+d*c))))
    wafer.holes.push(new THREE.Path(eyelet.map(p => new THREE.Vector2(p.x+9.67*c,p.y+9.67*s))))
  }
  const disc = new THREE.ExtrudeGeometry(wafer,{depth:1.2,bevelEnabled:false,curveSegments:20})
  const {position,uv} = disc.attributes
  for (let i=0; i<uv.count; i++) uv.setXY(i,.5+position.getX(i)/24,.5+position.getY(i)/24)
  mesh(fixed,disc,waferFinish(),0,0,16.2).name = 'Contact wafer'

  post(rotor,bronze,0,0,2.62,4.75,17.6)
  post(rotor,bronze,0,0,4.97,17.6,18,32)
  turned(rotor,brass,0,[[3.32,18],[2.96,18.4],[2.85,19.41],[2.44,19.76],[0,19.76]])
  turned(rotor,nickel,0,[[2.35,19.76],[2.08,20],[.56,20],[.32,19.81],[0,19.81]])
  box(rotor,bronze,1.44,4.6,.31,0,5.1,18.14)
  post(rotor,nickel,0,6.94,.54,17.43,18.44,10)

  // Four encoded lines and their common return. The solder tags stay
  // fixed as the drum turns. Dress the leads below the rim into the deck.
  const ivory = material(0xd3c29e,.64)
  const brown = material(0x845037,.67)
  for (const [i,degrees] of [216,252,288,324,72].entries()) {
    const a = degrees*Math.PI/180, c = Math.cos(a), s = Math.sin(a)
    const tag = group(fixed,'Solder tag')
    tag.rotation.z = a
    box(tag,brass,3.8,1.34,.3,11.23,0,17.55)
    turned(tag,nickel,9.65,[[.65,17.7],[.62,17.94],[.36,18.09],[0,18.09]],10)
    post(tag,nickel,12.48,0,.64,15.28,17.96,10)
    const x = i*4-6
    const bend = i===4 ? [[8,11,14],[13,6,14],[14,-5,13]] : []
    const path = [[12.48*c,12.48*s,15.5],[13.05*c,13.05*s,14.6],...bend,
      [x,-16,12-i],[x,-23,8],[x,-25,0],[x,-24,-6.8]]
    const curve = new THREE.CatmullRomCurve3(path.map(p => new THREE.Vector3(...p)))
    mesh(fixed,new THREE.TubeGeometry(curve,path.length*3,.44,6),i%2 ? brown : ivory)
  }
}
