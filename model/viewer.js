import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { HP9100B } from './machine.js'
import { connectAudio } from './audio.js'
import { digitAngle, wheelRadius } from './keyboard.js'
import { texture } from './parts.js'

const canvas = document.querySelector('#machine')
const options = {alpha:true, antialias:true}
const context = canvas.getContext('webgl2', {...options, stencil:true}) ||
  canvas.getContext('webgl2', options)
if (!context) {
  const message = 'The 3D calculator needs WebGL 2. Enable hardware acceleration or use a browser with WebGL 2.'
  if (!document.querySelector('#notice')) document.body.textContent = message
  throw new DOMException(message,'NotSupportedError')
}
const {stencil,antialias} = context.getContextAttributes()
const renderer = new THREE.WebGLRenderer({canvas, context, ...options, stencil})
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFShadowMap
const scene = new THREE.Scene()
export const camera = new THREE.PerspectiveCamera(27, 1, .015, 10)
const orbit = new OrbitControls(camera,canvas)
orbit.minDistance = .32
orbit.maxDistance = 5
orbit.zoomToCursor = true

// Bake the broad museum lights into the environment once. The angled
// strips give the rolled edges a soft highlight without extra light passes.
function bakeStudioLighting() {
  const studio = new THREE.Scene()
  studio.background = new THREE.Color(.105,.098,.088)
  const plane = new THREE.PlaneGeometry(1,1)
  function softbox(x,y,z,width,height,color,power) {
    const mat = new THREE.MeshBasicMaterial({color})
    mat.color.multiplyScalar(power)
    const light = new THREE.Mesh(plane,mat)
    light.scale.set(width,height,1)
    light.position.set(x,y,z)
    light.lookAt(0,0,0)
    studio.add(light)
  }
  softbox(3,4,1.6,4.2,3.2,0xfff6e9,3.55)
  softbox(-1.9,2.5,-3.5,5,1.2,0xe3eeff,4.5)
  softbox(-3,1.3,2.3,1.25,3,0xf2f6ff,3.3)
  // A narrow overhead reflection picks out the polished switch strip.
  softbox(-.4,4,-1.1,.95,1.45,0xf2f6ff,4)
  const pmrem = new THREE.PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(studio,.03).texture
  pmrem.dispose()
  plane.dispose()
  for (const light of studio.children) light.material.dispose()
}
bakeStudioLighting()
const key = new THREE.DirectionalLight(0xfff8ed)
key.position.set(.62,1.12,.6)
key.castShadow = true
key.shadow.mapSize.set(2048,2048)
Object.assign(key.shadow.camera,{left:-.49,right:.49,top:.73,bottom:-.36,near:.32,far:2.2})
key.shadow.camera.updateProjectionMatrix()
// At this scale the two-texel filter spans about 1 mm from its centre.
// Offset the lookup along the normal so the rolled edge does not shadow
// itself. Both faces of the thin casting must still block the studio light.
key.shadow.radius = 2
key.shadow.bias = -.00008
key.shadow.normalBias = .0012
const rim = new THREE.DirectionalLight()
rim.position.set(-.78,.56,-.92)
// Light the space sheltered by the display hood when the machine is open.
const fill = new THREE.DirectionalLight(0xfff8ef)
fill.position.set(-.74,-.14,1)
const ambient = new THREE.HemisphereLight(0xfffdfb,0xc4bcb0)
scene.add(key,rim,fill,ambient)

const shadow = texture(1024,1024, ctx => {
  ctx.fillStyle = '#23201c'
  for (const [radius,alpha,x,y] of [[62,.32,-40,-34],[25,.48,-9,-8],[7,.47,0,0]]) {
    ctx.filter = 'blur('+radius+'px)'
    ctx.globalAlpha = alpha
    ctx.beginPath()
    ctx.roundRect(248+x,198+y,528,628,23)
    ctx.fill()
  }
})
// Mark only the visible contact patch. Discard the transparent margins
// so the more expensive filtered shadow skips them and the machine.
const floor = new THREE.Mesh(new THREE.PlaneGeometry(.76,.76),
  new THREE.MeshBasicMaterial({
    map:shadow, transparent:true, depthWrite:false, alphaTest:1/255,
    stencilWrite:stencil, stencilRef:1, stencilZPass:THREE.ReplaceStencilOp
  }))
floor.rotation.x = -Math.PI/2
floor.renderOrder = -2
scene.add(floor)

