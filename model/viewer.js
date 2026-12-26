import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { HP9100B } from './machine.js'
import { keyShape } from './keyboard.js'
import { texture } from './parts.js'

const canvas = document.querySelector('#machine')
const context = canvas.getContext('webgl2', {alpha:true, antialias:false})
if (!context) {
  document.body.textContent = 'This model requires WebGL 2. Enable hardware acceleration or use a WebGL 2 browser.'
  throw new Error('WebGL 2 unavailable')
}
const renderer = new THREE.WebGLRenderer({canvas, context, alpha:true, antialias:false})
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFShadowMap
const scene = new THREE.Scene()
export const camera = new THREE.PerspectiveCamera(27, 1, .015, 10)
const orbit = new OrbitControls(camera,canvas)
orbit.minDistance = .32
orbit.maxDistance = 5
orbit.zoomToCursor = true

const pmrem = new THREE.PMREMGenerator(renderer)
const room = new RoomEnvironment(renderer)
scene.environment = pmrem.fromScene(room,.032).texture
scene.environmentIntensity = .27
room.dispose()
pmrem.dispose()
const key = new THREE.DirectionalLight(0xfff9ee,1.55)
key.position.set(-.45,.94,.55)
key.castShadow = true
key.shadow.mapSize.set(2048,2048)
Object.assign(key.shadow.camera,{left:-.49,right:.49,top:.73,bottom:-.36,near:.32,far:2})
key.shadow.camera.updateProjectionMatrix()
key.shadow.radius = 3
key.shadow.bias = -.00008
key.shadow.normalBias = .00035
const rim = new THREE.DirectionalLight(0xe1f0ff,.65)
rim.position.set(.8,.5,-.75)
// Light the space sheltered by the display hood when the machine is open.
const fill = new THREE.DirectionalLight(0xf8fcff,0)
fill.position.set(.74,-.14,1)
scene.add(key,rim,fill,new THREE.HemisphereLight(0xfffefd,0xd6d1ca,.43))

const shadow = texture(1024,1024, ctx => {
  ctx.fillStyle = '#23201c'
  for (const [radius,alpha,x,y] of [[65,.27,24,-25],[20,.42,6,-4],[6,.3,0,0]]) {
    ctx.filter = 'blur('+radius+'px)'
    ctx.globalAlpha = alpha
    ctx.beginPath()
    ctx.roundRect(248+x,198+y,528,628,23)
    ctx.fill()
  }
})
const floor = new THREE.Mesh(new THREE.PlaneGeometry(.76,.76),
  new THREE.MeshBasicMaterial({map:shadow,transparent:true,depthWrite:false}))
floor.rotation.x = -Math.PI/2
scene.add(floor)

export const model = new HP9100B(prepareInterior)
scene.add(model)
if (!document.querySelector('#registers')) model.setDisplay('6.666666666 -01','1.732050807  00','3.141592653  00')

// A fixed 15 mm near plane wastes most of a 24-bit depth buffer when
// the machine is several metres away. Keep it for close inspection and
// move it forward as the camera backs away from the whole assembly.
const forward = new THREE.Vector3()
function fitDepth() {
  const depth = -camera.getWorldDirection(forward).dot(camera.position)
  // The open cover and the floor shadow fit inside this 0.7 m radius.
  const near = THREE.MathUtils.clamp((depth-.7)*.25,.015,.4)
  if (camera.near !== near) {
    camera.near = near
    camera.updateProjectionMatrix()
  }
}

const nextFrame = () => new Promise(requestAnimationFrame)

// Shader compilation alone does not upload textures, vertex buffers or
// shadow maps. Submit a closed-lid frame and wait for its WebGL 2 fence
// without blocking input on a synchronous readback.
async function waitForGPU() {
  const sync = context.fenceSync(context.SYNC_GPU_COMMANDS_COMPLETE,0)
  if (!sync) throw new Error('Unable to prepare the model')
  context.flush()
  try {
    for (;;) {
      await nextFrame()
      const state = context.clientWaitSync(sync,0,0)
      if (state === context.WAIT_FAILED) throw new Error('WebGL upload failed')
      if (state !== context.TIMEOUT_EXPIRED) return
    }
  } finally {
    context.deleteSync(sync)
  }
}

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
const caps = [...model.controls.values()].filter(({part}) => part.parent.name === 'Keyboard' && part.userData.kind === 'button')
const detailedKey = caps[0].part.geometry
const movingKey = keyShape(true)
let stillRatio = 1
let preparing = false

