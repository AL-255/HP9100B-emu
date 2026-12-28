import {keyDownSeconds, keyUpSeconds} from './machine.js'

const clips = ['transformer','key-down','key-down-alt','key-up','toggle-on','toggle-off','detent']

// Both viewers use the same WAVs. The single-file build embeds data URLs.
async function load(context,name) {
  const url = typeof EMBEDDED_SOUNDS === 'undefined' ? './sounds/'+name+'.wav' : EMBEDDED_SOUNDS[name]
  const response = await fetch(url)
  if (!response.ok) throw new Error('Missing sound '+name)
  return context.decodeAudioData(await response.arrayBuffer())
}

export function connectAudio(model,button) {
  let context
  try {
    context = new AudioContext({latencyHint:'interactive'})
  } catch {
    button.hidden = true
    return
  }
  const player = createPlayer(model,context)
  let muted = false
  const update = () => player(!muted && !document.hidden)
  button.onclick = () => {
    muted = !muted
    button.setAttribute('aria-pressed',muted)
    button.title = muted ? 'Unmute sound' : 'Mute sound'
    update()
  }
  document.addEventListener('visibilitychange',update)
  // Browsers can suspend autoplay until a mouse press, touch release
  // or keystroke. Keep the clips ready for that first interaction.
  function resume(event) {
    if (!muted && !document.hidden && context.state !== 'running' && !button.contains(event.target)) {
      context.resume().catch(() => {})
    }
  }
  for (const type of ['pointerdown','pointerup','keydown']) document.addEventListener(type,resume,true)
  update()
}

function createPlayer(model,context) {
  // Limit overlapping keys during fast typing.
  const limiter = context.createDynamicsCompressor()
  limiter.threshold.value = -6
  limiter.knee.value = 3
  limiter.attack.value = .001
  limiter.release.value = .08
  const volume = context.createGain()
  volume.gain.value = 0
  limiter.connect(volume).connect(context.destination)

  // Six complete mains cycles. Only the transformer follows power.
  const hum = context.createGain()
  hum.gain.value = 0
  hum.connect(limiter)
  let powered
  function power() {
    if (powered === model.settings.power) return
    powered = model.settings.power
    hum.gain.setTargetAtTime(powered ? 1 : 0,context.currentTime,powered ? .045 : .01)
  }
  model.addEventListener('display',power)
  const samples = new Map()
  for (const name of clips) {
    load(context,name).then(buffer => {
      if (name !== 'transformer') {
        samples.set(name,buffer)
        return
      }
      const source = context.createBufferSource()
      source.buffer = buffer
      source.loop = true
      source.connect(hum)
      source.start()
      power()
    }).catch(() => {}) // A missing clip must not disable the other controls.
  }

  function strike(name,when,rate=1) {
    if (!samples.has(name)) return
    const source = context.createBufferSource()
    source.buffer = samples.get(name)
    source.playbackRate.value = rate
    source.connect(limiter)
    source.start(when)
    return source
  }

  const keys = new Map()
  let enabled, alternate = false, suspendTimer
  model.addEventListener('press',({id}) => {
    if (!enabled) return
    const now = context.currentTime
    const prior = keys.get(id)
    if (prior?.up && now < prior.when) prior.up.stop()
    const rate = .97 + Math.random()*.06
    alternate = !alternate
    if (strike(alternate ? 'key-down' : 'key-down-alt',now,rate)) {
      keys.set(id,{bottom:now+keyDownSeconds,rate})
    }
  })
  model.addEventListener('release',({id}) => {
    const key = keys.get(id)
    if (!key) return
    // Schedule on the audio clock even if a slow GPU skips frames. The
    // return sample has 6 ms of travel before the key hits the top stop.
    key.when = Math.max(key.bottom,context.currentTime)+keyUpSeconds-.006
    key.up = strike('key-up',key.when,key.rate)
    if (!key.up) keys.delete(id)
    else key.up.onended = () => {
      if (keys.get(id) === key) keys.delete(id)
    }
  })
  model.addEventListener('change',({id,value}) => {
    if (enabled && model.controls.get(id).part.userData.kind === 'switch') {
      strike(value ? 'toggle-on' : 'toggle-off',context.currentTime)
    }
  })
  // A fast drag can cross several detents between pointer events. Space
  // out those clicks but never queue a long rattle after the wheel stops.
  let nextClick = 0
  model.addEventListener('detent',({count}) => {
    if (!enabled) return
    const now = context.currentTime
    nextClick = Math.max(nextClick,now)
    for (let i=0; i<count && nextClick<now+.12; i++) {
      strike('detent',nextClick,.97+Math.random()*.06)
      nextClick += .012
    }
  })

  return function setEnabled(on) {
    enabled = on
    clearTimeout(suspendTimer)
    volume.gain.setTargetAtTime(on ? .65 : 0,context.currentTime,.006)
    if (on) context.resume().catch(() => {})
    else {
      keys.clear()
      // Drain short one-shots before suspending to avoid replay on unmute.
      suspendTimer = setTimeout(() => context.suspend().catch(() => {}),250)
    }
  }
}
