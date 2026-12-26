// Coordinates are in the same 4400 × 2981 plane as the measured boxes.
export const sheetWidth = 4400, sheetHeight = 2981
const middle = [sheetWidth/2, sheetHeight/2]
const centre = box => [box[1], box[2]]
const distance = (a,b) => Math.hypot(b[0]-a[0], b[1]-a[1])
const mix = (a,b,t) => [a[0]+t*(b[0]-a[0]), a[1]+t*(b[1]-a[1])]

// A break in the ink (including a sheet change) has separate outbound
// and inbound legs. Never invent a diagonal through unrelated boxes.
export function legs(routes, from, to) {
  const edge = from.key+'>'+to.key
  const branch = to.branch ? routes[edge+':'+to.branch] ?? routes[edge+':1'] : undefined
  const path = branch ?? routes[edge] ?? routes[from.key+'>*'] ?? [null]
  const cut = path.indexOf(null)
  if (cut < 0 && from.sheet === to.sheet) return [[centre(from.box), ...path, centre(to.box)]]
  const exit = cut < 0 ? path : path.slice(0,cut)
  const entry = cut >= 0 && cut+1 < path.length ? path.slice(cut+1)
    : routes[from.key+'>>'+to.key] ?? routes['*>'+to.key] ?? []
  return [[centre(from.box), ...exit], [...entry, centre(to.box)]]
}

// Round each turn within a few drawing units. Keep the measured bend
// points on long paths, even where a short bridge crosses another wire.
function curve(points) {
  const samples = [points[0]], lengths = [0]
  let length = 0
  function add(point) {
    const d = distance(samples.at(-1),point)
    if (!d) return
    samples.push(point)
    lengths.push(length += d)
  }
  for (let i=1; i<points.length-1; i++) {
    const a = points[i-1], b = points[i], c = points[i+1]
    const before = distance(a,b), after = distance(b,c)
    const radius = Math.min(8, before/3, after/3)
    if (!radius) { add(b); continue }
    const start = mix(b,a,radius/before), end = mix(b,c,radius/after)
    add(start)
    for (let j=1; j<=4; j++) {
      const t = j/4
      add(mix(mix(start,b,t),mix(b,end,t),t))
    }
  }
  add(points.at(-1))
  function at(s) {
    if (!s || !length) return samples[0]
    let i = 1
    while (i < lengths.length-1 && lengths[i] < s) i++
    return mix(samples[i-1],samples[i],(s-lengths[i-1])/(lengths[i]-lengths[i-1]))
  }
  return {at, length, lengths}
}

const translate = (x,y) => 'translate3d('+x+'px,'+y+'px,0)'
function pose([x,y], [cx,cy], scale) {
  return {
    image: translate(-cx*scale,-cy*scale),
    marker: translate((x-cx)*scale,(y-cy)*scale)+' translate(-50%,-50%)'
  }
}

export function resting(box, scale, fixed) {
  const padding = fixed ? 2 : 10
  const {image,marker} = pose(centre(box),fixed ? middle : centre(box),scale)
  return {image, marker: {transform:marker, width:(box[3]*scale+padding)+'px', height:(box[4]*scale+padding)+'px'}}
}

const ease = 'cubic-bezier(.42,0,.2,1)'

// Synchronize the camera and the marker on the same timeline. The sheet is
// stationary at full size. In close-up the camera trails the moving point
// a little and catches up as the ball brakes at the end of the line.
export function journey(paths, from, to, scale, fixed, budget) {
  const roads = paths.map(curve)
  const broken = roads.length > 1
  const length = roads.reduce((sum,r) => sum+r.length, 0)
  const duration = Math.min(budget*.94, 345 + 14*Math.sqrt(length) + (broken ? 110 : 0), 1150)
  const phase = Math.min(.24, 132/duration)
  const gap = broken ? .14 : 0
  const travel = 1-2*phase-gap
  const share = broken ? (roads[0].length+80)/(length+160) : 1
  const split = phase + share*travel
  const start = resting(from,scale,fixed), end = resting(to,scale,fixed)
  const size = fixed ? '7px' : '12px'
  const ball = {width:size, height:size, borderRadius:'50%', backgroundColor:'#00acc5',
                boxShadow:'0 0 0 4px #fff, 0 0 10px 5px #00658055'}
  const marker = [{offset:0, ...start.marker, opacity:1, easing:ease}]
  const cameras = []
  for (const [i,road] of roads.entries()) {
    const begin = i ? split+gap : phase
    const finish = i ? 1-phase : split
    const camera = []
    // Invert the cosine acceleration curve at each measured distance.
    // Supplement long straight runs to keep acceleration smooth there too.
    const times = new Set([0,1])
    if (road.length) {
      for (const d of road.lengths) times.add(Math.acos(1-2*d/road.length)/Math.PI)
      for (let n=1; n<32; n++) times.add(n/32)
    }
    for (const t of [...times].sort((a,b) => a-b)) {
      const offset = begin + t*(finish-begin)
      const d = (.5-.5*Math.cos(Math.PI*t))*road.length
      const lag = Math.sin(Math.PI*d/(road.length || 1))*Math.min(road.length*.21, 46/scale)
      const {image,marker:transform} = pose(road.at(d), fixed ? middle : road.at(d-lag), scale)
      const frame = {offset,transform}
      if (t === 0 || t === 1) Object.assign(frame,ball)
      if (t === 1 && i === roads.length-1) frame.easing = ease
      if (t === 0 && i) marker.push({offset:begin-gap*.25,transform,opacity:0})
      marker.push(frame)
      if (t === 1 && i === 0 && broken) marker.push({offset:split+gap*.25,transform,opacity:0})
      if (t === 0 || t === 1) frame.opacity = 1
      if (!fixed) camera.push({offset,transform:image})
    }
    cameras.push(camera)
  }
  marker.push({offset:1, ...end.marker, opacity:1})
  if (!fixed) {
    cameras[0].unshift({offset:0,transform:start.image})
    cameras.at(-1).push({offset:1,transform:end.image})
  }
  return {marker, cameras, duration, split, gap}
}

