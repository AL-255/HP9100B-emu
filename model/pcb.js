// Build in the component plane of a single circuit card. Small parts are
// instanced per board, so a whole assembly can be picked and lit together.
import * as THREE from 'three'
import { group, material } from './parts.js'

export function circuit(parent,id,title,description,face) {
  const card = group(parent,id+' '+title)
  card.userData.card = {id,title,description,face}
  const square = new THREE.BoxGeometry()
  const round = new THREE.CylinderGeometry(1,1,1,16)
  const small = new THREE.CylinderGeometry(1,1,1,6)
  const batches = new Map()
  const pose = new THREE.Object3D()
  function add(geometry,mat,x,y,z,w,h,d,rx,ry,rz) {
    if (!batches.has(mat)) batches.set(mat,new Map())
    const shapes = batches.get(mat)
    if (!shapes.has(geometry)) shapes.set(geometry,[])
    pose.position.set(x,y,z)
    pose.rotation.set(rx,ry,rz)
    pose.scale.set(w,h,d)
    pose.updateMatrix()
    shapes.get(geometry).push(pose.matrix.clone())
  }
  function finish() {
    for (const [mat,shapes] of batches) {
      for (const [geometry,poses] of shapes) {
        const parts = new THREE.InstancedMesh(geometry,mat,poses.length)
        poses.forEach((matrix,i) => parts.setMatrixAt(i,matrix))
        parts.castShadow = parts.receiveShadow = true
        card.add(parts)
      }
    }
    return card
  }
  function block(mat,x,y,z,w,h,d,a=0) {
    add(square,mat,x,y,z,w,h,d,0,0,a)
  }
  function pin(mat,x,y,z,r,h,axis='z') {
    add(r<1.65?small:round,mat,x,y,z,r,h,r,axis==='z'?Math.PI/2:0,0,axis==='x'?Math.PI/2:0)
  }

  const foil = material(0xe4bb6e,.36,.39)
  const silver = material(0xe1dccb,.3,.45)
  const red = material(0xb7321d,.43)
  const black = material(0x28211f,.5)
  const sand = material(0xe5c89c)
  const pcb = material(0x2a7975,.44)
  const green = material(0x7ab595,.5)
  function laminate(x,y,w,h) {
    block(pcb,x,y,-.8,w,h,1.6)
  }
  // Simplified copper runs and plated feed-throughs, not a wiring diagram.
  function track(x,y,toX,toY) {
    const dx=toX-x, dy=toY-y
    block(foil,x+dx/2,y+dy/2,.04,Math.hypot(dx,dy)+.25,.67,.08,Math.atan2(dy,dx))
  }
  function pad(x,y) {
    pin(foil,x,y,.08,.84,.14)
    pin(silver,x,y,.22,.55,.34)
    pin(silver,x,y,-1.69,.63,.23)
  }
  function can(x,y,r=2,top=red) {
    const h=r*1.35
    pin(silver,x,y,.75,r+.38,1)
    pin(r>3?silver:black,x,y,1+h/2,r,h)
    pin(top,x,y,h+1,r-.2,.22)
    for (const dx of [-r*.75,r*.75]) pad(x+dx,y-.8*r)
  }
  function axial(x,y,mat=sand,length=6,r=1,axis='y',bands=true) {
    const z = r+.57
    pin(mat,x,y,z,r,length,axis)
    pin(silver,x,y,z,.27,length+3,axis)
    for (const side of [-1,1]) {
      const dx=axis==='x'?side:0, dy=axis==='y'?side:0
      const a=length/2+1.5
      pin(silver,x+a*dx,y+a*dy,z/2,.27,z,'z')
      pad(x+a*dx,y+a*dy)
      if (bands) {
        const b=length*.27
        pin(side===1?black:red,x+b*dx,y+b*dy,z,r+.04,length*.105,axis)
      }
    }
    if (bands) pin(black,x,y,z,r+.04,length*.11,axis)
  }
  return { card,block,pin,laminate,track,pad,can,axial,finish,foil,silver,red,black,sand,green }
}
