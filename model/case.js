import * as THREE from 'three'
import { box, cylinder, grainNormal, group, loft, material, mesh, texture } from './parts.js'

const mirror = ([x,y,z]) => [-x,y,z]
const across = p => [mirror(p),p]
const samples = (n, fn) => Array.from({length:n+1}, (_,i) => fn(i/n))

// Keep the lower skirt at its original width. At the diagonal crease
// the draft changes from 1.6° to just under 12° from vertical.
const creaseY = z => 95.5 - .146*z
function flank(y,z) {
  const draft = .028*(y-31) + .18*Math.max(0,y-creaseY(z))
  return [203-draft,y,z]
}

// Cross-section from the opening to the flank. The first few mm are a
// narrow flat rim. The radius of the casting changes along the full length.
function shoulder(lip, rim, end) {
  const a = new THREE.Vector3(...lip), b = new THREE.Vector3(...rim)
  const d = new THREE.Vector3(...end)
  const c = d.clone().lerp(b,.42)
  c.x = flank(c.y,c.z)[0]
  const tangent = b.clone().sub(a).normalize()
  const arc = new THREE.CubicBezierCurve3(b, b.clone().addScaledVector(tangent,
    .54*(d.x-b.x)), c, d)
  return [lip,...arc.getPoints(12).map(v => v.toArray())]
}

function castProfile() {
  const rows = []
  function edge(x,y,z,flat,ey,ez) {
    rows.push(shoulder([x,y,z],[x+flat,y,z],flank(ey,ez)))
  }
  // The long diagonal crease on the side joins the front chamfer at its
  // lower edge. The nose has a small break on each edge of the bevel.
  const front = 175.5
  edge(front,31,241,15.5,31,229)
  edge(front,31.3,241.7,15.5,31.3,229.6)
  edge(front,32,242,15.5,32,230)
  edge(front,62.4,240.6,15,creaseY(228.4),228.4)
  edge(front,63.3,240.3,15,62.55,228)
  edge(front,71.8,234.2,14.3,63.3,221)
  edge(front,72.65,233,14.2,63.65,219.6)
  edge(front,73.15,231.5,14.1,64,218)
  const bevel = rows.length-1
  // Roll the perimeter into a recessed seat for the keyboard. The straight
  // section and both front corner arcs share the same sloped datum.
  const deckY = z => 131.025 - z/4
  for (const [x,z] of samples(12,t => {
    const a = t*Math.PI/2
    return [front+7.25*Math.sin(a),203.3+7.03*Math.cos(a)]
  })) {
    const ey = deckY(z)-9.3
    edge(x,deckY(z),z,189.4-x,ey,z-3)
  }
  edge(182.75,deckY(99),99,5.25,deckY(99)-10.7,96.3)
  const sill = rows.length-1

  // Tangent blend between the keyboard and the upright part of the visor.
  const knee = new THREE.QuadraticBezierCurve(new THREE.Vector2(99,deckY(99)),
    new THREE.Vector2(83,deckY(83)),new THREE.Vector2(78,130))
  for (let i = 1; i <= 16; i++) {
    const t = i/16
    const {x:z,y} = knee.getPoint(t)
    const normal = knee.getTangent(t)
    const x = 182.75-2.3*t*t
    edge(x,y,z,5.25-1.25*t,y+11*normal.x,z-11*normal.y)
  }

  // Roll the thin visor lip into the shoulder. Keep the outer curve
  // inside the inclined side plane all the way around the corner.
  edge(177.6,159,71.4,4,155,60.5)
  const turn = rows.length
  const brow = shoulder([159,204.6,55],[162,204.58,55],flank(184.7,45))
  for (let i = 0; i < brow.length; i++) {
    const a = i*Math.PI/(2*(brow.length-1)), s = Math.sin(a), c = Math.cos(a)
    const lip = [159+15*c,187+15*s,65-3.2*s]
    const rim = new THREE.Vector3(159+17*c,187+19*s,65-4.1*s)
    const end = new THREE.Vector3(...brow.at(-1-i))
    const arc = new THREE.CubicBezierCurve3(rim,
      rim.clone().add(new THREE.Vector3(4.5*c,-.5*s,-2.7*s)),
      end.clone().add(new THREE.Vector3(-.65*c,1.8-1.3*s,9-6.3*s)), end)
    rows.push([lip,...arc.getPoints(12).map(v => v.toArray())])
  }
  const crest = rows.length-1
  rows.push(brow)

  // The roof bows up across its width and falls away towards the rear.
  // Each station specifies the edge of the crown and the side tangent.
  const roof = [
    [159,202.3,39,183,29], [159.5,198.1,14,179.7,5],
    [160.5,193,-13,175.4,-21], [162,187.4,-42,170.5,-49],
    [164,181.4,-72,165.1,-78], [166,175,-102,159.6,-107],
    [169,168.4,-132,153.7,-136], [172,161.5,-162,147.6,-165],
    [175,154.8,-189,141.7,-191], [179,150.5,-203,137,-203]
  ]
  for (const [x,y,z,ey,ez] of roof) {
    rows.push(shoulder([x,y,z],[x+3,y-.02,z],flank(ey,ez)))
  }
  edge(181.5,147,-210,3,133,-208)
  const slots = rows.length-1
  edge(181.5,144,-217,4,132,-212)
  edge(181.5,139,-223,4,creaseY(-215),-215)
  edge(181.5,133,-227,5,125,-217)
  edge(181.5,126,-229,6,120,-218)
  edge(181.5,107,-232.9,6.5,104,-221)
  edge(181.5,83,-236.7,7.5,81,-225)
  edge(181.5,56,-239.5,8.5,55,-228)
  edge(181.5,32,-241,9,32,-229)
  edge(181.5,31,-240,9,31,-228)
  return {rows,bevel,sill,turn,crest,slots}
}

