// Both caches are lazy and bounded. Browser memory hints are approximate
// and optional. Leave room for a fresh pair of canvases and a GLB export.
export function canRetain(deviceGB = globalThis.navigator?.deviceMemory,
                          heap = globalThis.performance?.memory) {
  if (deviceGB && deviceGB < 4) return false
  if (heap?.jsHeapSizeLimit && heap.jsHeapSizeLimit - heap.usedJSHeapSize < 256 * 1024 * 1024) return false
  return !globalThis.document?.wasDiscarded
}
