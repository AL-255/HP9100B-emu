// Positions were measured on 4400 × 2981 previews. The SVGs retain the full
// 10319 × 6989 scan coordinates. Load just the sheets currently in view.
const $ = selector => document.querySelector(selector)
const motion = matchMedia('(prefers-reduced-motion: reduce)')
const two = number => String(number).padStart(2, '0')
const address = key => key.length === 4 ? key.slice(0,2)+'·'+key.slice(2) : key
const wide = matchMedia('(min-width: 960px)')
const delay = $('#delay')
const whole = $('#whole-sheet')
const sheetWidth = 4400, sheetHeight = 2981
const images = new Map()
let index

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

function chart(level) {
  const pane = $('#'+level+'-rom')
  const cloud = pane.querySelector('.cloud')
  const drawing = pane.querySelector('.drawing')
  const highlight = pane.querySelector('.focus')
  const loading = pane.querySelector('.loading')
  const link = pane.querySelector('a')
  const [minus, plus] = pane.querySelectorAll('.rom-zoom button')
  let current, requested, zoom = 1, zoomFrame

  function magnify(factor) {
    zoom = Math.min(2.5, Math.max(.5, zoom * factor))
    minus.disabled = zoom <= .5
    plus.disabled = zoom >= 2.5
    if (zoomFrame) return
    zoomFrame = requestAnimationFrame(() => {
      zoomFrame = null
      if (current) place(current, false)
    })
  }
  minus.onclick = () => magnify(1/1.2)
  plus.onclick = () => magnify(1.2)
  pane.addEventListener('wheel', event => {
    if (whole.ariaPressed === 'true' || event.ctrlKey || !event.deltaY) return
    event.preventDefault()
    const amount = event.deltaY * (event.deltaMode ? 32 : 1)
    magnify(Math.exp(-Math.max(-100, Math.min(100, amount))*.002))
  }, {passive:false})

  function place({image, box, key, sheet}, animate) {
    const [page,x,y,w,h] = box
    const fixed = whole.ariaPressed === 'true'
    const scale = fixed
      ? Math.min((cloud.clientWidth-20)/sheetWidth, (cloud.clientHeight-12)/sheetHeight)
      : zoom * Math.max(.74, Math.min(cloud.clientWidth / 485, cloud.clientHeight / 320, 1.68))
    const cx = fixed ? sheetWidth/2 : x
    const cy = fixed ? sheetHeight/2 : y
    const previous = drawing.lastElementChild
    const duration = animate && !fixed && !motion.matches ? Math.min(450, delay.valueAsNumber * 750) : 0
    const easing = 'cubic-bezier(.38,0,.18,1)'
    const transform = 'translate3d('+(-cx*scale)+'px,'+(-cy*scale)+'px,0)'
    image.style.width = sheetWidth*scale+'px'
    image.style.height = sheetHeight*scale+'px'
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
    const padding = fixed ? 2 : 10
    highlight.style.width = (w*scale+padding)+'px'
    highlight.style.height = (h*scale+padding)+'px'
    highlight.style.marginLeft = (x-cx)*scale+'px'
    highlight.style.marginTop = (y-cy)*scale+'px'
    highlight.hidden = false
    for (const animation of highlight.getAnimations()) animation.cancel()
    if (duration) {
      highlight.animate([{opacity:0}, {opacity:.12,offset:.56}, {opacity:1}], {duration})
    }
    cloud.dataset.state = key
    cloud.dataset.sheet = page
    cloud.setAttribute('aria-label','Sheet '+sheet+', '+(level === 'main' ? 'main ROM ' : 'control ')+address(key))
    loading.hidden = true
  }

  function redraw() {
    if (!current || !cloud.clientWidth) return
    // A toggle can arrive midway through a cross-sheet fade.
    for (const effect of current.image.getAnimations()) effect.cancel()
    if (drawing.childElementCount > 1) drawing.replaceChildren(current.image)
    place(current, false)
  }
  new ResizeObserver(redraw).observe(cloud)

  function clear() {
    pane.hidden = true
    current = requested = null
    drawing.replaceChildren()
    highlight.hidden = loading.hidden = true
    delete cloud.dataset.state
    delete cloud.dataset.sheet
  }

  async function focus(key, selected) {
    pane.hidden = false
    pane.querySelector('b').textContent = address(key)
    const request = requested = {}
    const delayed = setTimeout(() => {
      if (request === requested) {
        loading.textContent = 'Loading drawing…'
        loading.hidden = false
      }
    }, current ? 220 : 0)
    try {
      index ??= fetch('./charts/positions.json').then(result => result.json())
      const box = (await index)[key]
      if (request !== requested) return
      const sheet = box[0]
      for (const anchor of selected ? [link, $('#sheet')] : [link]) {
        anchor.href = './charts/'+two(sheet)+'.svg'
        anchor.querySelector('span').textContent = 'Sheet '+two(sheet)
      }
      if (selected) $('#book').href = './charts/HP9100B-flowcharts.pdf#page='+sheet
      if (current?.key === key) {
        loading.hidden = true
        return
      }
      const image = await loadSheet(sheet)
      if (request !== requested) return
      current = {image, box, key, sheet}
      place(current, true)
    } catch (error) {
      if (request !== requested) return
      console.error(error)
      index = current = null
      images.clear()
      drawing.replaceChildren()
      highlight.hidden = true
      loading.textContent = 'Drawing unavailable. Step again to retry.'
      loading.hidden = false
      throw error
    } finally {
      clearTimeout(delayed)
    }
  }
  return {focus, clear, redraw}
}

