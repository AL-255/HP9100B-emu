import * as THREE from 'three'
import { makeGlow } from './glow.js'
import { mountBoardUI } from './inspect-ui.js'

// Keep the original meshes in place. A camera layer isolates a single PCB,
// including cards hidden under the motherboard, without duplicating geometry.
export function createInspector({cards,scene,camera,orbit,invalidate,selectView}) {
  const ui = mountBoardUI()
  const tip = document.querySelector('#boardTip')
  const panel = document.querySelector('#inspector')
  const select = panel.querySelector('select')
  const [prev,next,back] = panel.querySelectorAll('button')
  const minimum = orbit.minDistance
  let current, hover, glow
  // Group the numbered logic cards first, followed by the reader and lid.
  const order = id => id[0] === 'B' && Number(id.slice(1)) || (id[0] === 'A' ? 100 : 50)
  for (const id of [...cards.keys()].sort((a,b) => order(a)-order(b))) {
    const part = cards.get(id)
    const {title} = part.userData.card
    select.add(new Option(id+' · '+title,id))
  }

  function highlight(card,e) {
    const part = cards.get(card?.id)
    if (current || part === hover) return
    hover = part
    invalidate()
    tip.hidden = !part
    if (!part) return
    tip.querySelector('b').textContent = card.id
    tip.querySelector('strong').textContent = card.title
    tip.querySelector('p').textContent = card.description
    // Keep the text clear of the pointer even on a narrow viewport.
    const w = tip.offsetWidth, h = tip.offsetHeight
    let x = e.clientX+22, y = e.clientY-h/2
    if (x+w > innerWidth-12) x = e.clientX-w-22
    if (x < 12) {
      x = (innerWidth-w)/2
      y = e.clientY > innerHeight/2 ? e.clientY-h-26 : e.clientY+26
    }
    tip.style.left = x+'px'
    tip.style.top = THREE.MathUtils.clamp(y,12,innerHeight-h-12)+'px'
  }

  function frame() {
    const box = new THREE.Box3().setFromObject(current,true)
    const size = box.getSize(new THREE.Vector3())
    const face = current.userData.card.face ?? (size.y < size.x ? '+Y' : '-X')
    const direction = new THREE.Vector3(face.endsWith('Y') ? 0 : .18,.22,.19)
    direction[face[1].toLowerCase()] = face[0] === '+' ? 1 : -1
    direction.normalize()
    box.getCenter(orbit.target)
    camera.position.copy(orbit.target).add(direction)
    camera.lookAt(orbit.target)
    // Fit projected corners between the description and the view controls.
    const top = panel.getBoundingClientRect().bottom+12
    const bottom = document.querySelector('footer').getBoundingClientRect().top-5
    camera.setViewOffset(innerWidth,innerHeight,0,(innerHeight-top-bottom)/2,innerWidth,innerHeight)
    box.translate(orbit.target.clone().negate())
    box.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(camera.quaternion).invert())
    box.getSize(size)
    const span = Math.max(size.x/camera.aspect,size.y*innerHeight/Math.max(80,bottom-top))
    const distance = 1.1*span/(2*Math.tan(camera.fov*Math.PI/360)) + size.z/2
    camera.position.copy(orbit.target).addScaledVector(direction,distance)
    orbit.update()
    invalidate()
  }

  function show(id = select.value) {
    highlight(null)
    current?.traverse(o => o.layers.disable(2))
    current = cards.get(id)
    current.traverse(o => o.layers.enable(2))
    scene.children.forEach(o => { if (o.isLight) o.layers.enable(2) })
    camera.layers.set(2)
    orbit.minDistance = .035
    panel.hidden = false
    select.value = id
    panel.querySelector('p').textContent = current.userData.card.description
    frame()
  }

  function leave() {
    highlight(null)
    if (!current) return
    current.traverse(o => o.layers.disable(2))
    current = null
    scene.children.forEach(o => { if (o.isLight) o.layers.disable(2) })
    camera.layers.set(0)
    camera.clearViewOffset()
    orbit.minDistance = minimum
    panel.hidden = true
  }
  function step(delta) {
    select.selectedIndex = THREE.MathUtils.euclideanModulo(select.selectedIndex+delta,select.length)
    show()
  }
  select.onchange = () => show()
  prev.onclick = () => step(-1)
  next.onclick = () => step(1)
  back.onclick = () => selectView('inside')

  return {
    get active() { return !!current },
    highlight,show,leave,step,
    draw(renderer) {
      if (!hover) return
      glow ??= makeGlow()
      glow.render(renderer,scene,camera,hover)
    },
    dispose() {
      leave()
      glow?.dispose()
      select.onchange = prev.onclick = next.onclick = back.onclick = null
      ui.remove()
    }
  }
}