// The full assembly has millions of triangles in windings, solder joints
// and leads. Render the smaller components only after the camera settles.
// Changes last for one draw so picking and GLB export always see the model.
function renderScene(moving, interior = model.interior) {
  fitDepth()
  const ratio = moving ? Math.min(stillRatio,interior.motionRatio) : stillRatio
  if (renderer.getPixelRatio() !== ratio) renderer.setPixelRatio(ratio)
  if (!moving) return renderer.render(scene,camera)
  try {
    for (const part of interior.details) part.visible = false
    for (const {part} of caps) part.geometry = movingKey
    renderer.shadowMap.enabled = false
    renderer.render(scene,camera)
  } finally {
    renderer.shadowMap.enabled = true
    for (const {part} of caps) part.geometry = detailedKey
    for (const part of interior.details) part.visible = true
  }
}

async function prepareInterior(interior) {
  preparing = true
  try {
    // The user may have zoomed in on a key. Prepare every new mesh even
    // if it lies outside the current camera frustum.
    const culled = []
    const ranges = new Map()
    interior.details = []
    for (const root of [interior.base,interior.upper]) root.traverse(part => {
      if (!part.isMesh || !part.visible) return
      if (part.frustumCulled) culled.push(part)
      const shape = part.geometry
      ranges.set(shape,shape.drawRange.count)
      if (!shape.boundingSphere) shape.computeBoundingSphere()
      if (shape.boundingSphere.radius < 5) interior.details.push(part)
    })
    await renderer.compileAsync(scene,camera)
    // The driver uploads the complete attribute arrays even for a single
    // triangle. Avoid rasterizing millions of hidden faces during warm-up.
    for (const shape of ranges.keys()) shape.drawRange.count = 3
    for (const part of culled) part.frustumCulled = false
    try {
      renderScene(false)
    } finally {
      for (const [shape,count] of ranges) shape.drawRange.count = count
      for (const part of culled) part.frustumCulled = true
    }
    await waitForGPU()
    interior.motionRatio = 1
    if (!reducedMotion.matches) {
      // Warm the moving shader variants while the hinge is still closed.
      const start = performance.now()
      renderScene(true,interior)
      await waitForGPU()
      if (performance.now()-start > 80) interior.motionRatio = .65
    }
  } finally {
    preparing = false
    last = 0
  }
}

// Only render on camera changes, input, mechanical travel or CRT decay.
let pending = false, last = 0
function invalidate() {
  if (pending) return
  // Count real time between animation frames, excluding time spent idle.
  if (!last) last = performance.now()
  pending = true
  requestAnimationFrame(now => {
    if (preparing) {
      pending = false
      last = 0
      return
    }
    const elapsed = last ? Math.max(0, (now-last)/1000) : 0
    const progress = model.lidProgress
    // A stalled frame should not skip the entire mechanical motion.
    const traveling = progress !== Number(model.lidOpen)
    const more = model.update(traveling ? Math.min(elapsed,1/20) : elapsed)
    if (model.lidProgress !== progress && view) frameView(view)
    const opening = THREE.MathUtils.smoothstep(model.lidProgress,0,1)
    key.position.z = .55+.47*opening
    fill.intensity = .47*opening
    scene.environmentIntensity = .27+.105*opening
    // frameView also emits an orbit change. Coalesce it with this draw.
    pending = false
    last = more ? now : 0
    if (more) invalidate()
    renderScene(model.lidProgress !== Number(model.lidOpen))
  })
}
orbit.addEventListener('change',invalidate)
for (const type of ['press','release','change','display']) model.addEventListener(type,invalidate)

