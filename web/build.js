import {execFileSync} from 'node:child_process'
import {copyFile, mkdir, readFile, readdir, rm, writeFile} from 'node:fs/promises'
import {build} from 'esbuild'
import {fileURLToPath} from 'node:url'
import {gunzipSync} from 'node:zlib'

process.chdir(fileURLToPath(new URL('.', import.meta.url)))
const read = path => readFile(path, 'utf8')
await rm('dist', {recursive: true, force: true})
await mkdir('dist')
for (const name of ['index.html', 'style.css', 'worker.js', 'simulator.js', 'wasm.js', 'app.js', 'flow.js', 'flow.css', 'pace.js', 'travel.js', 'registers.js', 'icon.svg', 'cc.svg', 'notices.txt']) {
  await copyFile(name, 'dist/' + name)
}
// Serve ordinary SVG so the browser can open and zoom each sheet directly.
await mkdir('dist/charts')
const positions = {}
const routes = {}
for (const name of await readdir('charts')) {
  if (name.endsWith('.svgz')) {
    await writeFile('dist/charts/' + name.slice(0,-1), gunzipSync(await readFile('charts/'+name)))
  } else if (name.startsWith('positions-')) {
    Object.assign(positions, JSON.parse(await read('charts/'+name)))
  } else if (name.startsWith('routes-')) {
    Object.assign(routes, JSON.parse(await read('charts/'+name)))
  }
}
await writeFile('dist/charts/positions.json', JSON.stringify(positions))
const captions = JSON.parse(await read('charts/captions.json'))
await writeFile('dist/charts/navigation.json', JSON.stringify({routes, captions}))
const font = 'node_modules/@fontsource/michroma/'
await copyFile(font + 'files/michroma-latin-400-normal.woff2', 'dist/michroma.woff2')
await copyFile(font + 'LICENSE', 'dist/michroma-license.txt')
execFileSync('python3',['wasm/build.py'],{stdio:'inherit'})

// Load the electronics and GLB exporter only when requested.
await build({
  absWorkingDir: process.cwd(), entryPoints: ['../model/viewer.js'],
  format: 'esm', bundle: true, splitting: true, minify: true,
  outdir: 'dist', legalComments: 'inline'
})
await copyFile('../model/node_modules/three/LICENSE', 'dist/three-license.txt')
console.log('Built 3D firmware emulator')
