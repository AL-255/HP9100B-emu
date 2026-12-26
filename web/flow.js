import {animateStep, framePaths, resting, sheetWidth, sheetHeight, trace} from './travel.js'
import {showRegisters} from './registers.js'
import {DEFAULT, FRAME, delayMs, describeDelay, playbackPace} from './pace.js'

// Positions were measured on 4400 × 2981 previews. The SVGs retain the full
// 10319 × 6989 scan coordinates. Load just the sheets currently in view.
const $ = selector => document.querySelector(selector)
const motion = matchMedia('(prefers-reduced-motion: reduce)')
const two = number => String(number).padStart(2, '0')
const address = key => key.length === 4 ? key.slice(0,2)+'·'+key.slice(2) : key
const wide = matchMedia('(min-width: 960px)')
const delay = $('#delay')
const local = $('#local-view')
const panel = $('#stepper')
const caption = $('#main-caption')
const loadData = name => fetch('./charts/'+name+'.json').then(result => result.json())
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
  const heading = pane.querySelector('b')
  let current, requested, zoom = 1, zoomFrame, scale, stop

  function magnify(factor) {
    zoom = Math.min(2.5, Math.max(.5, zoom * factor))
    minus.disabled = zoom <= .5
    plus.disabled = zoom >= 2.5
    if (zoomFrame) return
    zoomFrame = requestAnimationFrame(() => {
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

  function place(target, routes, budget, paths) {
    stop?.()
    stop = null
    const {image,box,key,sheet} = target
    const fixed = panel.classList.contains('whole')
    // Only resize or zoom invalidates the coordinate plane between clocks.
    if (!scale) {
      scale = fixed
        ? Math.min((cloud.clientWidth-20)/sheetWidth, (cloud.clientHeight-12)/sheetHeight)
        : zoom * Math.max(.74, Math.min(cloud.clientWidth / 485, cloud.clientHeight / 320, 1.68))
    }
    const pose = resting(box,scale,fixed)
    if (current?.image !== image || target === current) {
      image.style.width = sheetWidth*scale+'px'
      image.style.height = sheetHeight*scale+'px'
      image.dataset.sheet = sheet
      if (current?.image !== image) drawing.replaceChildren(image)
    }
    if (!fixed || current?.image !== image || target === current) image.style.transform = pose.image
    Object.assign(highlight.style,pose.marker)
    highlight.hidden = false
    if (current && budget && !motion.matches) {
      stop = paths ? trace(cloud,paths,scale,fixed,FRAME,box)
                   : animateStep(highlight,routes,current,target,scale,fixed,budget)
    }
    current = target
    cloud.dataset.state = key
    cloud.dataset.sheet = sheet
    cloud.setAttribute('aria-label','Sheet '+sheet+', '+(level === 'main' ? 'main ROM ' : 'control ')+address(key))
    loading.hidden = true
  }

  function redraw() {
    scale = null
    if (current && cloud.clientWidth) place(current)
  }
  new ResizeObserver(redraw).observe(cloud)

  function clear() {
    if (pane.hidden) return
    stop?.()
    stop = null
    pane.hidden = true
    current = requested = scale = null
    drawing.replaceChildren()
    highlight.hidden = loading.hidden = true
    delete cloud.dataset.state
    delete cloud.dataset.sheet
  }

  async function focus(key, selected, positions, routes, budget, branch, trail) {
    // A frame can leave and return to the same address several times.
    const loop = budget && (trail?.length || routes[key+'>'+key])
    if (current?.key === key && selected === current.selected && !requested && !loop) return
    pane.hidden = false
    heading.textContent = address(key)
    const request = requested = {}
    const delayed = setTimeout(() => {
      if (request === requested) {
        loading.textContent = 'Loading drawing…'
        loading.hidden = false
      }
    }, current ? 220 : 0)
    try {
      const box = positions[key], sheet = box[0]
      if (sheet !== current?.sheet || current.selected !== selected) {
        for (const anchor of selected ? [link, $('#sheet')] : [link]) {
          anchor.href = './charts/'+two(sheet)+'.svg'
          anchor.querySelector('span').textContent = 'Sheet '+two(sheet)
        }
        if (selected) $('#book').href = './charts/HP9100B-flowcharts.pdf#page='+sheet
      }
      if (current?.key === key && !loop) {
        current.selected = selected
        loading.hidden = true
        return
      }
      const image = sheet === current?.sheet ? current.image : await loadSheet(sheet)
      if (request !== requested) return
      const paths = current && trail?.length && !motion.matches
        ? framePaths(routes,positions,current,trail,sheet) : null
      place({image,box,key,sheet,selected,branch},routes,budget,paths)
    } catch (error) {
      if (request !== requested) return
      console.error(error)
      stop?.()
      stop = current = null
      images.clear()
      drawing.replaceChildren()
      highlight.hidden = true
      loading.textContent = 'Drawing unavailable. Step again to retry.'
      loading.hidden = false
      throw error
    } finally {
      if (request === requested) requested = null
      clearTimeout(delayed)
    }
  }
  return {focus, clear, redraw}
}

export function connectFlow(send, onPlayback) {
  const toggle = $('#debug')
  const step = $('#next')
  const slow = $('#slow')
  const finish = $('#finish')
  const stride = $('#stride')
  const charts = {main:chart('main'), control:chart('control')}
  const info = $('#step-info')
  const poll = $('#key-polling')
  const clocks = $('#clock-state')
  const levels = panel.querySelectorAll('[data-level]')
  let limits = {control:20,main:20}
  let snapshot, timer, frame, deadline, pace, revision = 0, playing = false

  local.onclick = () => {
    const fixed = panel.classList.toggle('whole')
    local.setAttribute('aria-pressed', !fixed)
    local.title = fixed ? 'Follow the current box in close-up' : 'Return to the whole sheet'
    for (const chart of Object.values(charts)) chart.redraw()
  }

  function cancelStep() {
    clearTimeout(timer)
    cancelAnimationFrame(frame)
  }

  function resetPace() {
    pace = playbackPace(delay.valueAsNumber,limits[stride.value])
    deadline = performance.now() + pace.interval
  }

  function advance(now) {
    if (now + .5 < deadline) {
      frame = requestAnimationFrame(advance)
      return
    }
    // Keep phase across worker round trips. A missed deadline (for
    // example while loading another sheet) never causes a burst of ticks.
    deadline += pace.interval
    if (deadline <= now) deadline = now + pace.interval
    send({type:'step', level:stride.value, count:pace.nextCount()}, true)
  }

  function playback(enabled) {
    cancelStep()
    playing = enabled
    if (playing) resetPace()
    info.setAttribute('aria-live', playing ? 'off' : 'polite')
    slow.setAttribute('aria-pressed', enabled)
    slow.querySelector('span').textContent = enabled ? 'Pause' : 'Slow speed'
    slow.querySelector('path').setAttribute('d', enabled ? 'M8 4v16M16 4v16' : 'm5 4 14 8-14 8z')
    slow.title = enabled ? 'Pause (Space)' : 'Advance automatically'
    step.disabled = enabled || !snapshot.settings.power
    onPlayback(enabled)
  }

  async function showState(command) {
    cancelStep()
    const render = ++revision
    const {flow, ticks, settings} = snapshot
    if (!flow) {
      for (const chart of Object.values(charts)) chart.clear()
      return
    }
    const level = stride.value
    for (const b of levels) {
      const active = String(b.dataset.level === level)
      if (b.ariaPressed !== active) b.setAttribute('aria-pressed', active)
      const label = address(flow[b.dataset.level])
      if (b.firstElementChild.textContent !== label) b.firstElementChild.textContent = label
    }
    const ready = settings.power && !flow.key
    if (poll.dataset.ready !== String(ready)) {
      poll.dataset.ready = ready
      poll.title = ready ? 'Ready for a key' : flow.key ? 'Processing '+flow.key : 'Power off'
      poll.setAttribute('aria-label','Key Polling, '+poll.title)
    }
    clocks.textContent = (flow.key ? 'Key '+flow.key+' · ' : '· ')+ticks.toLocaleString()+' clocks'
    info.title = level === 'main'
      ? [flow.test, ...flow.signals].join(' ') : flow.lines.join(' ')
    step.disabled = playing || !settings.power
    slow.disabled = !settings.power
    finish.disabled = !flow.active
    const finishCaption = flow.key ? 'Finish key' : 'Run to poll'
    if (finish.textContent !== finishCaption) finish.textContent = finishCaption
    try {
      index ??= Promise.all([loadData('positions'),loadData('navigation')])
      const [positions,{routes,captions}] = await index
      if (render !== revision) return
      const sheet = positions[flow.main][0]
      if (caption.dataset.sheet !== String(sheet)) {
        caption.dataset.sheet = sheet
        caption.textContent = 'Main ROM · '+two(sheet)+' · '+captions[sheet]
      }
      const stepped = command?.type === 'step' && !snapshot.message
      await Promise.all(Object.entries(charts).map(([name, chart]) => {
        if (!wide.matches && name !== level) return chart.clear()
        // A main box stays latched through all the internal rope clocks.
        const trail = stepped ? (flow.edges ?? flow.trail)?.[name] : null
        const advances = trail ? trail.length : stepped &&
          (name === 'main' ? flow.control === '00' : command.level === 'control')
        return chart.focus(flow[name], name === level, positions, routes,
                           advances ? (playing ? pace.interval : Infinity) : 0,
                           name === 'main' ? flow.branch : 0, trail)
      }))
    } catch (error) {
      if (render !== revision) return
      console.error(error)
      index = null
      clocks.textContent = 'Drawing unavailable. Step again to retry.'
      playback(false)
      return
    }
    // Keep just one request in flight. Each batch loads only the sheets
    // needed to show its final state, including when several pages changed.
    if (playing && render === revision) {
      const wait = deadline - performance.now() - 20
      const queue = () => { frame = requestAnimationFrame(advance) }
      if (wait > 0) timer = setTimeout(queue, wait)
      else queue()
    }
  }

  toggle.onclick = () => {
    if (playing) playback(false)
    toggle.disabled = true
    send({type:'debug', enabled:panel.hidden})
  }
  stride.onchange = () => {
    stride.blur()
    readDelay()
    if (playing) resetPace()
    showState()
  }
  function readDelay() {
    const ms = delayMs(delay.valueAsNumber,limits[stride.value])
    const label = describeDelay(ms)
    const rate = +(1000/ms).toFixed(2)
    $('#delay-value').textContent = label
    delay.title = label+' · '+rate+' steps per second'
    if (delay.valueAsNumber === 0) delay.title += ' · '+limits[stride.value]+' steps per frame'
    delay.setAttribute('aria-valuetext',delay.title)
  }
  delay.oninput = () => {
    readDelay()
    if (playing) {
      resetPace()
      showState()
    }
  }
  wide.addEventListener('change', () => {
    if (!panel.hidden) showState()
  })
  for (const button of levels) {
    button.onclick = () => {
      stride.value = button.dataset.level
      stride.onchange()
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
        (event.target !== toggle && event.target.closest('a, button, select')) ||
        event.ctrlKey || event.altKey || event.metaKey) return
    event.preventDefault()
    if (!event.repeat) (playing ? slow : step).click()
  })

  return (data,command) => {
    if (data.limits) limits = data.limits
    snapshot = data
    const enabled = Boolean(data.flow)
    if (playing && (!enabled || !data.settings.power || (data.message && !data.busy))) playback(false)
    toggle.disabled = !enabled && !data.settings.power
    if (!enabled && panel.hidden) return
    if (enabled === panel.hidden) {
      panel.hidden = !enabled
      document.body.toggleAttribute('data-stepping', enabled)
      toggle.setAttribute('aria-pressed', enabled)
      if (enabled) {
        stride.value = 'control'
        delay.value = DEFAULT
        readDelay()
        playback(data.settings.power && !data.message)
      }
      window.dispatchEvent(new Event('resize'))
    }
    if (!data.busy) showRegisters(data)
    showState(command)
  }
}
