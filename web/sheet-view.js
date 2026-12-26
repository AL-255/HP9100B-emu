// Browser bindings for one WebAssembly canvas. The renderer owns the sheet
// cache, projection, animation timeline, strokes and final RGBA pixels.
import {canRetain} from './memory-policy.js'

const motion = matchMedia('(prefers-reduced-motion: reduce)')
const two = n => String(n).padStart(2,'0')
const files = new Map()

// The full set of compressed drawings is about 11 MiB. Fetch only the
// sheets we visit. On smaller devices keep the three most recent requests.
window.addEventListener('memorypressure', () => files.clear())

function trimFiles() {
  while (files.size > 3) files.delete(files.keys().next().value)
}

function load(sheet) {
  let request = files.get(sheet)
  if (request) files.delete(sheet)
  else {
    request = fetch('./charts/'+two(sheet)+'.bin').then(async response => {
      if (!response.ok) throw new Error('Missing sheet '+sheet)
      return new Uint8Array(await response.arrayBuffer())
    }).catch(error => {
      if (files.get(sheet) === request) files.delete(sheet)
      throw error
    })
  }
  files.set(sheet, request)
  if (!canRetain()) trimFiles()
  return request
}

// A main address has separate primary and secondary octal fields. The
// control board occupies a separate address space after the 512 PCB words.
function pack(key) {
  return key.length === 2 ? 512+parseInt(key,8) : parseInt(key.slice(0,2),8)*16+parseInt(key.slice(2),8)
}

export const address = key => key.length === 4 ? key.slice(0,2)+'·'+key.slice(2) : key

