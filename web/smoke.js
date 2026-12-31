import assert from 'node:assert/strict'
import {once} from 'node:events'
import {readFile} from 'node:fs/promises'
import {createServer} from 'node:http'
import {extname} from 'node:path'
import {chromium} from 'playwright'

const dist = new URL('./dist/', import.meta.url)
const prefix = '/HP9100B-emu/'
const mime = {
  '.html': 'text/html', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm',
  '.json': 'application/json', '.bin': 'application/octet-stream', '.woff2': 'font/woff2',
  '.wav': 'audio/wav'
}

// Serving below the repository path catches accidental root-relative asset URLs.
const server = createServer(async (request, response) => {
  const path = new URL(request.url, 'http://localhost').pathname
  const file = path.slice(prefix.length) || 'index.html'
  if (!path.startsWith(prefix) || !/^[\w.-]+(\/[\w.-]+)*$/.test(file)) {
    return response.writeHead(404).end()
  }
  try {
    const data = await readFile(new URL(file, dist))
    response.writeHead(200, {'Content-Type': mime[extname(file)]}).end(data)
  } catch {
    response.writeHead(404).end()
  }
})

let browser
try {
  let url = process.env.SITE_URL
  if (!url) {
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    url = `http://127.0.0.1:${server.address().port}${prefix}`
  }
  browser = await chromium.launch({channel: process.env.PLAYWRIGHT_CHANNEL,
    args: ['--enable-unsafe-swiftshader','--autoplay-policy=document-user-activation-required']})
  // Exercise the narrow desktop layout in software-rendered CI and the
  // larger one when checking the deployment. Both show the two ROMs.
  const desktop = process.env.CI ? {width: 1000, height: 600} : {width: 1280, height: 720}
  const page = await browser.newPage({viewport: desktop, hasTouch: true, reducedMotion: 'reduce', colorScheme:'light'})
  const failures = []
  page.on('pageerror', error => failures.push(error.message))
  page.on('console', entry => {
    if (entry.type() === 'error') failures.push(entry.text())
  })
  // Observe decoded sounds even when the CI runner has no audio device.
  await page.addInitScript(() => {
    // A browser may decline eviction protection while allowing local saves.
    navigator.storage.persisted = async () => false
    navigator.storage.persist = async () => { window.requestedStorage = true; return false }
    window.sounds = {loops:0,hits:0}
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function(...args) {
      start.apply(this,args)
      window.soundContext = this.context
      if (this.buffer?.length) window.sounds[this.loop ? 'loops' : 'hits']++
    }
  })
  assert.ok((await page.goto(url)).ok(), 'Failed to load the emulator')
  await page.locator('body[data-ready]').waitFor({state: 'attached', timeout: 90000})
  assert.equal(await page.locator('body').getAttribute('data-interface'), 'model')
  assert.ok(await page.locator('#notice').isHidden())
  const lighting = await page.evaluate(async () => {
    const {model} = await import('./viewer.js')
    const gl = document.querySelector('#machine').getContext('webgl2')
    const {antialias,stencil} = gl.getContextAttributes()
    const tabletop = model.parent.children.some(part => part.material?.isShadowMaterial)
    const paint = model.getObjectByName('Enamel casting').children.filter(
      part => part.material?.name === 'Painted cast aluminium')
    const continuous = paint.length > 0 && paint.every(part => part.receiveShadow)
    return {antialias,stencil,tabletop,continuous}
  })
  assert.ok(lighting.antialias)
  assert.equal(lighting.tabletop,lighting.stencil)
  assert.ok(lighting.continuous)
  const theme = page.getByRole('combobox',{name:'Theme'})
  const studio = () => page.evaluate(async () => {
    const {model} = await import('./viewer.js')
    const key = model.parent.children.find(part => part.isDirectionalLight && part.castShadow)
    const shade = model.parent.children.find(part => part.material?.isShadowMaterial)
    return {background:getComputedStyle(document.body).backgroundImage,
      angle:key.position.x/key.position.y, opacity:shade?.material.opacity}
  })
  assert.equal(await theme.inputValue(),'system')
  const light = await studio()
  await page.emulateMedia({colorScheme:'dark'})
  await page.waitForSelector('html[data-theme=dark]')
  const dark = await studio()
  assert.notEqual(dark.background,light.background)
  assert.ok(dark.angle > light.angle)
  if (lighting.stencil) assert.ok(dark.opacity > light.opacity)
  await page.emulateMedia({colorScheme:'light'})
  await page.waitForSelector('html[data-theme=light]')
  assert.deepEqual(await studio(),light)
  assert.ok(await page.evaluate(async () => (await document.fonts.load('30px Michroma')).length))
  assert.equal(await page.locator('h1').evaluate(el => getComputedStyle(el).fontSize),'30px')
  assert.equal(await page.locator('.credit').getByText('GitHub').getAttribute('href'), 'https://github.com/AL-255/HP9100B-emu')
  assert.ok(await page.evaluate(() => window.requestedStorage))

  assert.equal(await page.locator('#panel, #panel-view, #switcher, header img').count(), 0)
  // Project control surfaces into the default Overview camera. Use real
  // pointer input to exercise picking and key travel at the chosen angle.
  const rows = () => page.evaluate(async () => (await import('./viewer.js')).model.rows)
  const idle = () => page.waitForFunction(() => document.querySelector('#status').textContent !== 'Running')
  const controlPoint = async (id,offset=0) => {
    return page.evaluate(async ([id,offset]) => {
      const {model,camera} = await import('./viewer.js')
      const {part} = model.controls.get(id)
      const point = part.position.clone()
      if (id === 'digits') {
        point.y += offset
        point.z += 22 // Top of the wheel, independent of rotation.
        part.parent.localToWorld(point)
      } else {
        const cardKey = id === 'RECORD' || id === 'ENTER'
        part.localToWorld(point.set(0,0,part.userData.kind === 'switch' ? 9 : cardKey ? 3.5 : 10.5))
      }
      point.project(camera)
      const bounds = document.querySelector('#machine').getBoundingClientRect()
      return [bounds.left + (1 + point.x) * bounds.width/2, bounds.top + (1 - point.y) * bounds.height/2]
    }, [id,offset])
  }
  const clickControl = async id => page.touchscreen.tap(...await controlPoint(id))
  const mute = page.locator('#mute')
  assert.equal(await mute.getAttribute('aria-pressed'),'false')
  assert.equal(await mute.getAttribute('title'),'Mute sound')
  await page.waitForFunction(() => sounds.loops === 1)
  await page.waitForLoadState('networkidle')
  assert.deepEqual(await page.evaluate(() => sounds),{loops:1,hits:0})
  // Check the visible amber lamp beside the CRT, independently of the
  // status in the page header. Read the WebGL frame before compositing.
  const lampLit = () => page.evaluate(async () => {
    const {model,camera} = await import('./viewer.js')
    const panel = model.getObjectByName('Indicator panel')
    const center = panel.localToWorld(panel.position.clone().set(-139,-2,2.5)).project(camera)
    const gl = document.querySelector('#machine').getContext('webgl2')
    const x = Math.floor((1+center.x)*gl.drawingBufferWidth/2)
    const y = Math.floor((1+center.y)*gl.drawingBufferHeight/2)
    const pixels = new Uint8Array(32*20*4)
    model.dispatchEvent({type:'display'})
    await new Promise(requestAnimationFrame)
    gl.readPixels(x-16,y-10,32,20,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
    let amber = 0
    for (let i=0;i<pixels.length;i+=4) {
      if (pixels[i]>200 && pixels[i+1]>95 && pixels[i+2]<150) amber++
    }
    return amber>8 && pixels[(10*32+16)*4]<180
  })
  for (const id of ['1','CHS','SQRT','CLRX']) {
    await clickControl(id)
    if (id === '1') await page.waitForFunction(() => soundContext.state === 'running')
    await idle()
    assert.equal(await lampLit(),id==='SQRT','Error lamp after '+id)
  }
  await page.waitForFunction(() => sounds.hits >= 8)
  assert.deepEqual(await page.evaluate(() => sounds),{loops:1,hits:8})
  await mute.click()
  assert.equal(await mute.getAttribute('aria-pressed'),'true')
  await page.waitForFunction(() => soundContext.state === 'suspended')
  for (const id of ['2','UP','3','+']) await clickControl(id)
  await idle()
  assert.equal((await rows())[1], '+5.  +00')
  assert.equal(await page.evaluate(() => sounds.hits),8)
  await mute.click()
  assert.equal(await mute.getAttribute('aria-pressed'),'false')
  await page.waitForFunction(() => soundContext.state === 'running')
  await clickControl('format')
  await clickControl('digits')
  await idle()
  assert.deepEqual(await rows(), ['+0.000', '+5.000', '+3.000'])
  await clickControl('power')
  await idle()
  assert.deepEqual(await rows(), ['', '', ''])
  await clickControl('power')
  await idle()
  assert.equal((await rows())[1], '+5.000')
  // One format switch, a wheel tap and both power throws.
  assert.deepEqual(await page.evaluate(() => sounds),{loops:1,hits:12})
  await page.locator('[data-view=keyboard]').click()
  assert.equal(await page.locator('[data-view=keyboard]').getAttribute('aria-pressed'), 'true')
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  // Project one digit's arc at the crown. The CRT follows the nearest
  // detent even while the shaft is between digits and the pointer is down.
  const [wx,wy] = await controlPoint('digits')
  const [nx,ny] = await controlPoint('digits',22*Math.PI/5)
  const pitch = Math.max(1,12/Math.hypot(nx-wx,ny-wy))
  const wheel = () => page.evaluate(async () => {
    const {model,camera} = await import('./viewer.js')
    const angle = model.controls.get('digits').part.rotation.x
    return {rotation:-angle*5/Math.PI,digits:model.settings.digits,y:model.rows[1],view:camera.matrixWorld.toArray(),hits:sounds.hits}
  })
  const {view,hits} = await wheel()
  let expectedHits = hits
  for (const [from,delta,to,cancel] of [[3,.35,3],[3,1.7,5],[5,-1.7,5,true],[5,-1.7,3]]) {
    await page.mouse.move(wx,wy)
    await page.mouse.down()
    if (delta > 1) {
      await page.mouse.move(wx+(nx-wx)*pitch,wy+(ny-wy)*pitch)
      await idle()
      assert.deepEqual(await rows(),['+0.0000','+5.0000','+3.0000'])
    }
    await page.mouse.move(wx+(nx-wx)*pitch*delta,wy+(ny-wy)*pitch*delta)
    await idle()
    const drag = await wheel()
    assert.ok(Math.abs(drag.rotation-from-delta) < .1, JSON.stringify(drag))
    const selected = Math.round(from+delta)
    assert.equal(drag.digits,selected)
    assert.deepEqual(await rows(),[0,5,3].map(n => '+'+n+'.'+'0'.repeat(selected)))
    assert.deepEqual(drag.view,view)
    expectedHits += Math.abs(Math.round(delta))
    assert.equal(drag.hits,expectedHits,'One click per detent during drag')
    if (cancel) await page.locator('#machine').dispatchEvent('pointercancel',{pointerId:1,pointerType:'mouse'})
    await page.mouse.up()
    await idle()
    const end = await wheel()
    assert.equal(end.hits,expectedHits,'No extra click on release or cancellation')
    assert.equal(end.digits,to)
    assert.ok(Math.abs(end.rotation-to) < 1e-6)
    assert.equal(end.y,'+5.'+'0'.repeat(to))
  }
  await page.keyboard.down('Shift')
  await page.mouse.click(wx,wy)
  await page.keyboard.up('Shift')
  await idle()
  assert.equal((await rows())[1],'+5.00')
  assert.equal((await wheel()).hits,expectedHits+1,'Shift-click')
  await page.mouse.wheel(0,-120)
  await page.waitForFunction(n => sounds.hits >= n,expectedHits+2)
  await idle()
  assert.equal((await wheel()).hits,expectedHits+2,'Scroll')
  assert.equal((await rows())[1],'+5.000')
  for (const key of ['format', 'CLR', '9', 'SQRT']) await clickControl(key)
  await idle()
  assert.match((await rows())[2], /^\+3\.000/)
  assert.equal(await lampLit(),false)
  for (const key of ['Escape', '4', 'Enter', '3', '+']) await page.keyboard.press(key)
  await idle()
  assert.equal((await rows())[1], '+7.  +00')
  // Read the rendered pixels. This also detects blank sheets, invisible
  // markers and regressions in RGBA ordering at the Wasm / canvas boundary.
  function inspectDrawing(canvas) {
    const {width, height} = canvas
    const {data} = canvas.getContext('2d').getImageData(0,0,width,height)
    let ink = 0, cyan = 0, x = 0, y = 0
    for (let i = 0; i < data.length; i+=4) {
      if (data[i+3] < 96) continue
      if (data[i] === data[i+2] && data[i] < 231) ++ink
      if (data[i+2]-data[i] > 75) {
        ++cyan
        x += i/4 % width
        y += Math.floor(i/4 / width)
      }
    }
    return {ink,cyan,x:x/cyan,y:y/cyan}
  }
  const drawing = async (sheet, key) => {
    const pane = page.locator(sheet === 1 ? '#control-rom' : '#main-rom')
    await pane.locator(`.cloud[data-sheet="${sheet}"][data-state="${key}"]`).waitFor()
    const pixels = await pane.locator('canvas.drawing').evaluate(inspectDrawing)
    assert.ok(pixels.ink > 20 && pixels.cyan > 5, JSON.stringify(pixels))
  }
  const stride = page.locator('#stride')
  const slow = page.locator('#slow')
  const frequency = page.getByRole('slider', {name:'Equivalent Clock Frequency'})
  const readout = page.locator('#frequency-value')
  const unlimited = page.locator('.pace').getByRole('checkbox', {name:'Unlimited clock frequency',exact:true})
  assert.ok(await page.locator('#unlimited').isHidden())
  const clocks = () => page.locator('#status').evaluate(el => Number(el.title.replace(/\D/g, '')))
  const openFlow = async () => {
    const before = await clocks()
    await page.getByRole('button', {name:'Flow Chart', exact:true}).click()
    await page.waitForFunction(start => Number(document.querySelector('#status').title.replace(/\D/g,'')) >= start+5, before)
    assert.equal(await stride.inputValue(), 'control')
    const max = Number(await frequency.getAttribute('max'))
    assert.equal(await unlimited.isChecked(),false)
    assert.equal(Number(await frequency.inputValue()),max)
    if (max === 608) assert.equal(await readout.textContent(),'1.19 MHz')
    assert.match(await frequency.getAttribute('aria-valuetext'), /control clocks per second|840 ns/)
    assert.equal(await slow.getAttribute('aria-pressed'), 'true')
    await slow.click()
    await idle()
    if (await page.locator('#finish').isEnabled()) await page.locator('#finish').click()
    await drawing(1,'00')
    await page.waitForFunction(() => document.querySelector('#finish').disabled)
    assert.equal(await page.locator('#key-polling').getAttribute('data-ready'), 'true')
  }
  await openFlow()
  // A focused speed checkbox owns Space. It must not step a paused ROM.
  const pausedClocks = await clocks(), selectedRate = await frequency.inputValue()
  await unlimited.press('Space')
  assert.ok(await frequency.isDisabled())
  assert.equal(await readout.textContent(),'Unlimited')
  assert.equal(await clocks(),pausedClocks)
  await slow.click()
  await page.waitForFunction(t => Number(document.querySelector('#status').title.replace(/\D/g,'')) > t,pausedClocks)
  await slow.click()
  await unlimited.uncheck()
  assert.ok(await frequency.isEnabled())
  assert.equal(await frequency.inputValue(),selectedRate)
  if (await page.locator('#finish').isEnabled()) await page.locator('#finish').click()
  await page.waitForFunction(() => document.querySelector('#finish').disabled)
  await drawing(3, '0301')
  await drawing(1, '00')
  assert.match(await page.locator('#main-caption').textContent(), /Display Exit, Director/)
  const latches = page.locator('#latches dd')
  assert.equal(await latches.count(), 8)
  assert.deepEqual((await latches.allTextContents()).slice(0,2), ['03','01'])
  assert.equal(await page.locator('#inspect').getAttribute('aria-expanded'), 'true')
  const checkInspector = async () => {
    const panel = await page.locator('#stepper').boundingBox()
    const detail = await page.locator('#stepper #cpu-detail').boundingBox()
    const chart = await page.locator('#control-cloud').boundingBox()
    assert.ok(detail.x >= panel.x && detail.x + detail.width <= panel.x + panel.width + 1)
    assert.ok(chart.height > 50 && detail.y >= chart.y + chart.height)
    assert.ok(detail.y + detail.height <= panel.y + panel.height + 1)
    const title = await page.locator('.pace').getByText('Equivalent Clock Frequency', {exact:true}).boundingBox()
    const value = await readout.boundingBox()
    assert.ok(title.x >= panel.x && value.x + value.width <= panel.x + panel.width + 1)
    assert.ok(title.x + title.width <= value.x || title.y + title.height <= value.y)
  }
  await checkInspector()
  assert.equal(await page.locator('#bit-values tr').count(), 8)
  assert.equal(await page.locator('#cells td').count(), 128)
  await page.locator('#bank').selectOption('24')
  assert.equal(await page.locator('#cells td').count(), 256)
  assert.equal(await page.locator('#cells tbody th').last().textContent(), '−f')
  const max = Number(await frequency.getAttribute('max'))
  assert.ok(max <= 608)
  const marks = page.locator('#frequency-scale > [data-position]')
  assert.deepEqual(await marks.evaluateAll(nodes => nodes.map(n => Number(n.dataset.position))),
                   Array.from({length:Math.ceil(max/100)}, (_,i) => i*100))
  if (max > 400) {
    assert.equal(await marks.nth(3).innerText(),'1kHz')
    await marks.nth(3).click()
    assert.equal(await readout.textContent(),'1 kHz')
    await frequency.press('PageUp')
    assert.equal(await readout.textContent(),'10 kHz')
    await frequency.press('ArrowRight')
    assert.equal(await frequency.inputValue(),'401')
    await frequency.press('PageDown')
    assert.equal(await frequency.inputValue(),'400')
    const track = await frequency.boundingBox()
    const tick = await marks.nth(3).boundingBox()
    // Two pixels below the exact 1 kHz position should still select it.
    await page.mouse.click(tick.x+tick.width/2-2,track.y+track.height/2)
    assert.equal(await frequency.inputValue(),'300')
  }
  // The global rate is in control clocks even when stepping Main.
  // Even when a batch returns to the same address the inspector must refresh.
  await frequency.press('End')
  const limit = async unit => {
    const label = await frequency.getAttribute('aria-valuetext')
    if (label.includes('HP 9100B clock limit')) {
      assert.equal(await frequency.inputValue(),'608')
      assert.equal(await readout.textContent(),'1.19 MHz')
      assert.match(label,/840 ns/)
      return Math.floor(1e9/(840*60))
    }
    const [,rate,name,count] = label.match(/· (\d+) (.+) per second · (\d+) steps per frame/)
    assert.equal(name,unit)
    assert.equal(Number(rate),60*Number(count))
    assert.ok(Number(rate) < 1e9/840)
    return Number(count)
  }
  const controlLimit = await limit('control clocks')
  assert.ok(controlLimit > 0)
  await stride.selectOption('main')
  assert.equal(await limit('control clocks'),controlLimit)
  await stride.selectOption('control')
  assert.equal(await limit('control clocks'), controlLimit)
  await page.emulateMedia({reducedMotion:'no-preference'})
  const batch = await page.evaluate(() => new Promise(resolve => {
    const target = document.querySelector('#control-cloud')
    const slow = document.querySelector('#slow')
    const ticks = () => Number(document.querySelector('#status').title.replace(/\D/g,''))
    const start = ticks()
    const observer = new MutationObserver(() => {
      observer.disconnect()
      slow.click()
      resolve({
        count:ticks()-start,
        trace:target.querySelector('canvas').toDataURL(),
        control:target.dataset.state,
        register:document.querySelectorAll('#latches dd')[6].textContent
      })
    })
    observer.observe(target,{attributeFilter:['data-state']})
    slow.click()
  }))
  assert.equal(batch.count,controlLimit)
  // After the trace expires only the destination marker should remain.
  await page.waitForFunction(trace => document.querySelector('#control-cloud canvas').toDataURL() !== trace, batch.trace)
  assert.equal(batch.control,batch.register)
  await page.emulateMedia({reducedMotion:'reduce'})
  const oneStep = await clocks()
  await page.locator('#next').click()
  await idle()
  assert.equal(await clocks(), oneStep+1)
  if (await page.locator('#finish').isEnabled()) await page.locator('#finish').click()
  await drawing(3,'0301')
  await drawing(1,'00')
  await page.locator('#close-detail').click()
  assert.ok(await stride.isVisible())
  assert.equal(await stride.inputValue(), 'control')
  assert.ok(await page.locator('[data-level=control]').isHidden())
  const width = rom => page.locator('#'+rom+'-rom canvas').evaluate(el => 4400*el.dataset.scale)
  const local = page.getByRole('button', {name:'Local view'})
  assert.equal(await local.getAttribute('aria-pressed'), 'false')
  assert.ok(await page.locator('#control-rom .rom-zoom').isHidden())
  await local.click()
  assert.equal(await local.getAttribute('aria-pressed'), 'true')
  const mainWidth = await width('main'), controlWidth = await width('control')
  await page.locator('#main-rom .rom-zoom button').last().click()
  await page.waitForFunction(w => 4400*document.querySelector('#drawing').dataset.scale > w, mainWidth)
  assert.equal(await width('control'), controlWidth)
  const control = await page.locator('#control-cloud').boundingBox()
  await page.mouse.move(control.x + control.width/2, control.y + control.height/2)
  await page.mouse.wheel(0,120)
  await page.waitForFunction(w => 4400*document.querySelector('#control-cloud canvas').dataset.scale < w, controlWidth)
  const zoomed = await width('main')
  assert.ok(zoomed > mainWidth)
  const mainSheet = page.locator('#drawing')
  await local.click()
  const frame = await mainSheet.boundingBox()
  const box = await mainSheet.evaluate(inspectDrawing)
  const pane = await page.locator('#cloud').boundingBox()
  assert.ok(frame.x >= pane.x && frame.y >= pane.y)
  assert.ok(frame.x + frame.width <= pane.x + pane.width && frame.y + frame.height <= pane.y + pane.height)
  assert.ok(await page.locator('#control-rom .rom-zoom').isHidden())
  await stride.selectOption('main')
  await clickControl('8')
  await page.waitForFunction(() => document.querySelector('#step-info').textContent.includes('Key 8'))
  assert.equal(await page.locator('#key-polling').getAttribute('data-ready'), 'false')
  await page.locator('#next').click()
  await drawing(3, '0003')
  assert.equal(await latches.nth(2).textContent(), '10') // 8 in octal
  assert.deepEqual(await mainSheet.boundingBox(), frame)
  assert.notEqual((await mainSheet.evaluate(inspectDrawing)).y, box.y)
  await local.click()
  assert.equal(await width('main'), zoomed)
  await stride.selectOption('control')
  await stride.blur()
  await drawing(1, '00')
  await page.keyboard.press('Space')
  await drawing(1, '44')
  // Two separate control clocks execute while the same main instruction is active.
  const start = await clocks()
  await frequency.press('Home')
  assert.equal(await readout.textContent(), '1 Hz')
  await slow.click()
  assert.equal(await slow.getAttribute('aria-pressed'), 'true')
  await frequency.fill('20')
  assert.equal(await readout.textContent(), '1.58 Hz')
  assert.ok(await page.locator('#next').isDisabled())
  await drawing(1, '30')
  await drawing(1, '60')
  await slow.click()
  const paused = await clocks()
  assert.ok(paused >= start + 2)
  assert.equal(await slow.getAttribute('aria-pressed'), 'false')
  assert.ok(await page.locator('#next').isEnabled())
  await page.waitForTimeout(850) // Observe a full playback interval after pausing.
  assert.equal(await clocks(), paused)
  await frequency.fill('100')
  assert.equal(await readout.textContent(), '10 Hz')
  // Observe the first clock after the warning in the browser. Waiting
  // for a later visit to a particular ROM state can outlast the prompt.
  await page.evaluate(() => {
    const notice = document.querySelector('#notice')
    const clock = document.querySelector('#clock-state')
    const warning = new MutationObserver(() => {
      if (notice.hidden) return
      warning.disconnect()
      const initial = clock.textContent
      const tick = new MutationObserver(() => {
        if (clock.textContent === initial) return
        tick.disconnect()
        window.busyCheck = {
          message: notice.hidden ? '' : notice.textContent,
          running: document.querySelector('#slow').ariaPressed,
          state: clock.textContent
        }
      })
      tick.observe(clock,{childList:true})
    })
    warning.observe(notice,{childList:true})
  })
  await slow.click()
  await page.keyboard.press('7')
  const check = await (await page.waitForFunction(() => window.busyCheck)).jsonValue()
  assert.equal(check.message, 'previous key is still running, please wait')
  assert.equal(check.running, 'true')
  assert.match(check.state,/Key 8/)
  await page.waitForFunction(before => Number(document.querySelector('#status').title.replace(/\D/g,'')) >= before+5, paused)
  await slow.click()
  await page.locator('#finish').click()
  await drawing(3, '0301')
  await drawing(1, '00')
  assert.equal((await rows())[2], '+8.  +00')
  assert.equal(await page.locator('#key-polling').getAttribute('data-ready'), 'true')
  assert.ok(await page.locator('#notice').isHidden())
  await stride.selectOption('main')
  // A real cross-sheet move starts on the old drawing and ends on the
  // incoming one. Unit tests sample the intermediate poses deterministically.
  await page.emulateMedia({reducedMotion:'no-preference'})
  const beforeMove = await mainSheet.evaluate(canvas => canvas.toDataURL())
  const firstFrame = await page.evaluate(() => new Promise(resolve => {
    const cloud = document.querySelector('#cloud')
    const observer = new MutationObserver(() => {
      observer.disconnect()
      resolve(cloud.querySelector('canvas').toDataURL())
    })
    observer.observe(cloud, {attributeFilter:['data-state']})
    document.querySelector('#next').click()
  }))
  assert.ok(firstFrame === beforeMove)
  await page.waitForTimeout(1200)
  assert.ok((await mainSheet.evaluate(canvas => canvas.toDataURL())) !== firstFrame)
  await drawing(2, '0001')
  assert.match(await page.locator('#main-caption').textContent(), /Display Routine/)
  await page.emulateMedia({reducedMotion:'reduce'})
  // Neither accepted calculator input nor a rejected peripheral key can
  // pause playback. Check the actual clock and the transient status too.
  await frequency.fill('100')
  await slow.click()
  await page.evaluate(() => {
    const status = document.querySelector('#status')
    const watch = new MutationObserver(() => {
      if (status.textContent !== 'Slow speed') window.unexpectedStatus = status.textContent
    })
    watch.observe(status,{childList:true})
    window.stopStatusWatch = () => watch.disconnect()
  })
  const stillPlaying = async () => {
    assert.equal(await slow.getAttribute('aria-pressed'),'true')
    assert.equal(await frequency.inputValue(),'100')
    assert.equal(await stride.inputValue(),'main')
    await page.waitForFunction(start => Number(document.querySelector('#status').title.replace(/\D/g,'')) > start, await clocks())
  }
  for (const [id,warning] of [['PRINT','The printer is unavailable.'],['RECORD','The magnetic card reader is unavailable.']]) {
    await clickControl(id)
    await page.getByText(warning,{exact:true}).waitFor()
    await stillPlaying()
    assert.equal(await page.locator('#notice').textContent(),warning)
    assert.ok(await page.locator('#notice').isVisible())
  }
  await page.keyboard.press('Space')
  await page.keyboard.press('Backspace')
  await page.locator('#key-polling[data-ready=false]').waitFor()
  assert.ok(await page.locator('#notice').isHidden())
  await stillPlaying()
  assert.equal(await page.evaluate(() => { window.stopStatusWatch(); return window.unexpectedStatus }),undefined)
  await clickControl('power')
  await page.locator('#status[data-state=off]').waitFor()
  const off = await clocks()
  await page.waitForTimeout(250)
  assert.equal(await clocks(),off)
  await clickControl('power')
  await stillPlaying()
  await slow.click()
  await frequency.press('End')
  await local.click()
  await page.locator('#debug').click()
  await page.locator('#stepper').waitFor({state:'hidden'})
  // The asynchronous preparation includes a GPU fence. Hold it pending
  // one extra frame and verify the lid stays closed during loading.
  await page.emulateMedia({reducedMotion:'no-preference'})
  await page.evaluate(async () => {
    const {model} = await import('./viewer.js')
    const prepare = model.prepareInterior
    const lid = document.querySelector('#lid')
    const canvas = document.querySelector('#machine')
    const {width,height} = canvas
    const check = window.lidCheck = {frames:[],lazy:!model.interior && !model.cachedInterior}
    Object.defineProperty(navigator,'deviceMemory',{value:8, configurable:true})
    const meshes = []
    model.prepareInterior = async interior => {
      // Snapshot the assembled model before any upload or animation draw.
      model.traverseVisible(part => {
        if (part.isMesh) meshes.push([part,part.geometry,part.geometry.drawRange.count])
      })
      await prepare(interior)
      await new Promise(requestAnimationFrame)
      check.seated = !model.lidOpen && model.lidProgress === 0 && !model.settings.power &&
        lid.disabled && lid.ariaBusy === 'true' && lid.getAttribute('aria-expanded') === 'false'
      model.prepareInterior = prepare
    }
    const scene = model.parent, after = scene.onAfterRender
    scene.onAfterRender = function (...args) {
      after.apply(this,args)
      const [renderer] = args
      if (renderer.getRenderTarget()) return
      // Check during the draw. A temporary downgrade can be undone before
      // the next animation callback, even though it was visible on screen.
      if (canvas.width !== width || canvas.height !== height) check.downgrade ??= 'resolution'
      if (!renderer.shadowMap.enabled) check.downgrade ??= 'shadows'
      for (const [part,geometry,count] of meshes) {
        if (!part.visible || part.geometry !== geometry || geometry.drawRange.count !== count) {
          check.downgrade ??= part.name || part.uuid
          break
        }
      }
      if (model.lidOpen) check.frames.push(model.lidProgress)
      if (model.lidProgress === 1) scene.onAfterRender = after
    }
  })
  await page.locator('#lid').click()
  await page.waitForFunction(() => window.lidCheck.frames.at(-1) === 1,null,{timeout:300000})
  const lidCheck = await page.evaluate(() => window.lidCheck)
  assert.equal(lidCheck.lazy,true)
  assert.equal(lidCheck.seated,true)
  assert.equal(lidCheck.downgrade,undefined)
  assert.ok(lidCheck.frames.length >= 20)
  assert.ok(lidCheck.frames.every((v,i,frames) => {
    const change = v-(frames[i-1] ?? 0)
    return change >= 0 && change < .05
  }))
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.locator('[data-view=inside]').click({timeout: 90000})
  const boards = () => page.evaluate(async () => {
    const {model} = await import('./viewer.js')
    return Object.fromEntries(Array.from(model.interior.cards, ([id, card]) =>
      [id, [card.parent?.uuid, card.visible, ...card.matrix.elements]]))
  })
  const installed = await boards()
  for (const number of [1,2,3,4,5,6,8,9,11,12,13,14]) assert.ok(installed['B'+number], 'B'+number)
  // The exposed diode field on B6 in the Inside camera.
  const x = desktop.width/2 - 40, y = desktop.height*.72
  await page.mouse.move(x, y)
  assert.equal(await page.locator('output').isVisible(), false)
  await page.mouse.click(x, y)
  await page.keyboard.press('ArrowRight')
  assert.equal(await page.locator('[data-view=boards], #boardUI, #boardTip, #rail, #inspector').count(), 0)
  assert.deepEqual(await boards(), installed)
  await page.locator('#lid').click()
  await page.locator('#lid[aria-expanded=false]').waitFor()
  // Re-open the existing assembly with reduced motion. No parts should
  // remain in the scene while closed, or require a second GPU warm-up.
  const cache = await page.evaluate(async () => {
    const {model} = await import('./viewer.js')
    const saved = model.cachedInterior
    const lid = document.querySelector('#lid')
    const detached = !!saved && !saved.base.parent && !saved.upper.parent
    lid.click()
    const reused = model.interior === saved && saved?.base.parent === model &&
      saved.upper.parent === model.lid && model.lidOpen && !model.loading && !lid.ariaBusy
    await Promise.resolve()
    Object.defineProperty(navigator,'deviceMemory',{value:2, configurable:true})
    lid.click()
    delete navigator.deviceMemory
    return {detached,reused,released:!model.interior && !model.cachedInterior}
  })
  assert.deepEqual(cache,{detached:true,reused:true,released:true})
  await idle()
  assert.deepEqual(await rows(), ['', '', ''])
  await clickControl('power')
  await idle()
  assert.equal((await rows())[1], '+7.  +00')
  await page.setViewportSize({width: 390, height: 844})
  await page.locator('[data-view=keyboard]').tap()
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  for (const key of ['CLR', '8']) await clickControl(key)
  await idle()
  assert.equal((await rows())[2], '+8.  +00')
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await openFlow()
  await drawing(1, '00')
  assert.equal(await page.locator('#inspect').getAttribute('aria-expanded'), 'true')
  await checkInspector()
  assert.ok(await page.locator('#bit-values').isVisible())
  await page.locator('#show-core').tap()
  assert.ok(await page.locator('#bank').evaluate(el => {
    const bank = el.getBoundingClientRect()
    const panel = document.querySelector('#cpu-detail').getBoundingClientRect()
    return bank.top >= panel.top && bank.bottom <= panel.bottom
  }))
  await page.locator('#inspect').tap()
  assert.ok(await stride.isHidden())
  assert.ok(await page.locator('#main-rom').isHidden())
  assert.equal(await local.getAttribute('aria-pressed'), 'false')
  assert.ok(await width('control') <= 390)
  await page.locator('[data-level=main]').tap()
  await drawing(3, '0301')
  assert.ok(await page.locator('#control-rom').isHidden())
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await clickControl('9')
  await page.locator('#next').tap()
  await drawing(3, '0003')
  await local.tap()
  assert.ok(await width('main') > 390)
  await page.locator('[data-level=control]').tap()
  await drawing(1, '00')
  assert.ok(await page.locator('#main-rom').isHidden())
  await page.locator('#next').tap()
  await drawing(1, '44')
  await page.locator('[data-level=main]').tap()
  await drawing(3, '0003')
  assert.ok(await page.locator('#control-rom').isHidden())
  await page.locator('#debug').tap()
  await idle()
  assert.equal((await rows())[2], '+8.9  +01')
  // Run through the actual worker loop, including the frames between
  // slices. The first program stops itself, the second needs physical STOP.
  const runProgram = async keys => {
    await page.evaluate(async keys => {
      const {model} = await import('./viewer.js')
      const press = id => { model.press(id); model.release(id) }
      press('CLR')
      press('END')
      model.setControl('mode',false)
      keys.forEach(press)
      model.setControl('mode',true)
      press('END')
      press('CONT')
    },keys)
  }
  const beforeProgram = await clocks()
  const startTime = performance.now()
  await runProgram(['1','SIN','SIN','STOP'])
  await idle()
  const elapsed = performance.now()-startTime
  const programClocks = await clocks() - beforeProgram
  assert.ok(programClocks > 500000)
  assert.ok(elapsed >= programClocks * 840 / 1e6 - 1,'Program finished faster than 1.19 MHz')
  assert.equal((await rows())[2], '+3.046019500  -04')
  const beforeLoop = await clocks()
  await runProgram(['1','+','GOTO','0','0'])
  await page.waitForFunction(t => Number(document.querySelector('#status').title.replace(/\D/g,'')) > t, beforeLoop + 600000)
  assert.equal(await page.locator('#status').textContent(),'Running')
  // A low global rate must continue outside the panel, including after
  // changing ROMs. Reopening must work even while waiting for a tick.
  const toggleChart = async open => {
    await page.locator('#debug').tap()
    await page.locator('#stepper').waitFor({state:open ? 'visible' : 'hidden'})
  }
  await toggleChart(true)
  await frequency.fill('100')
  await toggleChart(false)
  const startSlow = performance.now(), beforeSlow = await clocks()
  await page.waitForFunction(t => Number(document.querySelector('#status').title.replace(/\D/g,'')) > t,beforeSlow)
  await page.waitForTimeout(420)
  assert.ok((await clocks()) - beforeSlow <= (performance.now()-startSlow)/100+2)
  await toggleChart(true)
  assert.equal(await readout.textContent(),'10 Hz')
  await unlimited.check()
  await toggleChart(false)
  await page.waitForFunction(t => Number(document.querySelector('#status').title.replace(/\D/g,'')) > t, await clocks())
  assert.equal(await page.locator('#status').textContent(),'Running')
  await clickControl('STOP')
  await idle()
  assert.ok(await clocks() > beforeLoop + 600000)
  assert.ok(await page.locator('#notice').isHidden())
  await toggleChart(true)
  assert.ok(await unlimited.isChecked())
  await unlimited.uncheck()
  assert.equal(await readout.textContent(),'10 Hz')
  await frequency.press('End')
  await toggleChart(false)
  await idle()
  // Inspect the actual CRT texture, advancing simulated time in one frame
  // so the checks do not depend on the runner's WebGL frame rate.
  await page.emulateMedia({reducedMotion:'no-preference'})
  const beam = await page.evaluate(async () => {
    const {model} = await import('./viewer.js')
    const ctx = model.getObjectByName('Phosphor').material.map.image.getContext('2d')
    function sample(seconds) {
      model.update(seconds)
      return Array.from(ctx.getImageData(154,64,1,1).data)
    }
    model.setDisplay('+8.  +00','','')
    const lit = sample(4)
    model.setDisplay('+1.  +00','','')
    const ghost = sample(.15)
    // The top bar of the previous 8 still glows when another digit
    // changes. It must keep fading without resetting to full brightness.
    model.setDisplay('+1.1  +01','','')
    const residual = sample(.25)
    const dark = sample(1.5)
    model.setDisplay('+8.  +00','','')
    sample(1)
    model.setControl('power',false,false)
    const fading = sample(.25)
    const off = sample(1.5)
    model.setControl('power',true,false)
    const warm = sample(1.4)
    const ready = sample(2.4)
    return {lit,ghost,residual,dark,fading,off,warm,ready}
  })
  assert.ok(beam.lit[1] > beam.lit[0] && beam.lit[1] > beam.lit[2])
  assert.deepEqual(beam.lit, beam.ready)
  assert.ok(beam.ghost[1] > beam.residual[1] && beam.residual[1] > beam.dark[1])
  for (const sample of [beam.ghost, beam.fading, beam.warm]) {
    assert.ok(sample[1] > beam.dark[1] && sample[1] < beam.lit[1], JSON.stringify(beam))
  }
  await page.keyboard.press('Escape')
  await page.keyboard.press('7')
  await idle()
  const savedRows = await rows(), savedClocks = await clocks()
  await theme.selectOption('dark')
  await page.reload()
  await page.locator('body[data-ready]').waitFor({state:'attached',timeout:90000})
  assert.equal(await theme.inputValue(),'dark')
  assert.deepEqual(await studio(),dark)
  await theme.selectOption('system')
  assert.deepEqual(await studio(),light)
  assert.deepEqual(await rows(),savedRows)
  assert.equal(await clocks(),savedClocks)
  // Refresh within the same task as the keys. No worker reply can reach
  // the page before the reload request, even on fast CI hardware.
  await Promise.all([
    page.waitForEvent('domcontentloaded'),
    page.evaluate(async () => {
      const {model} = await import('./viewer.js')
      for (const id of '456') {
        model.press(id)
        model.release(id)
      }
      location.reload()
    })
  ])
  await page.locator('body[data-ready]').waitFor({state:'attached',timeout:90000})
  await idle()
  assert.equal((await rows())[2],'+7.456  +03')
  const restoredClocks = await clocks()
  assert.ok(restoredClocks > savedClocks)
  const aboutButton = page.locator('header').getByRole('button',{name:'About'})
  await aboutButton.click()
  await page.locator('#about[open]').waitFor()
  assert.equal(await page.locator('#about a[rel~=license]').getAttribute('href'),'https://creativecommons.org/licenses/by-sa/4.0/')
  await page.evaluate(() => localStorage.setItem('other-project','keep'))
  page.once('dialog',dialog => dialog.dismiss())
  await page.locator('#reset').click()
  assert.equal(await clocks(),restoredClocks)
  assert.ok(await page.evaluate(() => localStorage.length >= 2))
  page.once('dialog',dialog => dialog.accept())
  await Promise.all([page.waitForEvent('domcontentloaded'),page.locator('#reset').click()])
  assert.deepEqual(await page.evaluate(() => Object.entries(localStorage)),[['other-project','keep']])
  await page.close()

  // Give a clear explanation when 3D rendering is unavailable.
  const phone = await browser.newPage({viewport: {width: 390, height: 844}, hasTouch: true})
  phone.on('pageerror', error => failures.push(error.message))
  await phone.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return type === 'webgl2' ? null : getContext.call(this, type, ...args)
    }
  })
  await phone.goto(url)
  await phone.locator('#notice').waitFor()
  assert.match(await phone.locator('#notice').textContent(), /WebGL 2/)
  assert.equal(await phone.locator('#panel, #switcher').count(), 0)
  for (const name of ['Quick guide','About']) {
    const opener = phone.locator('header').getByRole('button',{name})
    const box = await opener.boundingBox()
    assert.ok(box.x + box.width <= phone.viewportSize().width)
    await opener.tap()
    const dialog = phone.getByRole('dialog')
    await dialog.evaluate(el => { el.scrollTop = el.scrollHeight })
    const close = dialog.getByRole('button',{name:'Close '+name})
    await close.waitFor()
    const target = await close.boundingBox()
    assert.ok(target.width >= 44 && target.height >= 44 && target.y >= 0)
    await close.tap()
    await dialog.waitFor({state:'hidden'})
  }
  assert.deepEqual(failures, [])
  console.log('Passed camera, switches, CRT, dual ROM, playback, assembled interior and phone checks at', url)
} finally {
  await browser?.close()
  if (server.listening) server.close()
}