// A preset fits both landscape and portrait screens.
const views = {
  overview: [-.64,.37,.062,.052,.721,.438],
  keyboard: [0,.72,.104,.136,.46,.287],
  rear: [Math.PI,.27,.085,-.07,.59,.43]
}
const openViews = {
  overview: [-.43,.37,.207,-.069,.71,.794],
  inside: [-.29,.48,.163,-.145,.55,.448],
  keyboard: [0,.99,.09,.127,.46,.285],
  rear: [Math.PI,.24,.235,-.08,.68,.768]
}
const lidButton = document.querySelector('#lid')
lidButton.onclick = async () => {
  lidButton.disabled = true
  try {
    if (!model.lidOpen && !model.interior) {
      lidButton.setAttribute('aria-busy','true')
      lidButton.querySelector('span').textContent = 'Loading…'
      document.querySelector('#save').disabled = true
      // Paint the loading state even if the module is already cached.
      await nextFrame()
      await nextFrame()
    }
    await model.setLidOpen(!model.lidOpen)
  } catch (error) {
    console.error(error)
    lidButton.querySelector('span').textContent = 'Retry opening'
  } finally {
    lidButton.removeAttribute('aria-busy')
    document.querySelector('#save').disabled = false
    lidButton.disabled = false
  }
}
model.addEventListener('lid', ({open}) => {
  hideTip()
  lidButton.querySelector('span').textContent = open ? 'Close lid' : 'Open lid'
  lidButton.setAttribute('aria-expanded',String(open))
  document.querySelector('[data-view=inside]').hidden = !open
  last = performance.now()
  if (reducedMotion.matches) model.update(2)
  selectView('overview')
})

const buttons = document.querySelectorAll('[data-view]')
let view = 'overview'
function selectView(name) {
  view = name
  buttons.forEach(b => b.setAttribute('aria-pressed',String(b.dataset.view === name)))
  if (name) {
    frameView(name)
    invalidate()
  }
}
function frameView(name) {
  // Fit the moving lid while retaining the ability to orbit at any time.
  const t = THREE.MathUtils.smoothstep(model.lidProgress,0,1)
  const [azimuth,elevation,y,z,width,height] = (views[name] ?? views.overview).map((value,i) =>
    THREE.MathUtils.lerp(value,openViews[name][i],t))
  const viewport = canvas.clientHeight
  const margin = viewport === innerHeight ? 115 : 8
  const span = Math.max(width/camera.aspect, height*viewport/Math.max(1,viewport-margin))
  orbit.target.set(0,y,z)
  camera.position.setFromSphericalCoords(span/(2*Math.tan(camera.fov*Math.PI/360)),
    Math.PI/2-elevation,azimuth).add(orbit.target)
  orbit.update()
  camera.updateMatrixWorld()
}
buttons.forEach(b => b.onclick = () => selectView(b.dataset.view))
orbit.addEventListener('start',() => selectView(null))
document.querySelectorAll('#zoom button').forEach((b,i) => b.onclick = () => {
  selectView(null)
  camera.position.sub(orbit.target).multiplyScalar(i ? .8 : 1.25).add(orbit.target)
  orbit.update()
})
function resize() {
  // Downsample for clean silhouettes. Multisampling can leak thin lines
  // from the edge-on CRT assembly through the sides on software renderers.
  const width = canvas.clientWidth, height = canvas.clientHeight
  if (!width || !height) return
  const budget = Math.sqrt(4_000_000/(width*height))
  stillRatio = Math.max(1,Math.min(2,budget))
  renderer.setPixelRatio(stillRatio)
  renderer.setSize(width,height,false)
  camera.aspect = width/height
  camera.updateProjectionMatrix()
  selectView(view)
  invalidate()
}
addEventListener('resize',resize)
resize()

// Cover the full throw of each toggle so a second tap at the same point
// works after the paddle moves away. Hidden meshes stay out of GLB exports.
const toggleBounds = new THREE.BoxGeometry(14.5,7.4,13)
for (const {part} of model.controls.values()) {
  if (part.userData.kind !== 'switch') continue
  const hit = new THREE.Mesh(toggleBounds)
  hit.position.copy(part.position)
  hit.position.z += 6.5
  hit.visible = false
  hit.userData = part.userData
  part.parent.add(hit)
}