// Use the same stations on either side of the vents so the painted strips
// between them share positions and normals with the rolling surface.
const breaks = [-181.5,-171,-129,-81,-39,39,81,129,171,181.5]
const stations = breaks.slice(1).flatMap((b,i) => {
  const a = breaks[i], n = Math.ceil((b-a)/10)
  return samples(n,t => (a+t*(b-a))/181.5).slice(0,n)
})
stations.push(1)

// The lip runs nearly parallel to the straight black bezel. Carry that
// same shallow crown across the soffit and over the rolled nose, fading
// it out at the rear vents. Keep the shoulders tangent to the top.
function crown([x,y,z],rise=.5) {
  return stations.map(u => [u*x,y+rise*(1-u*u),z])
}

function closeSide(shell, paint, edge, rear, walls) {
  // Split at the diagonal, preserving the long, straight change in draft.
  const front = 3
  const upper = edge.slice(front,rear+1)
  const lower = [...edge.slice(0,front+1),...edge.slice(rear)]
  for (const loop of [upper,lower]) {
    // Level the 1:4 deck in the triangulation plane and use integer
    // micrometres. Roundoff along its straight edge otherwise produces
    // sliver triangles with unstable normals. Keep the 3D vertices intact.
    const outline = loop.map(([,y,z]) =>
      new THREE.Vector2(Math.round(z*1000),Math.round((y+z/4)*1000)))
    const faces = THREE.ShapeUtils.triangulateShape(outline,[]).flat()
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position',new THREE.Float32BufferAttribute(loop.flat(),3))
    geo.setIndex(loop[0][0] > 0 ? faces.reverse() : faces)
    geo.computeVertexNormals()
    walls.add(mesh(shell,geo,paint))
  }
}

