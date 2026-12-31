// Stroke centres on a 256 px key texture, measured from the dish centre.
// The numerals have round bowls, a hooked 1, an open 4 and a curved 7.
const numerals = [
  'M0 -37C-37 -37 -37 37 0 37S37 -37 0 -37Z',
  'M-20 -19Q4 -19 6 -36V36',
  'M-25 -15C-25 -46 26 -45 25 -16C24 6 -22 9 -25 35H26',
  'M-24 -20C-20 -46 24 -41 23 -18Q23 -2 1 -2C35 -4 35 37 0 37Q-24 37 -26 16',
  'M15 36V-36L-28 13H28',
  'M24 -35H-17L-22 -2C-9 -17 26 -14 26 12C26 43 -18 45 -25 23',
  'M23 -23C17 -46 -28 -45 -27 5C-26 48 26 46 26 12C26 -17 -14 -18 -26 6',
  'M-25 -35H25Q-10 1 -11 36',
  'M0 -3C-31 -3 -31 -37 0 -37S31 -3 0 -3C-37 -3 -37 37 0 37S37 -3 0 -3Z',
  'M-23 23C-17 46 28 45 27 -5C26 -48 -26 -46 -26 -12C-26 17 14 18 26 -6'
]

const registers = {
  a: 'M-20 -27H20V27H-20V0H20',
  b: 'M-20 -44V44H20V-9H-20',
  c: 'M20 -27H-20V27H20',
  d: 'M20 -44V44H-20V-9H20',
  e: 'M20 27H-20V-27H20V0H-20',
  f: 'M20 -44H-8V44M-26 -8H11'
}

const symbols = {
  '+':'M-38 0H38M0 -38V38',
  '-':'M-39 0H39',
  '*':'M-29 -29L29 29M-29 29L29 -29',
  '/':'M-39 0H39',
  UP:'M0 45V-45M-25 -8L0 -45L25 -8',
  DOWN:'M0 -45V45M-25 8L0 45L25 8',
  PI:'M-38 -18Q-31 -26 -20 -26H27L38 -31M-9 -26L-33 29M20 -26L1 29'
}

export function keyLegend(ctx,id,text) {
  ctx.translate(128,128)
  ctx.textAlign = 'center'
  ctx.strokeStyle = ctx.fillStyle
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  function stroke(path,width) {
    ctx.lineWidth = width
    ctx.stroke(new Path2D(path))
  }
  function dot(y,r) {
    ctx.beginPath()
    ctx.arc(0,y,r,0,2*Math.PI)
    ctx.fill()
  }
  if (/^[0-9]$/.test(id)) return stroke(numerals[Number(id)],9)
  if (Object.hasOwn(registers,id)) {
    ctx.transform(1,0,-.29,1,0,0)
    ctx.lineCap = 'square'
    return stroke(registers[id],7)
  }
  if (id === 'DEC') return dot(0,12)
  if (Object.hasOwn(symbols,id)) {
    if (id === '/') {
      dot(-34,8)
      dot(34,8)
    }
    return stroke(symbols[id],id === 'UP' || id === 'DOWN' || id === 'PI' ? 8 : 11)
  }

  // Upright function names are paired with a slanted mathematical x or y.
  function variable(c,x,y,size=88) {
    ctx.font = 'bold italic '+size+'px "Times New Roman", serif'
    ctx.fillText(c,x,y+size*.22)
  }
  if (id === 'ABS') {
    stroke('M-56 -32V32M56 -32V32',8)
    return variable('y',0,-9,109)
  }
  if (id === 'EX') {
    variable('e',-15,6,116)
    return variable('x',44,-26,78)
  }
  if (id === 'SQRT') {
    stroke('M-59 2L-45 33L-37 -32H64',8)
    return variable('x',9,6,96)
  }
  if (text.endsWith(' x')) {
    ctx.font = 'bold 67px Arial, sans-serif'
    ctx.fillText(text.slice(0,-2),-35,21,103)
    return variable('x',text.length === 4 ? 43 : 60,4)
  }
  if (text.includes('→') || text.includes('←') || text.includes('⇄')) {
    const exchange = text.includes('⇄')
    variable(text[0],-65,text[0] === 'y' ? -7 : 0,103)
    if (id === 'XY') variable('y',67,-7,103)
    else {
      ctx.font = 'bold 49px Arial, sans-serif'
      ctx.fillText('(  )',65,16)
    }
    if (text.includes('←')) ctx.scale(-1,1)
    return stroke(exchange
      ? 'M-25 -17H22L10 -29M25 17H-22L-10 29'
      : 'M-27 0H24M6 -15L24 0L6 15',7)
  }

  const lines = text.split('\n')
  for (const [i,line] of lines.entries()) {
    const y = lines.length === 1 ? 0 : i === 0 ? -32 : 32
    if (line === '▼') ctx.fill(new Path2D('M-19 21H19L0 49Z'))
    else if (line === 'x') variable('x',0,y,99)
    else if (/^x[<=>]y$/.test(line)) {
      variable('x',-61,y,82)
      variable('y',62,y-6,82)
      ctx.font = 'bold 70px Arial, sans-serif'
      ctx.fillText(line[1],0,y+24)
    } else if (line === '↑' || line === '↓') {
      ctx.save()
      ctx.translate(0,y)
      ctx.scale(.92,.77)
      stroke(symbols[line === '↑' ? 'UP' : 'DOWN'],9)
      ctx.restore()
    } else {
      const size = /[a-z]/.test(line) ? 63 : line.length === 1 ? 76 : 52
      ctx.font = 'bold '+size+'px Arial, sans-serif'
      ctx.fillText(line,0,y+size*.35,184)
    }
  }
  if (id === 'PRINT' || id === 'SUBRTN') ctx.fillRect(-82,-2,164,4)
}
