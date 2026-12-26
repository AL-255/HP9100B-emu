import * as THREE from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'

const V = THREE.Vector3, M = THREE.Matrix4, Q = THREE.Quaternion
const ease = THREE.MathUtils.smootherstep

// Record the fitted board and the direction the populated face points
// when the cover is up. Only transforms are cached, never copies of meshes.
export function measureBoard(part) {
  const box = new THREE.Box3().setFromObject(part,true)
  const center = box.getCenter(new V())
  const {face,expandY=1,expandZ=1} = part.userData.card
  const direction = new V(face.endsWith('Y') ? 0 : .16,.2,.18)
  direction[face[1].toLowerCase()] = face[0] === '+' ? 1 : -1
  const rotation = new Q().setFromRotationMatrix(new M().lookAt(direction,new V(),part.up))
  box.translate(center.clone().negate())
  const extension = new V(1,expandY,expandZ)
  box.min.multiply(extension)
  box.max.multiply(extension)
  box.applyMatrix4(new M().makeRotationFromQuaternion(rotation.clone().invert()))
  const size = box.getSize(new V())
  const lift = new V(0,.153,0)
  return {part,center,rotation,size,lift,extension}
}

function layer(part,enabled) {
  part.traverse(o => enabled ? o.layers.enable(2) : o.layers.disable(2))
}

// Render the actual boards to a small atlas once, on first inspection.
// The gallery keeps only the resulting thumbnail pixels.
export function thumbnails(renderer,scene,boards,tiles) {
  const w = 152, h = 84, cols = 5, rows = Math.ceil(boards.length/cols)
  const atlas = new THREE.WebGLRenderTarget(cols*w,rows*h,{colorSpace:THREE.SRGBColorSpace})
  const cam = new THREE.OrthographicCamera()
  cam.layers.set(2)
  atlas.scissorTest = true
  for (const [i,{part,center,rotation,size,extension}] of boards.entries()) {
    const x = i%cols*w, y = Math.floor(i/cols)*h
    atlas.viewport.set(x,y,w,h)
    atlas.scissor.copy(atlas.viewport)
    renderer.setRenderTarget(atlas)
    const s = Math.max(size.x/w,size.y/h)*.55
    Object.assign(cam,{left:-w*s,right:w*s,top:h*s,bottom:-h*s,near:.01,far:2})
    cam.updateProjectionMatrix()
    cam.quaternion.copy(rotation)
    cam.position.set(0,0,1).applyQuaternion(rotation).add(center)
    const stretch = new M().makeTranslation(...center.toArray()).scale(extension)
    stretch.multiply(new M().makeTranslation(-center.x,-center.y,-center.z))
    transformPart(part,stretch)
    renderer.render(scene,cam)
    restore({part})
  }
  const pixels = new Uint8Array(atlas.width*atlas.height*4)
  renderer.readRenderTargetPixels(atlas,0,0,atlas.width,atlas.height,pixels)
  renderer.setRenderTarget(null)
  atlas.dispose()
  tiles.forEach((tile,i) => {
    const canvas = tile.querySelector('canvas')
    canvas.width = w
    canvas.height = h
    const image = new ImageData(new Uint8ClampedArray(pixels.buffer),cols*w,rows*h)
    canvas.getContext('2d').putImageData(image,-i%cols*w,-Math.floor(i/cols)*h)
  })
}

// A temporary local transform during rendering keeps the rest pose intact
// for exports, rapid reversals and disposal. The first movement follows the
// card guides. Only after clearing the guides does the board turn to face us.
function place(board,from,to,t,slide) {
  const {part,center,rotation,lift,size} = board
  const u = ease(t,.31,1)
  const pos = center.clone().addScaledVector(lift,ease(t,0,.48)).lerp(from.target,u)
  const rot = from.orientation.clone().multiply(rotation.clone().invert())
  const span = Math.max(size.x/from.aspect,size.y/to.height)
  const scale = from.span/(1.09*span+size.z*.26)
  if (slide) {
    pos.addScaledVector(new V(1,0,0).applyQuaternion(from.orientation),slide*from.span*from.aspect*1.1)
    const up = new V(0,1,0).applyQuaternion(from.orientation)
    rot.premultiply(new Q().setFromAxisAngle(up,-.32*slide))
  }
  const dimensions = new V(1,1,1).lerp(board.extension,u)
  dimensions.multiplyScalar(THREE.MathUtils.lerp(1,scale,u))
  const transform = new M().compose(pos,new Q().slerp(rot,u),dimensions)
  transform.multiply(new M().makeTranslation(-center.x,-center.y,-center.z))
  transformPart(part,transform)
  // While it is pulled out, the scaled card can extend past the
  // machine's bounding sphere. Allow for the whole card during turns.
  return {pos,radius:size.length()*.5*THREE.MathUtils.lerp(1,scale,u)}
}