export function addCase(root) {
  // Keep assembly in millimetres until the lid fasteners have been seated.
  const shell = new THREE.Group()
  shell.name = 'Enamel casting'
  // The light reaches the matte enamel over the aluminium casting.
  const paint = material(0xe3e0d4,.74)
  paint.name = 'Painted cast aluminium'
  paint.normalMap = grainNormal(256,.052)
  const {rows,bevel,sill,turn,crest,slots} = castProfile()
  const span = row => across(row[0])
  loft(shell,paint,rows.slice(0,bevel+2).map(span))
  const right = rows.slice(bevel+1,sill+1).map(row => row[0])
  const seat = [...right.map(mirror).reverse(),...right]
  // Drop the front return along the normal of the 1:4 keyboard deck.
  // A vertical return folds back across the lip in the open rear view.
  const returns = [[0,0],[.36,.12],[.6,.46],[.6,3.2]].map(([inset,depth]) =>
    seat.map(([x,y,z]) => {
      const u = Math.min(1,(Math.abs(x)-175.5)/7.25)
      const v = Math.max(0,(z-203.3)/7.03)
      return [x-Math.sign(x)*u*inset,y-depth+v*inset/4,z-v*(inset+depth/4)]
    }))
  loft(shell,paint,returns)
  const shade = material(0x282722,.78)
  // The inside of the recess follows the rake of the CRT. Its lower
  // edge turns forward to clear the card noses as the lid swings up.
  // Above the start of the brow, taper the inner rise by 10% to keep
  // the arched soffit about 1.5 mm inside the sloping roof.
  const back = y => 29 - .32*(y-150)
  const aperture = rows.slice(sill,crest+1).map(([p]) => {
    const [x,y,z] = p
    const h = y-4 + Math.max(0,127-y)/4 - Math.max(0,y-187)/10
    return [[x,h,back(h)],p]
  })
  // Carry the inner walls down to the bed at the two ends of the recess.
  aperture.unshift([[182.75,106.8,back(106.8)],[182.75,106.8,85]])
  loft(shell,shade,[across(aperture[0][1]),span(aperture[0])])
  loft(shell,shade,aperture.at(-1).map(p => crown(p)))
  // Close the back of the opening all the way up to the arched soffit.
  const wall = aperture.map(([p],i) => i === aperture.length-1 ? crown(p) : crown(p,0))
  loft(shell,material(0x090909,.95),wall).name = 'CRT recess back'
  const lip = rows[crest]
  loft(shell,paint,[crown(lip[0]),crown(lip[1])])
  const slope = rows.slice(crest+2,slots+1).map(([p]) =>
    crown(p,.5*THREE.MathUtils.smoothstep(p[2],-210,39)))
  loft(shell,paint,[...lip.slice(1).map(p => crown(p)),...slope])
  loft(shell,paint,rows.slice(slots+2).map(([p]) => crown(p,0)))
  addFlange(shell,paint,rows[0],rows.at(-1))
  const walls = new Set()
  for (const side of [1,-1]) {
    const reflect = row => side === 1 ? row : row.map(mirror)
    const cheek = rows.map(reflect)
    // Keep the flat lip distinct from the part rolling onto the roof.
    const leading = cheek.slice(0,crest+1)
    loft(shell,paint,leading.map(row => row.slice(0,2)),side < 0)
    loft(shell,paint,leading.map(row => row.slice(1)),side < 0)
    loft(shell,paint,cheek.slice(crest+1),side < 0)
    loft(shell,shade,aperture.map(reflect),side < 0)
    const sideRows = [...cheek.slice(0,turn),...cheek.slice(crest+1)]
    const rear = sideRows.indexOf(cheek[slots+2])
    closeSide(shell,paint,sideRows.map(row => row.at(-1)),rear,walls)
  }
  addExhaust(shell,paint,rows.slice(slots,slots+3))
  blendPatches(shell,paint,walls)
  enamel(shell,paint)
  // The casting and dark CRT baffle are visible from inside when raised.
  for (const part of shell.children) part.material.side = THREE.DoubleSide
  addFasteners(shell)
  root.add(shell)
}

// The slots follow the rolled rear edge. Give each cut a short return
// into the casting so its walls are visible from oblique angles.
function addExhaust(shell,paint,bend) {
  for (let j = 1; j < breaks.length; j++) {
    const a = breaks[j-1], b = breaks[j]
    const surface = bend.map(([[,y,z]]) => [[a,y,z],[b,y,z]])
    if (j%2) {
      loft(shell,paint,surface.map(([[,y,z]]) =>
        samples(Math.ceil((b-a)/10),t => [a+t*(b-a),y,z])))
      continue
    }
    const [top,mid,bottom] = surface
    const rim = [top[0],top[1],mid[1],bottom[1],bottom[0],mid[0],top[0]]
    const inside = rim.map(([x,y,z]) => [x,y-4.5,z+3])
    loft(shell,paint,[rim,inside])
  }
}