export function chart(level, panel) {
  const pane = document.querySelector('#'+level+'-rom')
  const cloud = pane.querySelector('.cloud')
  const canvas = pane.querySelector('.drawing')
  const context = canvas.getContext('2d')
  const loading = pane.querySelector('.loading')
  const link = pane.querySelector('a')
  const [minus, plus] = pane.querySelectorAll('.rom-zoom button')
  const heading = pane.querySelector('b')
  let current, requested, zoom = 1, zoomFrame, animation, timer
  let renderer, pixels, slots = []

  function release() {
    renderer = null
    slots = []
  }
  window.addEventListener('memorypressure', () => {
    if (pane.hidden) release()
  })

  function pageNumber(module, key) {
    renderer ??= new WebAssembly.Instance(module).exports
    const sheet = renderer.page_number(pack(key))
    if (!sheet) throw new Error('Unmapped ROM box '+key)
    return sheet
  }

  function magnify(factor) {
    zoom = Math.min(2.5, Math.max(.5, zoom * factor))
    minus.disabled = zoom <= .5
    plus.disabled = zoom >= 2.5
    zoomFrame ??= requestAnimationFrame(() => {
      zoomFrame = null
      redraw()
    })
  }
  minus.onclick = () => magnify(1/1.2)
  plus.onclick = () => magnify(1.2)
  pane.addEventListener('wheel', event => {
    if (panel.classList.contains('whole') || event.ctrlKey || !event.deltaY) return
    event.preventDefault()
    const amount = event.deltaY * (event.deltaMode ? 32 : 1)
    magnify(Math.exp(-Math.max(-100, Math.min(100, amount))*.002))
  }, {passive:false})

  function resize() {
    const w = cloud.clientWidth, h = cloud.clientHeight
    if (!w || !h) return
    const ratio = Math.min(devicePixelRatio, 2, 1920/w, 1440/h)
    const width = Math.round(w*ratio), height = Math.round(h*ratio)
    const fixed = panel.classList.contains('whole')
    const scale = renderer.configure(width,height,ratio,fixed,zoom)
    if (!scale) throw new Error('Invalid sheet viewport')
    canvas.dataset.scale = scale/ratio
    if (canvas.width !== width) canvas.width = width
    if (canvas.height !== height) canvas.height = height
    const bytes = new Uint8ClampedArray(renderer.memory.buffer, renderer.frame_buffer(), width*height*4)
    pixels = new ImageData(bytes,width,height)
  }

  function paint(elapsed) {
    renderer.draw(elapsed)
    context.putImageData(pixels,0,0)
  }

  function stop() {
    cancelAnimationFrame(animation)
    clearTimeout(timer)
  }

  function place(target, budget=0, branch=0, trail=null) {
    stop()
    if (!pixels) resize()
    if (!pixels) return
    const from = current?.id ?? -1
    const duration = renderer.move(from,current?.slot,target.id,target.slot,branch,
                                   motion.matches ? 0 : budget, !!trail?.length)
    if (duration < 0 && trail) {
      let previous = from
      for (const edge of trail) {
        const start = edge.length === 3 ? pack(edge[0]) : previous
        previous = pack(edge.at(-2))
        renderer.add_edge(start, previous, edge.at(-1))
      }
    }
    paint(0)
    if (duration > 0) {
      const start = performance.now()
      function tick(now) {
        paint(now-start)
        if (now-start < duration) animation = requestAnimationFrame(tick)
      }
      animation = requestAnimationFrame(tick)
    } else if (duration < 0) {
      // Keep a trace through the next paint. A newer step supersedes it.
      timer = setTimeout(() => paint(1), 34)
    }
  }

  function redraw() {
    pixels = null
    if (current && !pane.hidden) place(current)
  }
  new ResizeObserver(redraw).observe(cloud)

  function clear() {
    if (pane.hidden) return
    stop()
    cancelAnimationFrame(zoomFrame)
    zoomFrame = null
    clearTimeout(requested?.delay)
    pane.hidden = true
    current = requested = pixels = null
    // Retain the two decoded pages, but never animate from stale state
    // when this pane is shown again.
    if (!canRetain()) {
      release()
      trimFiles()
    }
    canvas.width = 0
    loading.hidden = true
    delete cloud.dataset.state
    delete cloud.dataset.sheet
  }

  async function focus(module, key, selected, budget, branch, trail) {
    const sheet = pageNumber(module,key)
    const id = pack(key)
    const loop = budget && (trail?.length || renderer.has_loop(id))
    if (current?.id === id && selected === current.selected && !requested && !loop) return
    pane.hidden = false
    heading.textContent = address(key)
    clearTimeout(requested?.delay)
    const request = requested = {}
    if (sheet !== current?.sheet || current.selected !== selected) {
      for (const anchor of selected ? [link, document.querySelector('#sheet')] : [link]) {
        anchor.href = './charts/'+two(sheet)+'.svg'
        anchor.querySelector('span').textContent = 'Sheet '+two(sheet)
      }
      if (selected) document.querySelector('#book').href = './charts/HP9100B-flowcharts.pdf#page='+sheet
    }
    try {
      if (current?.id === id && !loop) {
        current.selected = selected
        loading.hidden = true
        return
      }
      let slot = slots.indexOf(sheet)
      if (slot < 0) {
        request.delay = setTimeout(() => {
          if (request !== requested) return
          loading.textContent = 'Loading drawing…'
          loading.hidden = false
        }, current ? 220 : 0)
        const data = await load(sheet)
        if (request !== requested) return
        slot = current?.slot === 0 ? 1 : 0
        if (data.length > renderer.sheet_capacity()) {
          files.delete(sheet)
          throw new Error('Oversized sheet '+sheet)
        }
        new Uint8Array(renderer.memory.buffer,renderer.sheet_input(),data.length).set(data)
        if (!renderer.sheet_load(slot,data.length)) {
          files.delete(sheet)
          throw new Error('Invalid sheet '+sheet)
        }
        slots[slot] = sheet
      }
      const target = {id,slot,sheet,selected}
      place(target,budget,branch,trail)
      current = target
      cloud.dataset.state = key
      cloud.dataset.sheet = sheet
      cloud.setAttribute('aria-label','Sheet '+sheet+', '+(level === 'main' ? 'main ROM ' : 'control ')+address(key))
      loading.hidden = true
    } catch (error) {
      if (request !== requested) return
      clear()
      pane.hidden = false
      loading.textContent = 'Drawing unavailable. Step again to retry.'
      loading.hidden = false
      throw error
    } finally {
      if (request === requested) requested = null
      clearTimeout(request.delay)
    }
  }
  return {focus, clear, redraw, pageNumber}
}