let shade
if (stencil) {
  // Reuse the key light's depth map. Consume each marked pixel once,
  // without writing floor depth or drawing the electronics a second time.
  shade = new THREE.ShadowMaterial({
    depthWrite:false,
    stencilWrite:true, stencilRef:1, stencilFunc:THREE.EqualStencilFunc,
    stencilZPass:THREE.ZeroStencilOp
  })
  // Fade the long shadow of the raised lid before the floor ends.
  shade.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec2 ground;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n ground = position.xy;')
    shader.fragmentShader = 'varying vec2 ground;\n' + shader.fragmentShader.replace(
      '#include <colorspace_fragment>', `
        #include <colorspace_fragment>
        vec2 d = max(abs(ground) - vec2(.197, .2365), 0.0);
        gl_FragColor.a *= 1.0 - smoothstep(.025, .138, length(d));
      `)
  }
  const cast = new THREE.Mesh(floor.geometry,shade)
  cast.rotation.copy(floor.rotation)
  cast.receiveShadow = true
  cast.renderOrder = -1
  scene.add(cast)
}

export const model = new HP9100B(prepareInterior)
connectAudio(model,document.querySelector('#mute'))
scene.add(model)
addEventListener('memorypressure',() => model.releaseCachedInterior())
canvas.addEventListener('webglcontextlost',() => model.releaseCachedInterior())
if (!document.querySelector('#registers')) {
  // Only the standalone model uses sample readings. The museum gets
  // all three formatted rows from the firmware worker.
  function showSamples() {
    const {mode,format,digits} = model.settings
    if (mode && format) {
      model.setDisplay(...[2/3,Math.sqrt(3),Math.PI].map(n => n.toFixed(digits)+(digits ? '' : '.')))
    } else model.setDisplay('6.666666666 -01','1.732050807  00','3.141592653  00')
  }
  model.addEventListener('change',({id}) => {
    if (id === 'digits' || id === 'format' || id === 'mode') showSamples()
  })
  showSamples()
}

const lidEye = new THREE.Vector3()
const ribs = model.getObjectByName('Visor ribs')
const biased = new WeakSet()

// At grazing angles, a multisample near the edge of a thin rib or PCB
// can get a depth in front of the roof. Bias those faces by one pixel's
// depth slope only when looking down on the outside of the casting.
function fitRoofDepth() {
  model.lid.worldToLocal(lidEye.copy(camera.position))
  // In lid coordinates the roof falls about 1 mm per 5 mm towards the rear.
  const outside = lidEye.y > 200 + .2*lidEye.z
  for (const root of [ribs,model.interior?.upper]) {
    if (!root || biased.has(root) === outside) continue
    root.traverse(({material}) => {
      if (!material?.isMeshStandardMaterial || material.transparent) return
      material.polygonOffset = outside
      material.polygonOffsetFactor = 1
    })
    if (outside) biased.add(root)
    else biased.delete(root)
  }
}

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
let preparing = false

// Camera motion and CRT updates can reuse the light's depth map. Compare
// the actual moving parts so a switch reset or a partial drag counts too.
const casters = [model.hinge,...Array.from(model.controls.values(), c => c.part)]
const poses = casters.map(() => new THREE.Matrix4())
renderer.shadowMap.autoUpdate = false
function renderScene() {
  fitDepth()
  if (antialias) fitRoofDepth()
  for (const [i,part] of casters.entries()) {
    part.updateMatrix()
    if (!poses[i].equals(part.matrix)) {
      poses[i].copy(part.matrix)
      renderer.shadowMap.needsUpdate = true
    }
  }
  renderer.render(scene,camera)
}

async function prepareInterior(interior) {
  preparing = true
  const culled = []
  try {
    // Warm the same geometry, materials and shadows used for every frame
    // of travel. The closed case hides the electronics during this draw.
    // Include meshes outside the view even if the user zoomed in on a key.
    for (const root of [interior.base,interior.upper]) root.traverseVisible(part => {
      if (part.isMesh && part.frustumCulled) culled.push(part)
    })
    await renderer.compileAsync(scene,camera)
    for (const part of culled) part.frustumCulled = false
    renderer.shadowMap.needsUpdate = true
    renderScene()
    await waitForGPU()
  } finally {
    for (const part of culled) part.frustumCulled = true
    preparing = false
    last = 0
  }
}

