import * as THREE from 'three'
import { material } from './parts.js'

// Bind a straight loom along +Z. Each cross-section moves as a unit
// so a bend cannot squeeze the outer wires through the central one.
function insulatedWires(wires,radius,segments,pitch) {
  const sides = 6
  const positions=[], normals=[], colors=[], faces=[], indices=[], weights=[]
  for (const {colour,u,v} of wires) {
    const tint = new THREE.Color(colour)
    for (let i=0;i<=segments;i++) {
      const row = positions.length/3
      for (let j=0;j<sides;j++) {
        const a = j*2*Math.PI/sides
        const x = Math.cos(a), y = Math.sin(a)
        positions.push(u+radius*x,v+radius*y,i*pitch)
        normals.push(x,y,0)
        colors.push(tint.r,tint.g,tint.b)
        indices.push(i,0,0,0)
        weights.push(1,0,0,0)
        if (i===segments) continue
        const k=row+j, next=row+(j+1)%sides
        faces.push(k,next,k+sides, next,next+sides,k+sides)
      }
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3))
  geometry.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3))
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
  geometry.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(indices,4))
  geometry.setAttribute('skinWeight',new THREE.Float32BufferAttribute(weights,4))
  geometry.setIndex(faces)
  return geometry
}

// Parallel transport keeps the cross-section stable through inflections.
// Spread the residual roll along the wire to match both clamped ends.
function pose({path,start,end,twist=0},segments,bounds) {
  const {normals,binormals,tangents} = path.computeFrenetFrames(segments,false)
  const roll = (i,dir) => Math.atan2(dir.dot(binormals[i]),dir.dot(normals[i]))
  const a = roll(0,start), delta = roll(segments,end)-a
  const turn = Math.atan2(Math.sin(delta),Math.cos(delta))
  const basis = new THREE.Matrix4()
  let prev, inverse
  return path.getSpacedPoints(segments).map((p,i)=>{
    bounds.expandByPoint(p)
    const t=i/segments
    const normal = normals[i].applyAxisAngle(tangents[i],a+turn*t+twist*Math.sin(Math.PI*t))
    const binormal = binormals[i].crossVectors(tangents[i],normal)
    const q = new THREE.Quaternion().setFromRotationMatrix(
      basis.makeBasis(normal,binormal,tangents[i]))
    // Store local transforms so the same rig plays in a glTF viewer.
    const position = prev ? p.clone().sub(prev).applyQuaternion(inverse) : p
    const quaternion = prev ? inverse.multiply(q) : q.clone()
    prev = p
    inverse = q.invert()
    return {position,quaternion}
  })
}

export function rigCable(parent,name,wires,radius,segments,solve) {
  const rest = solve(0)
  const pitch = rest.path.getLength()/segments
  const jacket = material(0xffffff,.53)
  jacket.vertexColors = true
  const cable = new THREE.SkinnedMesh(insulatedWires(wires,radius,segments,pitch),jacket)
  cable.castShadow = cable.receiveShadow = true
  cable.name = name
  const bones = []
  for (let i=0;i<=segments;i++) {
    const bone = new THREE.Bone()
    bone.name = name+' joint '+i
    if (i) bone.position.z = pitch
    const previous = bones.at(-1) ?? cable
    previous.add(bone)
    bones.push(bone)
  }
  cable.bind(new THREE.Skeleton(bones))
  parent.add(cable)

  // Solve only on first opening. At runtime the hinge angle selects two
  // neighbouring poses, including when the user reverses the lid.
  const count = 24
  const bounds = new THREE.Box3()
  const poses = Array.from({length:count+1},(_,i)=>
    pose(i ? solve(i/count) : rest,segments,bounds))
  cable.boundingSphere = bounds.expandByScalar(5).getBoundingSphere(new THREE.Sphere())
  function interpolate(i,t,position,quaternion) {
    const f = t*count, k = Math.min(count-1,Math.floor(f))
    const a = poses[k][i], b = poses[k+1][i]
    position.lerpVectors(a.position,b.position,f-k)
    quaternion.slerpQuaternions(a.quaternion,b.quaternion,f-k)
  }
  let last
  function bend(t) {
    if (t===last) return
    for (let i=0;i<bones.length;i++) interpolate(i,t,bones[i].position,bones[i].quaternion)
    last = t
  }
  bend(0)
  function tracks(times,progress) {
    const p = new THREE.Vector3(), q = new THREE.Quaternion()
    return bones.flatMap(({uuid},i)=>{
      const positions=[], rotations=[]
      for (const t of progress) {
        interpolate(i,t,p,q)
        p.toArray(positions,positions.length)
        q.toArray(rotations,rotations.length)
      }
      return [
        new THREE.VectorKeyframeTrack(uuid+'.position',times,positions),
        new THREE.QuaternionKeyframeTrack(uuid+'.quaternion',times,rotations)
      ]
    })
  }
  return {bend,tracks}
}