export function connectFlow(send, onPlayback) {
  const toggle = $('#debug')
  const panel = $('#stepper')
  const step = $('#next')
  const slow = $('#slow')
  const finish = $('#finish')
  const stride = $('#stride')
  const charts = {main:chart('main'), control:chart('control')}
  let snapshot, timer, revision = 0, playing = false

  whole.onclick = () => {
    const fixed = panel.classList.toggle('whole')
    whole.setAttribute('aria-pressed', fixed)
    whole.title = fixed ? 'Return to the local view' : 'Fit each sheet and move only the highlight'
    for (const chart of Object.values(charts)) chart.redraw()
  }

  function playback(enabled) {
    clearTimeout(timer)
    playing = enabled
    slow.setAttribute('aria-pressed', enabled)
    slow.querySelector('span').textContent = enabled ? 'Pause' : 'Slow speed'
    slow.querySelector('path').setAttribute('d', enabled ? 'M8 4v16M16 4v16' : 'm5 4 14 8-14 8z')
    slow.title = enabled ? 'Pause (Space)' : 'Advance automatically'
    step.disabled = enabled || !snapshot.settings.power
    onPlayback(enabled)
  }

  async function showState() {
    clearTimeout(timer)
    const render = ++revision
    const {flow, ticks, settings} = snapshot
    if (!flow) {
      for (const chart of Object.values(charts)) chart.clear()
      return
    }
    const level = stride.value
    for (const b of panel.querySelectorAll('[data-level]')) {
      b.setAttribute('aria-pressed', b.dataset.level === level)
      b.querySelector('b').textContent = address(flow[b.dataset.level])
    }
    const info = flow.key ? 'Key '+flow.key : flow.active ? 'Display cycle' : 'Keyboard poll'
    $('#step-info').textContent = info+'  ·  '+ticks.toLocaleString()+' clocks'
    $('#step-info').title = level === 'main'
      ? [flow.test, ...flow.signals].join(' ') : flow.lines.join(' ')
    step.disabled = playing || !settings.power
    slow.disabled = !settings.power
    finish.disabled = !flow.active
    finish.textContent = flow.key ? 'Finish key' : 'Run to poll'
    try {
      await Promise.all(Object.entries(charts).map(([name, chart]) =>
        wide.matches || name === level ? chart.focus(flow[name], name === level) : chart.clear()))
    } catch {
      if (render === revision) playback(false)
      return
    }
    // Schedule only after the worker has replied and both sheets are ready.
    // Slow downloads cannot queue clocks or skip intermediate drawings.
    if (playing && render === revision) {
      timer = setTimeout(() => send({type:'step', level}, true), delay.valueAsNumber * 1000)
    }
  }

  toggle.onclick = () => {
    if (playing) playback(false)
    toggle.disabled = true
    send({type:'debug', enabled:panel.hidden})
  }
  stride.onchange = () => {
    stride.blur()
    showState()
  }
  delay.oninput = () => {
    const seconds = delay.valueAsNumber.toFixed(1)
    $('#delay-value').textContent = seconds+' s'
    delay.setAttribute('aria-valuetext', seconds+' seconds')
    if (playing) showState()
  }
  wide.addEventListener('change', () => {
    if (!panel.hidden) showState()
  })
  for (const button of panel.querySelectorAll('[data-level]')) {
    button.onclick = () => {
      stride.value = button.dataset.level
      showState()
    }
  }
  step.onclick = () => send({type:'step', level:stride.value})
  slow.onclick = () => {
    playback(!playing)
    if (playing) showState()
  }
  finish.onclick = () => {
    if (playing) playback(false)
    send({type:'finish'})
  }
  addEventListener('keydown', event => {
    if (event.code !== 'Space' || panel.hidden || $('#help').open ||
        event.target.closest('a, button, select') || event.ctrlKey || event.altKey || event.metaKey) return
    event.preventDefault()
    if (!event.repeat) (playing ? slow : step).click()
  })

  return data => {
    snapshot = data
    const enabled = Boolean(data.flow)
    if (playing && (!enabled || !data.settings.power || data.message)) playback(false)
    toggle.disabled = !enabled && !data.settings.power
    if (!enabled && panel.hidden) return
    if (enabled === panel.hidden) {
      panel.hidden = !enabled
      document.body.toggleAttribute('data-stepping', enabled)
      toggle.setAttribute('aria-pressed', enabled)
      window.dispatchEvent(new Event('resize'))
    }
    showState()
  }
}
