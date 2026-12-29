// Binary adapter for wasm/controller.c. All panel state belongs to the
// instance, including the ROMs, the keyboard cycle and debugger history.
const octal = Array.from({length:64}, (_,i) => i.toString(8).padStart(2,'0'))
const mainLabels = Array.from({length:512}, (_,i) => octal[i>>4]+octal[i&15])
const decoder = new TextDecoder()

function integer(n) {
  return Number.isInteger(n) && n >= 0 && n <= 0x7fffffff ? n : -1
}

export function createSimulator(module,maxBatch=20,runSlice=0) {
  if (integer(maxBatch) < 1) throw new RangeError('Expected a positive integer batch limit.')
  const {memory,panel_init,panel_dispatch,panel_save,panel_save_size,panel_restore} =
    new WebAssembly.Instance(module).exports
  const input = panel_init(maxBatch,runSlice)
  const bytes = new Uint8Array(memory.buffer)
  const words = new Uint32Array(memory.buffer)
  const halves = new Uint16Array(memory.buffer)

  // Key and switch names are ASCII and fit in id[16] including the NUL.
  function writeId(id) {
    if (id.length > 15 || id.includes('\0')) id = ''
    for (let i=0; i<id.length; ++i) bytes[input+i] = Math.min(id.charCodeAt(i),127)
    bytes[input+id.length] = 0
  }

  // Action numbers are enum Action. Preserve boolean vs integer values.
  function send(request) {
    const slice = request?.runSlice ?? -1 // UINT32_MAX selects the normal slice
    switch (request?.type) {
      case 'init': return panel_dispatch(0)
      case 'reset': return panel_dispatch(1)
      case 'change':
        if (typeof request.id !== 'string' || !('value' in request)) break
        writeId(request.id)
        if (typeof request.value === 'boolean') return panel_dispatch(2,+request.value,1,slice)
        return panel_dispatch(2,integer(request.value),0,slice)
      case 'key':
        if (typeof request.id !== 'string') break
        writeId(request.id)
        return panel_dispatch(3,0,0,slice)
      case 'debug':
        if (typeof request.enabled !== 'boolean') break
        return panel_dispatch(4,+request.enabled,0,slice)
      case 'step':
        if (request.level !== 'main' && request.level !== 'control') break
        return panel_dispatch(request.level === 'main' ? 5 : 6,
                              'count' in request ? integer(request.count) : 1, 0,
                              request.level === 'main' ? Math.max(0,integer(request.tickBudget)) : 0)
      case 'finish': return panel_dispatch(7)
      case 'resume': return panel_dispatch(8,0,0,slice)
    }
    return panel_dispatch(-1)
  }

  function text(p) {
    return p ? decoder.decode(bytes.subarray(p,bytes.indexOf(0,p))) : ''
  }

  function signals(p) {
    return p && bytes[p] ? text(p).split(' ') : []
  }

  function path(p,labels,compact) {
    // Path holds a 32-bit count followed by triples of 16-bit fields.
    const list = new Array(words[p>>2])
    let k = (p+4)>>1
    for (let i=0; i<list.length; ++i,k+=3) {
      const to = labels[halves[k+1]], branch = halves[k+2]
      list[i] = compact ? [labels[halves[k]],to,branch] : [to,branch]
    }
    return list
  }

  function dispatch(request) {
    // Snapshot has 34 wasm32 words, with ticks split low then high.
    const p = send(request)>>2
    const [z,y,x,message,low,high,error,busy,angle,fixed,power,run,digits,
      stepping,main,control,pc,active,branch,key,test,ops,lines,core,b,c,w,f,e,keyCode,
      paths,controlPath,mainPath,running] = words.subarray(p,p+34)
    const state = {
      rows:[text(z),text(y),text(x)],ticks:high*4294967296+low,error:!!error,
      settings:{angle:!!angle,format:!!fixed,power:!!power,mode:!!run,digits},
      flow:null,message:text(message),busy:!!busy,running:!!running
    }
    if (stepping) {
      state.flow = {
        main:mainLabels[main],control:octal[control],pc:mainLabels[pc],
        key:key ? text(key) : null,active:!!active,branch,
        registers:{b,c,w,f,e,key:keyCode},core:text(core),
        test:text(test),signals:signals(ops),lines:signals(lines)
      }
      if (paths) {
        const compact = paths === 2
        state.flow[compact ? 'edges' : 'trail'] = {
          control:path(controlPath,octal,compact),
          main:path(mainPath,mainLabels,compact)
        }
      }
    }
    return state
  }

  dispatch.save = () => {
    const start = panel_save()
    return bytes.slice(start,start+panel_save_size())
  }
  dispatch.restore = data => {
    if (!(data instanceof Uint8Array) || data.length !== panel_save_size()) return false
    bytes.set(data,panel_save())
    return !!panel_restore()
  }
  return dispatch
}
