import {address, chart} from './sheet-view.js'
import {compile} from './wasm.js'
import {showRegisters} from './registers.js'
import {updateScale} from './frequency-scale.js'
import {CLOCK_HZ, DECADE, DEFAULT, detent, maxPosition, frequencyAt, describeFrequency, playbackPace} from './pace.js'

const $ = selector => document.querySelector(selector)
const two = number => String(number).padStart(2, '0')
const wide = matchMedia('(min-width: 960px)')
const frequency = $('#frequency')
const unlimited = $('#unlimited')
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
  let preferred = DEFAULT, hz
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
    pace = playbackPace(hz)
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
    const level = stride.value
    const fast = unlimited.checked
    const command = {type:'step', level, count:fast ? limits[level] : pace.nextCount()}
    // A main instruction can use many control clocks. Stop at the last
    // complete instruction that fits this frame's physical clock budget.
    if (!fast && level === 'main') command.tickBudget = pace.tickBudget
    send(command, true)
  }

  function playback(enabled) {
    cancelStep()
    playing = enabled
    if (playing) resetPace()
    info.setAttribute('aria-live', playing ? 'off' : 'polite')
    slow.setAttribute('aria-pressed', enabled)
    slow.querySelector('span').textContent = enabled ? 'Pause' : 'Slow speed'
    slow.querySelector('path').setAttribute('d', enabled ? 'M8 4v16M16 4v16' : 'm5 4 14 8-14 8z')
    slow.title = enabled ? 'Pause playback' : 'Advance automatically'
    step.disabled = enabled || !snapshot.settings.power
    onPlayback(enabled)
  }

  async function showState(command) {
    cancelStep()
    const render = ++revision
    const {flow, ticks, settings, running} = snapshot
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
    step.disabled = playing || running || !settings.power
    slow.disabled = running || !settings.power
    finish.disabled = !flow.active || !settings.power
    const finishCaption = running ? 'Pause' : flow.key ? 'Finish key' : 'Run to poll'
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
    if (playing && !running && settings.power && render === revision) {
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
    setFrequency()
    if (playing) resetPace()
    showState()
  }
  function setFrequency() {
    const limit = limits[stride.value]
    frequency.max = maxPosition(limit)
    frequency.value = Math.min(preferred,frequency.max)
    frequency.disabled = unlimited.checked
    updateScale(frequency)
    if (unlimited.checked) {
      hz = CLOCK_HZ
      $('#frequency-value').textContent = 'Unlimited'
      frequency.title = 'Uncheck Unlimited to set a frequency'
      frequency.setAttribute('aria-valuetext','Unlimited')
      return
    }
    hz = frequencyAt(frequency.valueAsNumber,limit)
    const label = describeFrequency(hz)
    const main = stride.value === 'main'
    const unit = main ? 'Main ROM instruction' : 'control clock'
    $('#frequency-value').textContent = label
    frequency.title = label+' · '+Number(hz.toFixed(2))+' '+unit+(hz === 1 ? '' : 's')+' per second'
    if (hz === CLOCK_HZ) {
      frequency.title = label+' · HP 9100B clock limit · 840 ns per control clock'
    } else if (frequency.value === frequency.max) {
      frequency.title += ' · '+limit+' steps per frame'
    }
    if (main) frequency.title += ' · Whole instructions within the control clock limit'
    frequency.setAttribute('aria-valuetext',frequency.title)
  }
  unlimited.addEventListener('change',() => {
    if (panel.hidden) return
    setFrequency()
    if (playing) {
      resetPace()
      showState()
    }
  })
  // Detents apply to pointer drags. Arrow keys retain single-tick
  // precision and Page Up / Down jump directly between marked rates.
  let dragging = false
  function selectMark(position) {
    dragging = false
    frequency.value = position
    frequency.dispatchEvent(new Event('input',{bubbles:true}))
  }
  $('#frequency-scale').onclick = event => {
    const mark = event.target.closest('[data-position]')
    if (!mark || frequency.disabled) return
    event.preventDefault()
    selectMark(mark.dataset.position)
    frequency.focus({preventScroll:true})
  }
  frequency.onpointerdown = () => { dragging = true }
  frequency.onpointercancel = frequency.onchange = frequency.onlostpointercapture = () => { dragging = false }
  frequency.onkeydown = event => {
    dragging = false
    if (event.key !== 'PageUp' && event.key !== 'PageDown') return
    event.preventDefault()
    const position = frequency.valueAsNumber/DECADE
    const step = event.key === 'PageUp' ? Math.floor(position)+1 : Math.ceil(position)-1
    selectMark(step*DECADE)
  }
  frequency.oninput = () => {
    if (dragging) frequency.value = detent(frequency.valueAsNumber,Number(frequency.max),frequency.clientWidth)
    // Preserve the chosen frequency across ROM changes, or follow the
    // calibrated maximum of each ROM when pinned to the right edge.
    preferred = frequency.value === frequency.max ? Infinity : frequency.valueAsNumber
    setFrequency()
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
    send(snapshot.running ? {type:'debug',enabled:true} : {type:'finish'})
  }
  addEventListener('keydown', event => {
    if (event.code !== 'Space' || panel.hidden || $('#help').open ||
        (event.target !== toggle && event.target.closest('a, button, select, input[type=checkbox]')) ||
        event.ctrlKey || event.altKey || event.metaKey) return
    event.preventDefault()
    if (!playing && !event.repeat) step.click()
  })

  return (data,command) => {
    if (data.limits) limits = data.limits
    const powerRestored = data.settings.power && !snapshot?.settings.power
    snapshot = data
    const enabled = Boolean(data.flow)
    // Calculator input and firmware notices never change the user's run
    // selection. Power interrupts the clocks, but preserves that selection.
    if (playing && !enabled) playback(false)
    else if (playing && powerRestored) resetPace()
    toggle.disabled = !enabled && !data.settings.power
    if (!enabled && panel.hidden) return
    if (enabled === panel.hidden) {
      panel.hidden = !enabled
      document.body.toggleAttribute('data-stepping', enabled)
      toggle.setAttribute('aria-pressed', enabled)
      if (enabled) {
        stride.value = 'control'
        preferred = DEFAULT
        setFrequency()
        playback(data.settings.power)
      }
      window.dispatchEvent(new Event('resize'))
    }
    if (!data.busy) showRegisters(data)
    showState(command)
  }
}