// Draw all the connectors traversed on the final sheet as one SVG path.
// At a sheet boundary only one side of the break belongs to that sheet.
export function framePaths(routes, positions, from, trail, sheet = positions[trail.at(-1)[0]][0]) {
  const paths = []
  for (const edge of trail) {
    // Large batches send each distinct directed edge once. After a loop,
    // the previous edge's destination may no longer be the next source.
    if (edge.length === 3) {
      const key = edge[0], box = positions[key]
      from = {key,box,sheet:box[0]}
    }
    const key = edge.at(-2), branch = edge.at(-1)
    const box = positions[key]
    const to = {key,branch,box,sheet:box[0]}
    if (from.sheet === sheet || to.sheet === sheet) {
      const parts = legs(routes,from,to)
      if (from.sheet === to.sheet) paths.push(...parts)
      else paths.push(from.sheet === sheet ? parts[0] : parts[1])
    }
    from = to
  }
  return paths
}

// Keep the path in sheet coordinates. Even a whole batch of transitions
// needs only one transform and one stroke on each visible drawing.
export function trace(cloud, paths, scale, fixed, duration, box) {
  const [cx,cy] = fixed ? middle : centre(box)
  const ns = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(ns,'svg')
  svg.classList.add('trace')
  const line = document.createElementNS(ns,'path')
  line.setAttribute('d',paths.map(path => 'M'+path.join(' L')).join(' '))
  line.setAttribute('transform','scale('+scale+') translate('+(-cx)+' '+(-cy)+')')
  line.setAttribute('vector-effect','non-scaling-stroke')
  svg.append(line)
  cloud.querySelector('.focus').before(svg)
  const timer = setTimeout(() => svg.remove(), duration+16)
  return () => { clearTimeout(timer); svg.remove() }
}

export function animateStep(highlight, routes, from, to, scale, fixed, budget) {
  const paths = legs(routes,from,to)
  const change = from.image !== to.image
  if (budget < 40) return trace(highlight.parentNode, change ? paths.slice(1) : paths, scale, fixed, budget,to.box)
  const {marker,cameras,duration,split,gap} = journey(paths,from.box,to.box,scale,fixed,budget)
  const effects = [highlight.animate(marker,duration)]
  if (change) {
    to.image.before(from.image)
    // Hold both cameras at the print connectors during the dissolve.
    if (!fixed) {
      const [exit,entry] = cameras
      exit.push({...exit.at(-1),offset:1})
      entry.unshift({...entry[0],offset:0})
      effects.push(from.image.animate(exit,duration), to.image.animate(entry,duration))
    }
    const fade = [{opacity:1,offset:split}, {opacity:0,offset:split+gap}, {opacity:0,offset:1}]
    effects.push(from.image.animate(fade,{duration,fill:'forwards'}))
    effects.push(to.image.animate([{opacity:0,offset:0},{opacity:0,offset:split},{opacity:1,offset:split+gap}],duration))
  } else if (!fixed) {
    const [exit,entry] = cameras
    // Noncontiguous portions of one sheet switch cameras while invisible.
    if (entry) {
      const mid = split + gap/2
      exit.at(-1).opacity = 1
      entry[0].opacity = 1
      exit.push({...exit.at(-1),offset:mid,opacity:0}, {...entry[0],offset:mid,opacity:0})
      exit.push(...entry)
    }
    effects.push(to.image.animate(exit,duration))
  }
  function stop() {
    for (const effect of effects) effect.cancel()
    if (change) from.image.remove()
  }
  effects[0].onfinish = stop
  return stop
}
