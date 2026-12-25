import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { HP9100B } from './machine.js'
import { texture } from './parts.js'

const canvas = document.querySelector('canvas')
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

export const model = new HP9100B()
scene.add(model)
model.setDisplay('6.666666666 -01','1.732050807  00','3.141592653  00')

// Only render on camera changes, input and mechanical travel.
let pending = false, last = 0, inspector
function invalidate() {
  if (pending) return
  pending = true
  requestAnimationFrame(now => {
    pending = false
    const elapsed = (now-last)/1000
    const progress = model.lidProgress
    if (model.update(Math.min(.12,elapsed))) invalidate()
    if (model.lidProgress !== progress && view) frameView(view)
    const opening = THREE.MathUtils.smoothstep(model.lidProgress,0,1)
    key.position.z = .55+.47*opening
    fill.intensity = .47*opening
    scene.environmentIntensity = .27+.105*opening
    last = now
    if (inspector) inspector.draw(renderer,now)
    else renderer.render(scene,camera)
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
const boardButton = document.createElement('button')
boardButton.dataset.view = 'boards'
boardButton.textContent = 'Boards'
boardButton.hidden = true
document.querySelector('[data-view=inside]').after(boardButton)
const hint = document.querySelector('#hint')
lidButton.onclick = async () => {
  lidButton.disabled = true
  try {
    if (inspector?.active) await new Promise(resolve => inspector.putBack(resolve))
    if (!model.lidOpen) lidButton.querySelector('span').textContent = 'Opening…'
    await model.setLidOpen(!model.lidOpen)
  } catch (error) {
    console.error(error)
    lidButton.querySelector('span').textContent = 'Retry opening'
  } finally {
    lidButton.disabled = false
  }
}
model.addEventListener('lid', ({open}) => {
  hideTip()
  inspector?.dispose()
  inspector = null
  boardButton.hidden = true
  if (open) {
    const {cards} = model.interior
    import('./inspect.js').then(({createInspector}) => {
      if (!model.lidOpen || model.interior?.cards !== cards || !cards.size || inspector) return
      inspector = createInspector({cards,scene,camera,orbit,invalidate,selectView})
      boardButton.hidden = false
    })
  }
  lidButton.querySelector('span').textContent = open ? 'Close lid' : 'Open lid'
  lidButton.setAttribute('aria-expanded',String(open))
  document.querySelector('[data-view=inside]').hidden = !open
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) model.update(2)
  selectView('overview')
})

const buttons = document.querySelectorAll('[data-view]')
let view = 'overview', priorView
function selectView(name,id) {
  if (name === 'return') name = priorView ?? 'manual'
  if (inspector?.active) {
    if (!name || name === 'boards') return
    return inspector.putBack(() => selectView(name))
  }
  if (name === 'boards' && !inspector) return
  if (name === 'manual') name = null
  if (name === 'boards') priorView = view
  view = name
  if (hint) hint.textContent = model.lidOpen && !['boards','rear','keyboard'].includes(name)
    ? 'Hover over a board · Click to inspect' : 'Drag to orbit · Scroll to zoom'
  buttons.forEach(b => b.setAttribute('aria-pressed',String(b.dataset.view === name)))
  if (name === 'boards') {
    if (model.lidProgress < 1) model.update(2)
    model.updateMatrixWorld()
    return inspector.show(id)
  }
  inspector?.highlight(null)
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
  renderer.setPixelRatio(Math.max(1,Math.min(2,budget)))
  renderer.setSize(width,height,false)
  camera.aspect = width/height
  camera.updateProjectionMatrix()
  if (inspector?.active) inspector.fit()
  else selectView(view)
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
  if (inspector?.active) return
  const bounds = canvas.getBoundingClientRect()
  ray.setFromCamera({x:(e.clientX-bounds.left)/bounds.width*2-1,
    y:1-(e.clientY-bounds.top)/bounds.height*2},camera)
  let part = ray.intersectObject(model)[0]?.object
  while (part && !part.userData.kind && !part.userData.card) part = part.parent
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
  inspector?.highlight(null)
  canvas.style.cursor = ''
}
orbit.addEventListener('change',hideTip)
canvas.addEventListener('pointermove', e => {
  if (e.buttons || e.pointerType === 'touch') return
  const hit = pick(e)
  if (!hit) return hideTip()
  if (hit.card) {
    if (!inspector || model.lidProgress < 1) return hideTip()
    tip.hidden = true
    canvas.style.cursor = 'pointer'
    return inspector.highlight(hit.card,e)
  }
  inspector?.highlight(null)
  canvas.style.cursor = 'pointer'
  tip.textContent = hit.legend.replace('\n',' ')
  tip.hidden = false
  tip.style.left = Math.max(85,Math.min(innerWidth-85,e.clientX))+'px'
  tip.style.top = Math.max(48,e.clientY-12)+'px'
})
canvas.addEventListener('pointerleave',hideTip)
let boardPress
canvas.addEventListener('pointerdown', e => {
  hideTip()
  boardPress = null
  if (e.button !== 0) return
  const hit = pick(e)
  if (!hit) return
  if (hit.card) {
    if (inspector && model.lidProgress === 1 && e.isPrimary)
      boardPress = {id:hit.card.id, x:e.clientX,y:e.clientY}
    return // Leave dragging available to OrbitControls.
  }
  e.stopImmediatePropagation()
  canvas.setPointerCapture(e.pointerId)
  if (hit.kind === 'wheel' && e.shiftKey) model.setControl('digits',model.settings.digits-1)
  else hold(e.pointerId,hit.id)
},true)
canvas.addEventListener('click', e => {
  if (boardPress && Math.hypot(e.clientX-boardPress.x,e.clientY-boardPress.y) < 5 &&
      pick(e)?.card?.id === boardPress.id) selectView('boards',boardPress.id)
  boardPress = null
})
for (const event of ['pointerup','pointercancel','lostpointercapture']) {
  canvas.addEventListener(event,e => release(e.pointerId),true)
}
let galleryWheel = 0
canvas.addEventListener('wheel',e => {
  hideTip()
  if (inspector?.active && Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
    e.preventDefault()
    e.stopImmediatePropagation()
    if (e.timeStamp-galleryWheel > 350) inspector.step(Math.sign(e.deltaX))
    galleryWheel = e.timeStamp
    return
  }
  if (pick(e)?.kind !== 'wheel') return
  e.preventDefault()
  e.stopImmediatePropagation()
  model.setControl('digits',model.settings.digits-Math.sign(e.deltaY))
},{capture:true,passive:false})

const keys = {Enter:'UP', Escape:'CLR', Backspace:'CLRX', '.':'DEC', '+':'+', '-':'-', '*':'*', '/':'/'}
addEventListener('keydown',e => {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
  if (e.target.tagName === 'SELECT') return
  if (inspector?.active) {
    if (e.key === 'Escape') selectView('return')
    if (e.key === 'ArrowLeft') inspector.step(-1)
    if (e.key === 'ArrowRight') inspector.step(1)
    return
  }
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
  const data = await new GLTFExporter().parseAsync(model,{binary:true,animations})
  const a = document.createElement('a')
  a.download = 'HP9100B.glb'
  a.href = URL.createObjectURL(new Blob([data],{type:'model/gltf-binary'}))
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href),30000)
}