function transformPart(part,transform) {
  const parent = part.parent.matrixWorld
  transform.premultiply(parent.clone().invert()).multiply(parent)
  part.matrixAutoUpdate = false
  part.matrix.premultiply(transform)
  part.matrixWorldNeedsUpdate = true
  layer(part,true)
}

function restore({part}) {
  layer(part,false)
  part.matrixAutoUpdate = true
  part.updateMatrix()
  part.updateMatrixWorld(true)
}

export function galleryStage(scene,camera,orbit) {
  // Fade the chassis to the page background using the framebuffer alpha.
  const wash = new FullScreenQuad(new THREE.MeshBasicMaterial({
    transparent:true, depthWrite:false,depthTest:false,blending:THREE.CustomBlending,
    blendSrc:THREE.ZeroFactor,blendDst:THREE.OneMinusSrcAlphaFactor
  }))
  const minimum = orbit.minDistance
  const start = {
    target:orbit.target.clone(), orientation:camera.quaternion.clone(),
    span:camera.position.distanceTo(orbit.target)*2*Math.tan(camera.fov*Math.PI/360),
    position:camera.position.clone(), aspect:camera.aspect, near:camera.near
  }
  orbit.minDistance = .08
  // The main key light is above the chassis. Give the solder face its
  // own soft fill when the user turns a card over in the inspector.
  const reverseLight = new THREE.DirectionalLight(0xfff6e9,1.11)
  reverseLight.position.set(-.36,-.41,-1)
  reverseLight.layers.set(2)
  const lights = scene.children.filter(o => o.isLight)
  scene.add(reverseLight)
  lights.forEach(light => light.layers.enable(2))
  let previous
  function resetOrbit(t) {
    orbit.target.lerpVectors(previous.target,start.target,t)
    camera.position.lerpVectors(previous.position,start.position,t)
    camera.quaternion.slerpQuaternions(previous.orientation,start.orientation,t)
  }
  return {
    remember() {
      previous = {target:orbit.target.clone(),position:camera.position.clone(),orientation:camera.quaternion.clone()}
    },
    draw(renderer,board,layout,t,outgoing,slide,direction,reset) {
      start.aspect = camera.aspect
      if (reset !== undefined) {
        resetOrbit(reset)
        camera.near = Math.min(camera.near,start.near)
      }
      const fade = ease(t,.3,.85)
      camera.setViewOffset(innerWidth,innerHeight,0,layout.shift*fade,innerWidth,innerHeight)
      if (fade > 0 && fade < 1) {
        board.part.visible = false
        renderer.render(scene,camera)
        board.part.visible = true
        renderer.autoClear = false
        wash.material.opacity = fade
        wash.render(renderer)
        renderer.clearDepth()
      }
      const forward = camera.getWorldDirection(new V())
      const clearance = ({pos,radius}) => pos.sub(camera.position).dot(forward)-radius
      let depth = clearance(place(board,start,layout,t,outgoing ? direction*(1-slide) : 0))
      if (outgoing) depth = Math.min(depth,clearance(place(outgoing,start,layout,1,-direction*slide)))
      camera.near = THREE.MathUtils.clamp(depth*.25,.015,fade ? .4 : camera.near)
      camera.updateProjectionMatrix()
      camera.layers.set(fade > 0 ? 2 : 0)
      renderer.render(scene,camera)
      camera.layers.set(0)
      renderer.autoClear = true
      restore(board)
      if (outgoing) restore(outgoing)
    },
    dispose() {
      scene.remove(reverseLight)
      lights.forEach(light => light.layers.disable(2))
      camera.near = start.near
      camera.clearViewOffset()
      camera.position.copy(start.position)
      camera.quaternion.copy(start.orientation)
      orbit.target.copy(start.target)
      orbit.minDistance = minimum
      orbit.enabled = true
      orbit.update()
      wash.material.dispose()
      wash.dispose()
    }
  }
}
