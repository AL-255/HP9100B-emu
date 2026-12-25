// Positions were measured on 4400 × 2981 previews. The SVGs retain the full
// 10319 × 6989 scan coordinates. Only the active drawing enters the DOM.
const $ = selector => document.querySelector(selector)
const motion = matchMedia('(prefers-reduced-motion: reduce)')
const two = number => String(number).padStart(2, '0')
const address = key => key.length === 4 ? key.slice(0,2)+'·'+key.slice(2) : key
const drawing = $('#drawing')
const highlight = $('#focus')
const cloud = $('#cloud')
const loading = $('#loading')
const sheetLink = $('#sheet')
const images = new Map()
let index, current, requested, level = 'main'

function loadSheet(sheet) {
  if (images.has(sheet)) return images.get(sheet)
  const image = new Image()
  image.src = './charts/'+two(sheet)+'.svg'
  image.alt = ''
  image.draggable = false
  const decoded = image.decode().then(() => image)
  images.set(sheet, decoded)
  // A few adjacent sheets cover most loops without keeping the whole book.
  if (images.size > 4) images.delete(images.keys().next().value)
  return decoded
}

function place({image, box, key, sheet}, animate) {
  const [page,x,y,w,h] = box
  const scale = Math.max(.85, Math.min(cloud.clientWidth / 388, cloud.clientHeight / 256, 2.1))
  const previous = drawing.lastElementChild
  const duration = animate && !motion.matches ? 450 : 0
  const easing = 'cubic-bezier(.38,0,.18,1)'
  const transform = 'translate3d('+(-x*scale)+'px,'+(-y*scale)+'px,0)'
  image.style.width = 4400*scale+'px'
  image.style.height = 2981*scale+'px'
  // Keep one coordinate plane for adjacent boxes. For jumps between sheets
  // pan the old drawing out and the new drawing in, with an overlapping fade.
  if (previous !== image) {
    image.style.transition = 'none'
    image.style.transform = transform
    drawing.replaceChildren(image)
    if (previous && duration) {
      const dx = sheet > +previous.dataset.sheet ? 105 : -105
      const old = previous.cloneNode()
      drawing.prepend(old)
      old.animate([{opacity:1,translate:'0'}, {opacity:0,translate:(-dx)+'px'}],
                  {duration, easing, fill:'forwards'}).onfinish = () => old.remove()
      image.animate([{opacity:0,translate:dx+'px'}, {opacity:1,translate:'0'}], {duration, easing})
    }
  } else {
    image.style.transition = duration ? 'transform '+duration+'ms '+easing : 'none'
    image.style.transform = transform
  }
  image.dataset.sheet = page
  highlight.style.width = (w*scale+10)+'px'
  highlight.style.height = (h*scale+10)+'px'
  highlight.hidden = false
  if (duration) {
    for (const animation of highlight.getAnimations()) animation.cancel()
    highlight.animate([{opacity:0}, {opacity:.12,offset:.56}, {opacity:1}], {duration})
  }
  cloud.dataset.state = key
  cloud.dataset.sheet = page
  cloud.setAttribute('aria-label','Sheet '+sheet+', '+(level === 'main' ? 'main ROM ' : 'control ')+address(key))
  loading.hidden = true
}

async function focus(key) {
  const request = requested = {}
  try {
    if (!current) {
      loading.textContent = 'Loading drawing…'
      loading.hidden = false
    }
    index ??= fetch('./charts/positions.json').then(result => result.json())
    const box = (await index)[key]
    if (request !== requested) return
    const sheet = box[0]
    sheetLink.href = './charts/'+two(sheet)+'.svg'
    sheetLink.querySelector('span').textContent = 'Sheet '+two(sheet)
    $('#book').href = './charts/HP9100B-flowcharts.pdf#page='+sheet
    const delayed = setTimeout(() => {
      if (request === requested && current?.key !== key) {
        loading.textContent = 'Loading drawing…'
        loading.hidden = false
      }
    }, 220)
    const image = await loadSheet(sheet)
    clearTimeout(delayed)
    if (request !== requested) return
    current = {image, box, key, sheet}
    place(current, true)
  } catch (error) {
    if (request !== requested) return
    console.error(error)
    requested = index = null
    images.clear()
    loading.textContent = 'Drawing unavailable. Step again to retry.'
    loading.hidden = false
  }
}

new ResizeObserver(() => {
  if (current && cloud.clientWidth) place(current, false)
}).observe(cloud)

export function connectFlow(send) {
  const toggle = $('#debug')
  const panel = $('#stepper')
  const step = $('#next')
  const finish = $('#finish')
  let snapshot

  function showState() {
    const {flow, ticks, settings} = snapshot
    if (!flow) return
    $('#main-address').textContent = address(flow.main)
    $('#control-address').textContent = flow.control
    const info = flow.key ? 'Key '+flow.key : flow.active ? 'Display cycle' : 'Keyboard poll'
    $('#step-info').textContent = info+'  ·  '+ticks.toLocaleString()+' clocks'
    $('#step-info').title = level === 'main'
      ? [flow.test, ...flow.signals].join(' ') : flow.lines.join(' ')
    step.disabled = !settings.power
    finish.disabled = !flow.active
    finish.textContent = flow.key ? 'Finish key' : 'Run to poll'
    focus(flow[level])
  }

  toggle.onclick = () => {
    toggle.disabled = true
    send({type:'debug', enabled:panel.hidden})
  }
  for (const button of panel.querySelectorAll('[data-level]')) {
    button.onclick = () => {
      level = button.dataset.level
      for (const b of panel.querySelectorAll('[data-level]')) b.setAttribute('aria-pressed', b === button)
      showState()
    }
  }
  step.onclick = () => send({type:'step', level})
  finish.onclick = () => send({type:'finish'})
  addEventListener('keydown', event => {
    if (event.code !== 'Space' || panel.hidden || $('#help').open ||
        event.target.closest('a, button, select') || event.ctrlKey || event.altKey || event.metaKey) return
    event.preventDefault()
    if (!event.repeat) step.click()
  })

  return data => {
    snapshot = data
    const enabled = Boolean(data.flow)
    toggle.disabled = !enabled && !data.settings.power
    if (enabled === panel.hidden) {
      panel.hidden = !enabled
      document.body.toggleAttribute('data-stepping', enabled)
      toggle.setAttribute('aria-pressed', enabled)
      window.dispatchEvent(new Event('resize'))
      if (!enabled) {
        current = requested = null
        drawing.replaceChildren()
        highlight.hidden = loading.hidden = true
        delete cloud.dataset.state
      }
    }
    showState()
  }
}
