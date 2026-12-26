import {address, chart} from './sheet-view.js'
import {compile} from './wasm.js'
import {showRegisters} from './registers.js'
import {DEFAULT, delayMs, describeDelay, playbackPace} from './pace.js'

const $ = selector => document.querySelector(selector)
const two = number => String(number).padStart(2, '0')
const wide = matchMedia('(min-width: 960px)')
const delay = $('#delay')
const local = $('#local-view')
const panel = $('#stepper')
const caption = $('#main-caption')
const loadData = name => fetch('./charts/'+name+'.json').then(result => result.json())
let index

export function connectFlow(send, onPlayback) {
  const toggle = $('#debug')
  const step = $('#next')
  const slow = $('#slow')
  const finish = $('#finish')
  const stride = $('#stride')
  const charts = {main:chart('main',panel), control:chart('control',panel)}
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
      index ??= Promise.all([compile('renderer'),loadData('captions')])
      const [module,captions] = await index
      if (render !== revision) return
      const sheet = charts[level].pageNumber(module,flow.main)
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
        return chart.focus(module, flow[name], name === level,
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
