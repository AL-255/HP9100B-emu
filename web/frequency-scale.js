import {DECADE, describeFrequency} from './pace.js'

export function updateScale(frequency) {
  const scale = document.getElementById('frequency-scale')
  if (scale.dataset.max === frequency.max) return
  scale.dataset.max = frequency.max
  const max = Number(frequency.max)
  const ticks = []
  for (let position = 0; position < max; position += DECADE) {
    const tick = document.createElement('span')
    tick.dataset.position = position
    tick.style.left = 100*position/max+'%'
    // Keep the SI prefix visible when the Hz suffix is hidden on small screens.
    const label = describeFrequency(10 ** (position/DECADE))
    tick.title = 'Set '+label
    const unit = document.createElement('span')
    unit.className = 'unit'
    unit.textContent = 'Hz'
    tick.append(label.replace(' ','').slice(0,-2), unit)
    ticks.push(tick)
  }
  scale.replaceChildren(...ticks)
}
