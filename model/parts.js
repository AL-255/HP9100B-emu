// Model coordinates are millimetres. Y is up, Z points towards the operator.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

export function group(parent, name, x = 0, y = 0, z = 0) {
  const part = new THREE.Group()
  part.name = name
  part.position.set(x, y, z)
  parent.add(part)
  return part
}

export function material(color, roughness = .55, metalness = 0) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness })
}

export function mesh(parent, geometry, mat, x = 0, y = 0, z = 0) {
  const part = new THREE.Mesh(geometry, mat)
  part.position.set(x, y, z)
  part.castShadow = part.receiveShadow = true
  parent.add(part)
  return part
}

export function box(parent, mat, w, h, d, x, y, z, radius = 0) {
  const shape = radius ? new RoundedBoxGeometry(w, h, d, 2, radius)
                       : new THREE.BoxGeometry(w, h, d)
  return mesh(parent, shape, mat, x, y, z)
}

export function cylinder(parent, mat, radius, height, x, y, z, segments = 32) {
  return mesh(parent, new THREE.CylinderGeometry(radius, radius, height, segments), mat, x, y, z)
}

export function texture(width, height, draw) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  draw(canvas.getContext('2d'), width, height)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  return map
}

// Bake the fine stipple of the paint into a normal map so the viewer
// and glTF get the same surface relief without displacing vertices.
export function grainNormal(size,strength) {
  const normal = texture(size,size,ctx => {
    const h = new Float32Array(size*size)
    let seed = 9100
    for (let i = 0; i < h.length; i++) {
      seed = Math.imul(seed,1664525)+1013904223 | 0
      h[i] = seed/2147483648
    }
    const at = (x,y) => h[((y+size)%size)*size+(x+size)%size]
    const pixels = ctx.createImageData(size,size)
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const dx = strength*(at(x-1,y)-at(x+1,y))
      const dy = strength*(at(x,y+1)-at(x,y-1))
      const s = 127/Math.hypot(dx,dy,1)
      const offset = (y*size+x)*4
      pixels.data[offset] = 127.5+s*dx
      pixels.data[offset+1] = 127.5+s*dy
      pixels.data[offset+2] = 127.5+s
      pixels.data[offset+3] = 255
    }
    ctx.putImageData(pixels,0,0)
  })
  normal.colorSpace = THREE.NoColorSpace
  normal.wrapS = normal.wrapT = THREE.RepeatWrapping
  return normal
}

// Screen-printed, facing +Z in local space.
export function label(parent, text, w, h, x, y, z, color, options = {}) {
  const map = texture(Math.ceil(80*w/h), 80, (ctx, width) => {
    ctx.font = options.font || 'bold 58px sans-serif'
    ctx.fillStyle = color
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(text, width/2, 42, width-2)
  })
  const mat = new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false })
  const part = mesh(parent, new THREE.PlaneGeometry(w, h), mat, x, y, z)
  part.castShadow = false
  return part
}

// Rounded rectangle with a small corner radius even on thin plates.
export function plate(parent, mat, w, h, d, radius, x, y, z, bevel = .25, cutouts = []) {
  function outline(path, cx, cy, w, h, r) {
    const a = cx-w/2, b = cx+w/2, c = cy-h/2, e = cy+h/2
    path.moveTo(a+r, c)
    path.lineTo(b-r, c)
    path.quadraticCurveTo(b, c, b, c+r)
    path.lineTo(b, e-r)
    path.quadraticCurveTo(b, e, b-r, e)
    path.lineTo(a+r, e)
    path.quadraticCurveTo(a, e, a, e-r)
    path.lineTo(a, c+r)
    path.quadraticCurveTo(a, c, a+r, c)
    return path
  }
  const shape = outline(new THREE.Shape(), 0, 0, w-2*bevel, h-2*bevel, radius-bevel)
  for (const [cx,cy,cw,ch,r] of cutouts) {
    shape.holes.push(outline(new THREE.Path(), cx, cy, cw+2*bevel, ch+2*bevel, r+bevel))
  }
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: d-2*bevel, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 5
  })
  geometry.translate(0, 0, -d/2+bevel)
  return mesh(parent, geometry, mat, x, y, z)
}

// Project a finish across the plate in millimetres. Bake the soft shadows at
// the perimeter and the edges of the cutouts, including for offline viewers.
export function finish(part, w, h, holes = []) {
  const {position,uv} = part.geometry.attributes
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i,.5+position.getX(i)/w,.5+position.getY(i)/h)
  }
  part.material.map = texture(w*4,h*4,(ctx,width,height) => {
    const gradient = ctx.createLinearGradient(0,0,0,height)
    gradient.addColorStop(0,'#525252')
    gradient.addColorStop(.22,'#eee')
    gradient.addColorStop(.85,'#fff')
    gradient.addColorStop(1,'#999')
    ctx.fillStyle = gradient
    ctx.fillRect(0,0,width,height)
    ctx.shadowColor = '#000e'
    ctx.shadowBlur = 24
    ctx.fillStyle = '#282828'
    for (const [x,y,a,b,r] of holes) {
      ctx.beginPath()
      ctx.roundRect(width/2+4*x-2*a,height/2-4*y-2*b,a*4,b*4,r*4)
      ctx.fill()
    }
    // The outer rim blocks light from the sides of the recess as well.
    const rim = ctx.createLinearGradient(0,0,width,0)
    const edge = 32/width
    rim.addColorStop(0,'#0007')
    rim.addColorStop(edge,'#0000')
    rim.addColorStop(1-edge,'#0000')
    rim.addColorStop(1,'#0007')
    ctx.shadowColor = 'transparent'
    ctx.fillStyle = rim
    ctx.fillRect(0,0,width,height)
    const grain = ctx.getImageData(0,0,width,height)
    const pixels = grain.data
    let seed = 1024
    for (let i = 0; i < pixels.length; i += 4) {
      seed = Math.imul(seed,1664525)+1013904223 | 0
      pixels[i] = pixels[i+1] = pixels[i+2] = pixels[i]+(seed>>27)
    }
    ctx.putImageData(grain,0,0)
  })
  // The finish is grayscale. Its red channel also attenuates ambient
  // reflections around each cutout without a second texture or render pass.
  part.material.aoMap = part.material.map
  part.material.aoMapIntensity = .85
}

// Join equally sampled section curves. Keep vertices shared across the sweep
// for smooth normals, and start a new strip at a sharp fold.
export function loft(parent, mat, rows, reverse = false) {
  const n = rows[0].length, indices = []
  for (let i = 1; i < rows.length; i++) {
    for (let j = 1; j < n; j++) {
      const k = i*n + j
      indices.push(k-n-1,k-n,k, k-n-1,k,k-1)
    }
  }
  const shape = new THREE.BufferGeometry()
  shape.setAttribute('position',new THREE.Float32BufferAttribute(rows.flat(2),3))
  shape.setIndex(reverse ? indices.reverse() : indices)
  shape.computeVertexNormals()
  return mesh(parent,shape,mat)
}
