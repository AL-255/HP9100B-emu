// Only ship the browser app, firmware source and its exact runtime.
import {access, copyFile, mkdir, readFile, readdir, rm, writeFile} from 'node:fs/promises'
import {build} from 'esbuild'
import {fileURLToPath} from 'node:url'

process.chdir(fileURLToPath(new URL('.', import.meta.url)))
const withModel = await access('../model/viewer.js').then(() => true, () => false)
const read = path => readFile(path, 'utf8')
await rm('dist', {recursive: true, force: true})
await mkdir('dist/runtime', {recursive: true})
for (const name of ['index.html', 'style.css', 'worker.js', 'app.js', 'icon.svg', 'notices.txt']) {
  await copyFile(name, 'dist/' + name)
}
for (const file of ['pyodide.mjs', 'pyodide.asm.mjs', 'pyodide.asm.wasm', 'python_stdlib.zip', 'pyodide-lock.json']) {
  await copyFile('node_modules/pyodide/' + file, 'dist/runtime/' + file)
}

const firmware = {'controller.py': await read('controller.py')}
for (const file of await readdir('../hp9100b')) {
  if (/\.(asm|py)$/.test(file)) firmware['hp9100b/' + file] = await read('../hp9100b/' + file)
}
await writeFile('dist/firmware.json', JSON.stringify(firmware))

// A checkout without the optional model can still run the full keypad.
if (withModel) {
  await build({
    entryPoints: ['../model/viewer.js'], format: 'esm', bundle: true, minify: true,
    outfile: 'dist/viewer.js', legalComments: 'inline'
  })
  await copyFile('../model/node_modules/three/LICENSE', 'dist/three-license.txt')
  const html = await read('index.html')
  await writeFile('dist/index.html', html.replace('<html lang="en">', '<html lang="en" data-model>'))
}
console.log('Built firmware emulator with ' + (withModel ? '3D and keypad views' : 'keypad view'))
