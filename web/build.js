import {execFileSync} from 'node:child_process'
import {copyFile, cp, mkdir, readFile, readdir, rm, writeFile} from 'node:fs/promises'
import {build} from 'esbuild'
import {fileURLToPath} from 'node:url'
import {gunzipSync} from 'node:zlib'

process.chdir(fileURLToPath(new URL('.', import.meta.url)))
await rm('dist', {recursive: true, force: true})
await mkdir('dist')
for (const name of ['index.html', 'style.css', 'worker.js', 'clock.js', 'simulator.js', 'wasm.js', 'app.js', 'storage.js', 'flow.js', 'flow.css', 'pace.js', 'frequency-scale.js', 'sheet-view.js', 'registers.js', 'icon.svg', 'cc.svg', 'notices.txt']) {
  await copyFile(name, 'dist/' + name)
}
await copyFile('../model/memory-policy.js','dist/memory-policy.js')
await copyFile('../model/theme.js','dist/theme.js')
await cp('../model/sounds','dist/sounds',{recursive:true})
// Serve ordinary SVG so the browser can open and zoom each sheet directly.
await mkdir('dist/charts')
for (const name of await readdir('charts')) {
  if (name.endsWith('.svgz')) {
    await writeFile('dist/charts/' + name.slice(0,-1), gunzipSync(await readFile('charts/'+name)))
  }
}
await copyFile('charts/captions.json','dist/charts/captions.json')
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
