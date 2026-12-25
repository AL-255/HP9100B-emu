// Bundle the same viewer for file:// use, including the exporter and Three.js.
import { readFile, writeFile } from 'node:fs/promises'
import { build } from 'esbuild'

const bundle = await build({
  entryPoints: ['viewer.js'], bundle: true, minify: true, write: false,
})
const license = await readFile('node_modules/three/LICENSE','utf8')
const template = await readFile('index.html','utf8')
const html = template
  .replace(/<script type="importmap">[\s\S]*?<\/script>/, () => '<!--\n'+license+'-->')
  .replace('<script type="module" src="./viewer.js"></script>',
    () => '<script>'+bundle.outputFiles[0].text+'</script>')
await writeFile('HP9100B.html', html)
