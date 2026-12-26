// Pages serves .wasm as application/wasm. Support simple local servers too.
export async function compile(name) {
  const response = await fetch(new URL(name + '.wasm', import.meta.url))
  if (!response.ok) throw new Error('Unable to load ' + name)
  return response.headers.get('Content-Type') === 'application/wasm'
    ? WebAssembly.compileStreaming(response)
    : WebAssembly.compile(await response.arrayBuffer())
}
