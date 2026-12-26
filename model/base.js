import * as THREE from 'three'
import { box, cylinder, group, loft, material, mesh, plate, texture } from './parts.js'

// HP service manual 09100-90034, figs. 29–30. Dimensions in mm.
export function addBase(root) {
  const base = group(root, 'Lower casting')
  const paint = material(0x635e50, .73)
  const rubber = material(0x272625, .86)
  const steel = material(0xb6b3ac, .32, .64)
  const black = material(0x141414, .74)

  // Hollow die casting. Roll the lower edge into the floor and leave
  // the rim open right up to the keyboard. The ROM assembly sits in
  // this well below the case seam (service manual figs. 5 and 30).
  const ring = (x,y,back,front,r) => {
    const row = []
    for (let corner=0;corner<4;corner++) {
      for (let i=0;i<=8;i++) {
        const a = (corner+i/8)*Math.PI/2
        const cx = (corner===0 || corner===3) ? x-r : r-x
        const cz = corner<2 ? front-r : back+r
        row.push([cx+r*Math.cos(a),y,cz+r*Math.sin(a)])
      }
    }
    return [...row,row[0]]
  }
  const bottom = ring(186,3,-229,220,5)
  const floor = ring(187,5.8,-229,220,5)
  loft(base,paint,[
    bottom, ring(188.8,3.6,-231.8,222.8,6), ring(190,5,-233,224,7),
    ring(196.8,27,-236.5,235.8,9), ring(197,28.6,-236.5,236.5,9),
    ring(196.6,29,-236,236,9), ring(192,29,-231,232,6),
    ring(191.5,28.6,-230.5,231.5,6), ring(188,7,-230,221,5), floor
  ],true)
  for (const rim of [bottom,floor]) {
    const cap = new THREE.ShapeGeometry(new THREE.Shape(rim.slice(0,-1)
      .map(([x,,z])=>new THREE.Vector2(x,rim===floor ? -z : z))),1)
    mesh(base,cap,paint,0,rim[0][1],0).rotation.x = rim===floor ? -Math.PI/2 : Math.PI/2
  }
  plate(base,rubber,395,473,2.5,9,0,30.1,0,.4,
    [[0,0,380,458,6]]).rotation.x = -Math.PI/2
  const drawer = group(base, 'Reference card tray', 0, 16, 231.5)
  drawer.rotation.x = Math.atan(11.9 / 27)
  box(drawer, rubber, 237, 24, 2, 0, 0, 0, 1)
  box(drawer, paint, 234, 14, 3, 0, -4, 1, 1.2)
  box(drawer, paint, 234, 3, 5, 0, 2, 3, 1)

  // The underside is a continuous casting supported by four rubber pads.
  for (const side of [-1,1]) {
    for (const z of [-205,188]) {
      cylinder(base, rubber, 11, 3.5, side * 158, 1.75, z)
    }
  }
  addRearPanel(base, steel, black, rubber)
}

function addRearPanel(base, steel, black, rubber) {
  // Local +Z points out of the rear. The three openings pass through the
  // aluminium plate, allowing the mains pins to be seen at oblique angles.
  const rear = group(base, 'Rear panel', 0, 0, -241.5)
  rear.rotation.y = Math.PI
  box(rear, black, 258, 29, 16, 0, 22, -8, 1.5)
  plate(rear, steel, 256, 24, 3.2, 1, 0, 20, 1.6, .25, [
    [-45, 3, 108, 16, .7], [45, 3, 12, 8, 3.9], [78, 3, 31, 14, 6.9],
  ])
  box(rear, rubber, 105, 14, 2, -45, 23, 1, .8)
  box(rear, black, 90, 3, .4, -45, 23, 2.1, .15)
  const brass = material(0xc6a668, .3, .77)
  for (const x of [71, 78, 85]) {
    cylinder(rear, brass, 1.1, 2.7, x, x === 78 ? 22 : 24, 1.35).rotation.x = Math.PI / 2
  }
  box(rear, rubber, 255, 7, .5, 0, 11.5, 3.4, .18)
  const decal = material(0xffffff)
  decal.map = texture(2040, 56, nameplate)
  mesh(rear, new THREE.PlaneGeometry(255, 7), decal, 0, 11.5, 3.72)

  const hinge = group(rear, 'Piano hinge', 0, 34, 1.55)
  cylinder(hinge, rubber, 1.7, 254, 0, 0, 0).rotation.z = Math.PI / 2
  for (let i = -9; i <= 9; i++) {
    cylinder(hinge, steel, 2.25, 13.1, i * 13.4, 0, 0, 16).rotation.z = Math.PI / 2
  }
}

function nameplate(ctx, width, height) {
  ctx.fillStyle = '#262523'
  ctx.fillRect(0, 0, width, height)
  ctx.translate(width / 2, height / 2)
  ctx.scale(8, 8)
  ctx.fillStyle = '#eee9d7'
  ctx.font = 'bold 2.4px sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  for (const x of [-85, -10, 10, 34, 56]) ctx.fillRect(x, -3.5, .4, 7)
  for (const [x, w, text] of [
    [-106, 38, '9100B CALCULATOR\nHEWLETT-PACKARD'], [-47, 69, 'MADE IN U.S.A.'],
    [0, 15, '70\nWATTS'], [22, 18, '115/230\nVOLTS'], [45, 15, '50/60\nHERTZ'],
    [91, 48, 'SERIAL NUMBER'],
  ]) {
    const lines = text.split('\n')
    lines.forEach((line, i) => ctx.fillText(line, x, 3 * i - 1.5 * (lines.length - 1), w))
  }
}