// The roof, brow and shoulders are swept along different axes. Blend
// normals only at matching seams, retaining the sharp diagonal on each side.
function blendPatches(shell,paint,walls) {
  const seams = new Map()
  for (const part of shell.children) {
    if (part.material !== paint) continue
    const wall = walls.has(part)
    const {position,normal} = part.geometry.attributes
    for (let i = 0; i < position.count; i++) {
      const key = new THREE.Vector3().fromBufferAttribute(position,i).toArray()
        .map(v => Math.round(v*1000)).join(',')
      if (!seams.has(key)) seams.set(key,[])
      seams.get(key).push({normal,i,wall,dir:new THREE.Vector3().fromBufferAttribute(normal,i)})
    }
  }
  for (const seam of seams.values()) {
    if (seam.length === 1) continue
    for (const {normal,i,dir,wall} of seam) {
      if (wall) continue
      // The shoulder ends tangent to the wall. Use that plane's normal
      // at the join without smoothing across the diagonal crease.
      const sum = new THREE.Vector3()
      let tangent
      for (const v of seam) {
        const dot = dir.dot(v.dir)
        if (dot <= .86) continue
        if (!v.wall) sum.add(v.dir)
        else if (!tangent || dot > dir.dot(tangent)) tangent = v.dir
      }
      const n = tangent ?? sum.normalize()
      normal.setXYZ(i,n.x,n.y,n.z)
    }
  }
}

// Fine stipple, projected in casting coordinates to keep a consistent scale.
function enamel(shell,paint) {
  const grain = texture(256,256,ctx => {
    const noise = ctx.createImageData(256,256)
    let seed = 9100
    for (let i = 0; i < noise.data.length; i += 4) {
      seed = Math.imul(seed,1664525)+1013904223 | 0
      noise.data.fill(250+(seed>>29),i,i+3)
      noise.data[i+3] = 255
    }
    ctx.putImageData(noise,0,0)
  })
  grain.wrapS = grain.wrapT = THREE.RepeatWrapping
  paint.map = grain
  shell.traverse(part => {
    if (part.material !== paint) return
    const geometry = part.geometry, p = geometry.attributes.position
    const uv = []
    for (let i = 0; i < p.count; i++) {
      uv.push((p.getX(i)+p.getZ(i)*.67)/72,(p.getY(i)-p.getZ(i)*.72)/72)
    }
    geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
    geometry.computeTangents()
  })
}

function addFasteners(shell) {
  const brass = material(0xb8a17b,.35,.65)
  const inset = material(0x302d26)
  shell.updateMatrixWorld()
  for (const side of [-1,1]) {
    const ray = new THREE.Raycaster(new THREE.Vector3(side*167,240,-132),new THREE.Vector3(0,-1,0))
    const hit = ray.intersectObject(shell)[0]
    const screw = group(shell,'Captive fastener')
    screw.position.copy(hit.point)
    screw.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),hit.normal)
    cylinder(screw,inset,4.6,.6,0,0,0)
    cylinder(screw,brass,4.15,1.45,0,.65,0)
    box(screw,inset,7.7,.12,.8,0,1.38,0).rotation.y = side*.55
  }
}

// Fold the bottom edge of the casting inward, leaving the full chassis
// opening clear. A solid floor here would mask the interior as the lid lifts.
function addFlange(shell,paint,front,back) {
  const edge = [
    ...front, ...back.slice().reverse(), ...back.map(mirror),
    ...front.map(mirror).reverse(), front[0]
  ]
  const rings = [[1,31],[.986,31],[.986,32.7],[.999,32.7]].map(([scale,y]) =>
    edge.map(([x,,z]) => [scale*x,y,scale*z]))
  loft(shell,paint,rings,true)
}
