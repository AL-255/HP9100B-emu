import * as THREE from 'three'
import { box, cylinder, group, loft, material, mesh } from './parts.js'
import { romY } from './rack.js'

// X is the half-width. The shield has tighter corners at its rear fold.
export function ring(x,y,back,front,r,rearRadius=r) {
  const row = []
  for (let corner=0;corner<4;corner++) {
    const radius = corner<2 ? r : rearRadius
    const cx = (corner===0 || corner===3) ? x-radius : radius-x
    const cz = corner<2 ? front-radius : back+radius
    for (let i=0;i<=8;i++) {
      const a = (corner+i/8)*Math.PI/2
      row.push([cx+radius*Math.cos(a),y,cz+radius*Math.sin(a)])
    }
  }
  return [...row,row[0]]
}

// HP service manual fig. 29 and the underside photograph. Each side has
// three pairs of air inlets and a row of three across its rear corner.
const vents = []
for (const side of [-1,1]) {
  for (const z of [-134,-118,-45,-29,44,60]) vents.push([side*172,z])
  for (const x of [141,157,173]) vents.push([side*x,-216.5])
}

function turn(profile,segments) {
  return new THREE.LatheGeometry(profile.map(([r,y]) => new THREE.Vector2(r,y)),segments)
}

function face(parent,mat,rim,up,radius) {
  const sign = up ? -1 : 1
  const shape = new THREE.Shape(rim.slice(0,-1).map(([x,,z]) => new THREE.Vector2(x,sign*z)))
  if (radius) {
    for (const [x,z] of vents) {
      const hole = new THREE.Path()
      hole.absarc(x,sign*z,radius,0,2*Math.PI)
      shape.holes.push(hole)
    }
  }
  const cap = new THREE.ShapeGeometry(shape,10)
  mesh(parent,cap,mat,0,rim[0][1],0).rotation.x = sign*Math.PI/2
}

// Match the hole profiles through both layers, including the apertures
// in the separately loaded aluminium tray that sits on the casting.
function perforate(parent,mat,bottom,top,profile) {
  face(parent,mat,bottom,false,profile.at(-1)[0])
  face(parent,mat,top,true,profile[0][0])
  const holes = new THREE.InstancedMesh(turn(profile,20),mat,vents.length)
  holes.name = 'Air inlet walls'
  holes.castShadow = holes.receiveShadow = true
  const pose = new THREE.Matrix4()
  vents.forEach(([x,z],i) => holes.setMatrixAt(i,pose.makeTranslation(x,0,z)))
  parent.add(holes)
}

export function addVentedLiner(tray,alloy) {
  const bottom = ring(186.5,5.8,-223,125,5)
  const top = ring(186.5,7,-223,125,5)
  loft(tray,alloy,[bottom,top],true)
  perforate(tray,alloy,bottom,top,[[5,7],[4.8,6.8],[4.8,5.8]])
}

export function addUnderside(base,paint,steel,bottom,floor) {
  perforate(base,paint,bottom,floor,[[4.8,5.8],[4.8,4.9],[5,4.5],[5.4,4.25],[5.8,4.2]])

  // The view through the vents terminates in the shadow of the ROM rack
  // and side channels even when the electronics aren't loaded. Keep the
  // shadow at the rack, 10 mm clear of the air inlets, facing down only.
  const rack = new THREE.Shape([[-187,-228],[187,-228],[187,121],[81,121],
    [81,-102],[-81,-102],[-81,121],[-187,121]].map(p=>new THREE.Vector2(...p)))
  const shadow = mesh(base,new THREE.ShapeGeometry(rack),material(0x141915,.9),0,romY-.85,0)
  shadow.name = 'ROM rack shadow'
  shadow.rotation.x = Math.PI/2
  shadow.castShadow = false

  // Fade the narrow contact shadows into the paint using vertex colours
  // on the lips, without allocating a texture the size of the casting.
  const shade = paint.clone()
  shade.vertexColors = true
  function contact(parent,edge) {
    const rows = [0,.8,2.5].map(edge)
    const part = loft(parent,shade,rows,true)
    const colors = [.3,.73,1].flatMap(i => Array(rows[0].length*3).fill(i))
    part.geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
    part.castShadow = false
  }

  // The thin cover projects behind the casting below the mains panel.
  // Its two front corners are rounded, leaving room for the wider feet.
  const cover = group(base,'Bottom access cover')
  const shield = [ring(130.4,2.7,-243.4,155.4,7.4,1),ring(131,3.1,-244,156,8,1.6),
    ring(131,4.17,-244,156,8,1.6)]
  face(cover,paint,shield[0],false)
  face(cover,paint,shield.at(-1),true)
  loft(cover,paint,shield,true)
  box(cover,paint,261.8,4.3,18,0,6.2,-235,.8)
  contact(base,d => {
    const x = 131+d
    const corners = ring(x,4.14,-229,156+d,8+d).slice(0,18)
    return [[x,4.14,-229],...corners,[-x,4.14,-229]]
  })

  const rubber = material(0x252424,.46)
  const dark = material(0x161514,.8)
  // Turn each pad down to a flat annulus on the tabletop. A screw seats
  // in the recess at the centre, clear of the contact surface.
  for (const [name,x,z,r,h] of [['Rear',84,-225,12.6,2.7],['Front',161,178,14.3,4.2]]) {
    const foot = turn([[3.5,h],[3.5,.7],[4,.2],[5,0],[r-3.5,0],[r-2,.35],
      [r-.55,h*.5],[r,h-.35],[r-.2,h],[3.5,h]],32)
    for (const side of [-1,1]) {
      const pad = group(base,name+' rubber foot',side*x,0,z)
      mesh(pad,foot,rubber)
      contact(pad,d => Array.from({length:33},(_,i) => {
        const a = i*Math.PI/16
        return [(r+d)*Math.cos(a),h-.06,(r+d)*Math.sin(a)]
      }))
      cylinder(pad,steel,2.8,h-1.1,0,(h+1.1)/2,0,16)
      box(pad,dark,4.5,.1,.65,0,1.1,0).rotation.y = side*.6
    }
  }
  for (const [x,z,y] of [[-28,-225,2.7],[-115,114,2.7],[115,114,2.7],
                         [-174,114,4.2],[174,114,4.2]]) {
    cylinder(base,dark,1.65,.3,x,y,z,12)
    cylinder(base,steel,1.3,.35,x,y,z,12)
    box(base,dark,2,.1,.48,x,y-.18,z).rotation.y = x
  }
}
