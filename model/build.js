// Bundle the same viewer for file:// use, including the exporter and Three.js.
import { readFile, readdir, writeFile } from 'node:fs/promises'
import { build } from 'esbuild'

const sounds = {}
for (const file of await readdir('sounds')) {
  if (!file.endsWith('.wav')) continue
  sounds[file.slice(0,-4)] = 'data:audio/wav;base64,'+await readFile('sounds/'+file,'base64')
}
const bundle = await build({
  entryPoints: ['viewer.js'], bundle: true, minify: true, write: false,
  define: {EMBEDDED_SOUNDS:JSON.stringify(sounds)},
})
const license = await readFile('node_modules/three/LICENSE','utf8')
const template = await readFile('index.html','utf8')
const theme = await readFile('theme.js','utf8')
const html = template
  .replace('<script src="./theme.js"></script>', () => '<script>'+theme+'</script>')
  .replace(/<script type="importmap">[\s\S]*?<\/script>/, () => '<!--\n'+license+'-->')
  .replace('<script type="module" src="./viewer.js"></script>',
    () => '<script>'+bundle.outputFiles[0].text+'</script>')
await writeFile('HP9100B.html', html)
