// Only ship the browser app, firmware source and its exact runtime.
import {copyFile, mkdir, readFile, readdir, rm, writeFile} from 'node:fs/promises'
import {build} from 'esbuild'
import {fileURLToPath} from 'node:url'

process.chdir(fileURLToPath(new URL('.', import.meta.url)))
const read = path => readFile(path, 'utf8')
await rm('dist', {recursive: true, force: true})
await mkdir('dist/runtime', {recursive: true})
for (const name of ['index.html', 'style.css', 'worker.js', 'app.js', 'icon.svg', 'cc.svg', 'notices.txt']) {
  await copyFile(name, 'dist/' + name)
}
const font = 'node_modules/@fontsource/michroma/'
await copyFile(font + 'files/michroma-latin-400-normal.woff2', 'dist/michroma.woff2')
await copyFile(font + 'LICENSE', 'dist/michroma-license.txt')
for (const file of ['pyodide.mjs', 'pyodide.asm.mjs', 'pyodide.asm.wasm', 'python_stdlib.zip', 'pyodide-lock.json']) {
  await copyFile('node_modules/pyodide/' + file, 'dist/runtime/' + file)
}

const firmware = {'controller.py': await read('controller.py')}
for (const file of await readdir('../hp9100b')) {
  if (/\.(asm|py)$/.test(file)) firmware['hp9100b/' + file] = await read('../hp9100b/' + file)
}
await writeFile('dist/firmware.json', JSON.stringify(firmware))

// Keep the lid electronics, board inspector and exporter lazy in the Pages build.
await build({
  absWorkingDir: process.cwd(), entryPoints: ['../model/viewer.js'],
  format: 'esm', bundle: true, splitting: true, minify: true,
  outdir: 'dist', legalComments: 'inline'
})
await copyFile('../model/layout.js', 'dist/layout.js')
await copyFile('../model/node_modules/three/LICENSE', 'dist/three-license.txt')
console.log('Built firmware emulator with 3D and keypad views')
