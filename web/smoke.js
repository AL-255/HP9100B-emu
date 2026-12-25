import assert from 'node:assert/strict'
import {once} from 'node:events'
import {existsSync} from 'node:fs'
import {readFile} from 'node:fs/promises'
import {createServer} from 'node:http'
import {extname} from 'node:path'
import {chromium} from 'playwright'

const dist = new URL('./dist/', import.meta.url)
const prefix = '/HP9100B-emu/'
const mime = {
  '.html': 'text/html', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm',
  '.json': 'application/json', '.zip': 'application/zip'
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
  const page = await browser.newPage()
  page.on('pageerror', error => console.error(error))
  page.on('console', entry => {
    if (entry.type() === 'error') console.error(entry.text())
  })
  assert.ok((await page.goto(url)).ok(), 'Failed to load the emulator')
  const model = await page.locator('html[data-model]').count() === 1
  if (!process.env.SITE_URL) assert.equal(model, existsSync(new URL('viewer.js', dist)))
  await page.locator('body[data-ready]').waitFor({state: 'attached', timeout: 90000})
  assert.equal(await page.locator('body').getAttribute('data-interface'), model ? 'model' : 'panel')

  for (const key of ['2', 'Enter', '3', '+']) await page.keyboard.press(key)
  await page.waitForFunction(() => document.querySelector('#reg-y').textContent.includes('+5.'))
  if (model) await page.locator('#panel-view').click()
  for (const key of ['CLR', '9', 'SQRT']) await page.locator(`[data-key="${key}"]`).click()
  await page.waitForFunction(() => document.querySelector('#reg-x').textContent.includes('+3.000'))
  console.log('Passed keyboard and keypad calculations at', url)
} finally {
  await browser?.close()
  if (server.listening) server.close()
}