// Render on demand, including when the system theme changes while idle.
let pending = false, last = 0
let dark
function updateLighting() {
  dark = document.documentElement.dataset.theme === 'dark'
  // Rake the key across the keyboard from the right in dark mode.
  key.position.x = dark ? .92 : .62
  key.intensity = dark ? 2.12 : 2.22
  rim.intensity = dark ? .56 : 1.04
  ambient.intensity = dark ? .09 : .23
  floor.material.color.setHex(dark ? 0x28313e : 0xffffff)
  if (shade) {
    shade.color.setHex(dark ? 0x020305 : 0x211e1b)
    shade.opacity = dark ? .7 : .32
  }
  renderer.shadowMap.needsUpdate = true
  invalidate()
}
addEventListener('themechange',updateLighting)
updateLighting()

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
    key.position.z = (dark ? .48 : .6)+.52*opening
    // Bring the fill under the casting when inspecting the underside.
    const below = THREE.MathUtils.smoothstep(-camera.position.y/camera.position.length(),0,.68)
    fill.position.y = -.14-1.35*below
    fill.intensity = (dark ? .1 : .19)+.52*opening+2.7*below
    scene.environmentIntensity = (dark ? .19 : .38)+.27*opening
    // frameView also emits an orbit change. Coalesce it with this draw.
    pending = false
    last = more ? now : 0
    if (more) invalidate()
    renderScene()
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
    if (!model.lidOpen && !model.interior && !model.cachedInterior) {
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
  renderer.shadowMap.needsUpdate = true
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
  // Keep the scale fixed during lid travel. Downsampling also smooths
  // texture detail and edges on devices without WebGL multisampling.
  const width = canvas.clientWidth, height = canvas.clientHeight
  if (!width || !height) return
  const limited = navigator.hardwareConcurrency <= 4 || navigator.deviceMemory <= 4
  const budget = Math.sqrt((limited ? 1_600_000 : 4_000_000)/(width*height))
  const scale = antialias ? Math.max(devicePixelRatio,limited ? 1 : 1.5) : 2
  renderer.setPixelRatio(Math.max(1,Math.min(2,scale,budget)))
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
function showTip(e,text) {
  tip.textContent = text
  tip.hidden = false
  tip.style.left = Math.max(85,Math.min(innerWidth-85,e.clientX))+'px'
  tip.style.top = Math.max(48,e.clientY-12)+'px'
}

const wheel = model.controls.get('digits').part
let drag
function beginWheel(e) {
  // Project the tangent at the top of the wheel into CSS pixels. This
  // keeps the markings under the pointer even after zooming or orbiting.
  const project = y => {
    const p = wheel.position.clone()
    p.y += y
    p.z += wheelRadius
    wheel.parent.localToWorld(p).project(camera)
    return new THREE.Vector2(p.x*canvas.clientWidth/2,-p.y*canvas.clientHeight/2)
  }
  const half = wheelRadius*digitAngle/2
  const axis = project(half).sub(project(-half))
  // Give small or nearly edge-on wheels enough travel to pick one digit.
  const pitch = axis.length()
  if (pitch < 1) axis.set(0,-1)
  axis.normalize().divideScalar(Math.max(pitch,12))
  drag = {id:e.pointerId,x:e.clientX,y:e.clientY,axis,start:model.settings.digits,
          click:e.shiftKey ? -1 : 1, moved:false}
  orbit.enabled = false
  canvas.style.cursor = 'grabbing'
}
function turnWheel(e) {
  const dx = e.clientX-drag.x, dy = e.clientY-drag.y
  if (!drag.moved && Math.hypot(dx,dy) < 3) return
  drag.moved = true
  drag.value = drag.start + dx*drag.axis.x + dy*drag.axis.y
  const digit = model.positionWheel(drag.value)
  showTip(e,'DECIMAL DIGITS · '+digit)
  invalidate()
}
function endWheel(e) {
  const commit = e.type === 'pointerup'
  if (commit) turnWheel(e)
  const {start,value,moved,click} = drag
  drag = null
  orbit.enabled = true
  hideTip()
  if (commit && !moved) model.setControl('digits',start+click)
  else model.positionWheel(commit ? value : start,{snap:true,sound:false})
  invalidate()
}
orbit.addEventListener('change',hideTip)
canvas.addEventListener('pointermove', e => {
  if (drag) {
    if (e.pointerId === drag.id) turnWheel(e)
    return
  }
  if (e.buttons || e.pointerType === 'touch') return
  const hit = pick(e)
  if (!hit) return hideTip()
  canvas.style.cursor = hit.kind === 'wheel' ? 'grab' : 'pointer'
  showTip(e,hit.legend.replace('\n',' '))
})
canvas.addEventListener('pointerleave',hideTip)
canvas.addEventListener('pointerdown', e => {
  if (drag) return
  hideTip()
  if (e.button !== 0) return
  const hit = pick(e)
  if (!hit?.kind) return
  e.stopImmediatePropagation()
  canvas.setPointerCapture(e.pointerId)
  if (hit.kind === 'wheel') beginWheel(e)
  else hold(e.pointerId,hit.id)
},true)
for (const event of ['pointerup','pointercancel','lostpointercapture']) {
  canvas.addEventListener(event,e => {
    if (drag?.id === e.pointerId) {
      e.stopImmediatePropagation()
      endWheel(e)
    } else release(e.pointerId)
  },true)
}
canvas.addEventListener('wheel',e => {
  if (drag) return e.preventDefault()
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
addEventListener('blur',e => {
  if (drag) endWheel(e)
  for (const source of held.keys()) release(source)
})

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
