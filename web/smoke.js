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
  '.json': 'application/json', '.zip': 'application/zip', '.woff2': 'font/woff2'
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
  browser = await chromium.launch({args: ['--enable-unsafe-swiftshader']})
  const page = await browser.newPage({viewport: {width: 1280, height: 720}, reducedMotion: 'reduce'})
  const failures = []
  page.on('pageerror', error => failures.push(error.message))
  page.on('console', entry => {
    if (entry.type() === 'error') failures.push(entry.text())
  })
  assert.ok((await page.goto(url)).ok(), 'Failed to load the emulator')
  await page.locator('body[data-ready]').waitFor({state: 'attached', timeout: 90000})
  assert.equal(await page.locator('body').getAttribute('data-interface'), 'model')
  assert.ok(await page.evaluate(async () => (await document.fonts.load('23px Michroma')).length))
  assert.equal(await page.locator('.credit a').last().getAttribute('href'), 'https://github.com/AL-255/HP9100B-emu')

  assert.equal(await page.locator('[data-view=keyboard], header img').count(), 0)
  // Project control surfaces into the default Overview camera. Use real
  // pointer input to exercise picking and key travel at the chosen angle.
  const rows = () => page.evaluate(async () => (await import('./viewer.js')).model.rows)
  const idle = () => page.waitForFunction(() => document.querySelector('#status').textContent !== 'Running')
  const clickControl = async id => {
    const [x,y] = await page.evaluate(async id => {
      const {model,camera} = await import('./viewer.js')
      const {part} = model.controls.get(id)
      const point = part.position.clone()
      if (id === 'digits') {
        point.z += 22 // Top of the wheel, independent of rotation.
        part.parent.localToWorld(point)
      } else {
        part.localToWorld(point.set(0,0,part.userData.kind === 'switch' ? 9 : 10.5))
      }
      point.project(camera)
      return [(1 + point.x) * innerWidth/2, (1 - point.y) * innerHeight/2]
    }, id)
    await page.mouse.click(x,y)
  }
  for (const id of ['2','UP','3','+']) await clickControl(id)
  await idle()
  assert.equal((await rows())[1], '+5.  +00')
  await clickControl('format')
  await clickControl('digits')
  await idle()
  assert.deepEqual(await rows(), ['+0.000', '+5.000', '+3.000'])
  await clickControl('power')
  await idle()
  assert.deepEqual(await rows(), ['', '', ''])
  await page.locator('#panel-view').click()
  await page.locator('[data-switch=power]').click()
  await idle()
  assert.equal(await page.locator('#reg-y').textContent(), '+5.000')
  await page.locator('[data-switch=format]').click()
  for (const key of ['CLR', '9', 'SQRT']) await page.locator(`[data-key="${key}"]`).click()
  await idle()
  assert.match((await rows())[2], /^\+3\.000/)
  await page.locator('#model-view').click()
  for (const key of ['Escape', '4', 'Enter', '3', '+']) await page.keyboard.press(key)
  await idle()
  assert.equal((await rows())[1], '+7.  +00')
  await page.locator('#lid').click()
  await page.locator('[data-view=boards]').click()
  await page.locator('#inspector').waitFor()
  assert.ok(await page.locator('#inspector select option').count())
  await page.locator('#lid').click()
  await page.locator('#lid[aria-expanded=false]').waitFor()
  await idle()
  assert.deepEqual(await rows(), ['', '', ''])
  await page.locator('#panel-view').click()
  await page.locator('[data-switch=power]').click()
  await idle()
  assert.equal((await rows())[1], '+7.  +00')
  await page.close()

  // Buffer a calculation during startup on a phone with WebGL disabled.
  const phone = await browser.newPage({viewport: {width: 390, height: 844}, hasTouch: true})
  phone.on('pageerror', error => failures.push(error.message))
  await phone.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return type === 'webgl2' ? null : getContext.call(this, type, ...args)
    }
  })
  let resume
  const paused = new Promise(resolve => { resume = resolve })
  await phone.route('**/firmware.json', async route => {
    await paused
    await route.continue()
  })
  await phone.goto(url, {waitUntil:'domcontentloaded'})
  await phone.locator('[data-key="8"]').tap()
  await phone.locator('[data-switch=format]').tap()
  resume()
  await phone.waitForFunction(() => document.querySelector('#reg-x').textContent === '+8.00')
  assert.equal(await phone.locator('body').getAttribute('data-interface'), 'panel')
  assert.equal(await phone.locator('#switcher').isVisible(), false)
  assert.ok(await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  assert.deepEqual(failures, [])
  console.log('Passed 3D keys, switches, CRT, keypad, keyboard, lid and phone checks at', url)
} finally {
  await browser?.close()
  if (server.listening) server.close()
}
