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

  // Click the actual meshes in the straight-on camera preset. Check the
  // texture input as well as the independent text readout on the keypad.
  const rows = () => page.evaluate(async () => (await import('./viewer.js')).model.rows)
  const idle = () => page.waitForFunction(() => document.querySelector('#status').textContent !== 'Running')
  await page.locator('[data-view=keyboard]').click()
  // The camera matrices used for picking are updated on the next render.
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  for (const [x,y] of [[741,434], [560,471], [787,433], [650,472]]) {
    await page.mouse.click(x,y) // 2 ↑ 3 +
  }
  await idle()
  assert.equal((await rows())[1], '+5.  +00')
  await page.mouse.click(516,300) // Fixed point
  await page.mouse.click(998,388) // Decimal wheel
  await idle()
  assert.deepEqual(await rows(), ['+0.000', '+5.000', '+3.000'])
  await page.mouse.click(732,302) // Power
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
  assert.equal((await rows())[1], '+7.  +00')
  assert.deepEqual(failures, [])
  console.log('Passed 3D keys, switches, CRT, keypad, keyboard and lid checks at', url)
} finally {
  await browser?.close()
  if (server.listening) server.close()
}