// Only the foremost surface can be actuated, including after orbiting behind the case.
const ray = new THREE.Raycaster()
function pick(e) {
  const bounds = canvas.getBoundingClientRect()
  ray.setFromCamera({x:(e.clientX-bounds.left)/bounds.width*2-1,
    y:1-(e.clientY-bounds.top)/bounds.height*2},camera)
  let part = ray.intersectObject(model)[0]?.object
  while (part && !part.userData.kind) part = part.parent
  return part?.userData
}

const held = new Map()
function hold(source,id) {
  if (held.has(source)) return
  held.set(source,id)
  model.press(id)
}
function release(source) {
  const id = held.get(source)
  held.delete(source)
  if (id && ![...held.values()].includes(id)) model.release(id)
}
const tip = document.querySelector('output')
function hideTip() {
  tip.hidden = true
  canvas.style.cursor = ''
}
orbit.addEventListener('change',hideTip)
canvas.addEventListener('pointermove', e => {
  if (e.buttons || e.pointerType === 'touch') return
  const hit = pick(e)
  if (!hit) return hideTip()
  canvas.style.cursor = 'pointer'
  tip.textContent = hit.legend.replace('\n',' ')
  tip.hidden = false
  tip.style.left = Math.max(85,Math.min(innerWidth-85,e.clientX))+'px'
  tip.style.top = Math.max(48,e.clientY-12)+'px'
})
canvas.addEventListener('pointerleave',hideTip)
canvas.addEventListener('pointerdown', e => {
  hideTip()
  if (e.button !== 0) return
  const hit = pick(e)
  if (!hit?.kind) return
  e.stopImmediatePropagation()
  canvas.setPointerCapture(e.pointerId)
  if (hit.kind === 'wheel' && e.shiftKey) model.setControl('digits',model.settings.digits-1)
  else hold(e.pointerId,hit.id)
},true)
for (const event of ['pointerup','pointercancel','lostpointercapture']) {
  canvas.addEventListener(event,e => release(e.pointerId),true)
}
canvas.addEventListener('wheel',e => {
  hideTip()
  if (pick(e)?.kind !== 'wheel') return
  e.preventDefault()
  e.stopImmediatePropagation()
  model.setControl('digits',model.settings.digits-Math.sign(e.deltaY))
},{capture:true,passive:false})

const keys = {Enter:'UP', Escape:'CLR', Backspace:'CLRX', '.':'DEC', '+':'+', '-':'-', '*':'*', '/':'/'}
addEventListener('keydown',e => {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
  if (e.target.tagName === 'SELECT') return
  if (e.target.tagName === 'BUTTON' && e.key === 'Enter') return
  const id = /^[0-9a-f]$/.test(e.key) ? e.key : keys[e.key]
  if (!id) return
  e.preventDefault()
  hold(e.code,id)
})
addEventListener('keyup',e => release(e.code))
addEventListener('blur',() => { for (const source of held.keys()) release(source) })

document.querySelector('#save').onclick = async () => {
  const {GLTFExporter} = await import('three/addons/exporters/GLTFExporter.js')
  // A closed export is deliberately exterior-only. Never load electronics
  // as a side effect of saving a model.
  const animations = model.interior ? model.animationClips() : model.keyClips()
  const exporter = new GLTFExporter()
  // Three r164 writes the internal name "channel" for packed PBR maps.
  // Use the glTF texCoord property, as it already does for diffuse maps.
  exporter.register(() => ({
    writeMaterial(_,def) {
      const map = def.pbrMetallicRoughness?.metallicRoughnessTexture
      if (map?.channel !== undefined) {
        map.texCoord = map.channel
        delete map.channel
      }
    }
  }))
  const data = await exporter.parseAsync(model,{binary:true,animations})
  const a = document.createElement('a')
  a.download = 'HP9100B.glb'
  a.href = URL.createObjectURL(new Blob([data],{type:'model/gltf-binary'}))
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href),30000)
}
