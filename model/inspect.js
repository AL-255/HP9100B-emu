import * as THREE from 'three'
import { makeGlow } from './glow.js'
import { mountBoardUI } from './inspect-ui.js'
import { galleryStage,measureBoard,thumbnails } from './gallery.js'

export function createInspector({cards,scene,camera,orbit,invalidate,selectView}) {
  const ui = mountBoardUI()
  const tip = document.querySelector('#boardTip')
  const panel = document.querySelector('#inspector')
  const select = panel.querySelector('select')
  const back = panel.querySelector('button')
  const rail = ui.querySelector('#rail')
  const list = ui.querySelector('#previews')
  const [prev,next] = rail.querySelectorAll('button')
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const tiles = []
  let boards, stage, current, hover, glow, layout, outgoing, afterReturn
  let lift = 0, slide = 1, direction = 1, last = 0, hasThumbnails = false
  // Group the numbered logic cards first, followed by the reader and lid.
  const order = id => /^B\d+$/.test(id) ? Number(id.slice(1)) : id.startsWith('A') ? 100 : 50
  for (const id of [...cards.keys()].sort((a,b) => order(a)-order(b))) {
    const part = cards.get(id)
    const {title} = part.userData.card
    select.add(new Option(id+' · '+title,id))
    const tile = document.createElement('button')
    tile.title = title
    tile.setAttribute('aria-label',id+' '+title)
    tile.append(document.createElement('canvas'),id)
    tile.onclick = () => show(id)
    list.append(tile)
    tiles.push(tile)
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

  function fit() {
    if (!stage) return
    const bottom = document.querySelector('footer').getBoundingClientRect().top
    rail.style.bottom = innerHeight-bottom+2+'px'
    const top = panel.getBoundingClientRect().bottom+8
    const end = rail.getBoundingClientRect().top-8
    layout = {height:Math.max(70,end-top)/innerHeight,shift:(innerHeight-top-end)/2}
    const tile = tiles[select.selectedIndex]
    list.scrollTo({left:tile.offsetLeft-list.offsetLeft+(tile.offsetWidth-list.clientWidth)/2,
      behavior:reduced.matches ? 'instant' : 'smooth'})
  }

  function show(id = select.value,dir) {
    if (afterReturn) return
    highlight(null)
    const before = boards?.indexOf(current)
    select.value = id
    if (!stage) {
      boards ??= Array.from(select.options,option => measureBoard(cards.get(option.value)))
      stage = galleryStage(scene,camera,orbit)
      lift = reduced.matches ? 1 : 0
      rail.style.opacity = 0
      panel.hidden = rail.hidden = false
    } else if (current !== boards[select.selectedIndex]) {
      direction = dir || (select.selectedIndex < before ? -1 : 1)
      outgoing = current
      slide = reduced.matches ? 1 : 0
      stage.remember()
    }
    current = boards[select.selectedIndex]
    panel.querySelector('p').textContent = current.part.userData.card.description
    tiles.forEach((b,i) => b.setAttribute('aria-current',String(i === select.selectedIndex)))
    fit()
    last = performance.now()
    invalidate()
  }

  function leave() {
    highlight(null)
    stage?.dispose()
    current = outgoing = stage = afterReturn = null
    panel.hidden = rail.hidden = true
    slide = 1
    lift = 0
    invalidate()
  }

  function putBack(done) {
    if (!stage) return done()
    if (afterReturn) {
      const previous = afterReturn
      afterReturn = () => { previous(); done() }
      return
    }
    afterReturn = done
    if (slide < .5) current = outgoing
    outgoing = null
    slide = 1
    stage.remember()
    if (reduced.matches) lift = 0
    last = performance.now()
    invalidate()
  }

  function draw(renderer,now) {
    if (!stage) {
      renderer.render(scene,camera)
      if (hover) {
        glow ??= makeGlow()
        glow.render(renderer,scene,camera,hover)
      }
      return
    }
    // Limit progress per frame to keep the extraction legible on slower GPUs.
    const elapsed = THREE.MathUtils.clamp(now-last,0,130)
    last = now
    lift = THREE.MathUtils.clamp(lift+elapsed/(afterReturn ? -820 : 940),0,1)
    if (afterReturn && !lift) {
      const done = afterReturn
      leave()
      done()
      renderer.render(scene,camera)
      return
    }
    if (lift === 1 && !hasThumbnails) {
      thumbnails(renderer,scene,boards,tiles)
      hasThumbnails = true
    }
    rail.style.opacity = hasThumbnails ? THREE.MathUtils.smoothstep(lift,.6,1) : 0
    if (lift === 1) slide = Math.min(1,slide+elapsed/430)
    const moving = lift < 1 || slide < 1 || !!afterReturn
    orbit.enabled = !moving
    const ease = THREE.MathUtils.smootherstep
    const reset = afterReturn ? 1-ease(lift,.42,1) : outgoing ? ease(slide,0,1) : undefined
    stage.draw(renderer,current,layout,lift,outgoing,ease(slide,0,1),direction,reset)
    if (slide === 1) outgoing = null
    if (moving) invalidate()
  }

  function step(delta) {
    const index = THREE.MathUtils.euclideanModulo(select.selectedIndex+delta,select.length)
    show(select.options[index].value,delta)
  }
  select.onchange = () => show()
  prev.onclick = () => step(-1)
  next.onclick = () => step(1)
  back.onclick = () => selectView('return')
  list.onwheel = e => {
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      e.preventDefault()
      list.scrollBy({left:e.deltaY,behavior:reduced.matches ? 'instant' : 'smooth'})
    }
  }
  return {
    get active() { return !!stage },
    highlight,show,step,fit,draw,putBack,
    dispose() {
      leave()
      glow?.dispose()
      ui.remove()
    }
  }
}
