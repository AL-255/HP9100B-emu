import {DEFAULT} from './pace.js'

// GitHub Pages projects can share an origin. Keep the save local to this
// installation, including when the calculator opens via index.html.
const key = 'hp9100b:machine:' + new URL('.',import.meta.url).pathname
const maxSaveLength = 65536

// Rebuild only front-panel commands. Worker scheduling, run budgets and
// automatic playback batches never come from browser storage.
function panelInput({type,id,value,level,enabled}) {
  if (type === 'key' && typeof id === 'string' && id.length <= 15) return {type,id}
  if (type === 'change') {
    const valid = id === 'digits' ? Number.isInteger(value) && value >= 0 && value <= 9
      : ['power','angle','format','mode'].includes(id) && typeof value === 'boolean'
    if (valid) return {type,id,value}
  }
  if (type === 'step' && ['main','control'].includes(level)) return {type,level}
  if (type === 'debug' && typeof enabled === 'boolean') return {type,enabled}
  if (type === 'finish') return {type}
  throw new Error('Invalid pending input')
}

function decode(text) {
  if (text.length > maxSaveLength) throw new Error('Oversized save')
  const {machine,position,unlimited,playing,level,pending=[]} = JSON.parse(text)
  if (!Array.isArray(pending) || (machine === null ? !pending.length : typeof machine !== 'string') ||
      !Number.isInteger(position) || position < 0 ||
      position > DEFAULT || typeof unlimited !== 'boolean' || typeof playing !== 'boolean' ||
      !['main','control'].includes(level)) throw new Error('Unrecognized save')
  const snapshot = machine === null ? null : Uint8Array.from(atob(machine),c => c.charCodeAt(0))
  return {snapshot,position,unlimited,playing,level,pending:pending.map(panelInput)}
}

async function requestPersistence() {
  try {
    const storage = navigator.storage
    return await storage?.persisted?.() || await storage?.persist?.()
  } catch {
    return false
  }
}

export function openStorage(report) {
  let store, saved, latest, timer, disabled = false
  let unreadable = false, protection
  function disable(message) {
    disabled = true
    clearTimeout(timer)
    report(message)
  }

  let text
  try {
    store = window.localStorage
    text = store.getItem(key)
  } catch {
    disable('This browser blocks local storage. Changes will be lost when you leave.')
  }
  function invalid() {
    unreadable = true
    report('The saved machine could not be read. Your next change will start a new save.')
  }
  if (text !== null && !disabled) {
    try { saved = decode(text) }
    catch { invalid() }
  }
  if (!disabled) requestPersistence().then(granted => {
    protection = granted
      ? 'This browser saves the machine locally with persistent storage enabled.'
      : 'This browser saves the machine locally but may remove it to free up space.'
    if (!disabled && !unreadable) report(protection)
  })

  // The entire record is about 2 KB. A synchronous write also works at
  // pagehide, when a worker round trip or an async transaction may be lost.
  function flush() {
    clearTimeout(timer)
    timer = undefined
    if (disabled || !latest) return
    try {
      // A background program or a delayed pagehide in an older tab must
      // not overwrite a newer program or undo a reset in another tab.
      if (store.getItem(key) !== text) {
        disable('Another tab changed the saved machine. Reload to use that copy and resume saving.')
        return
      }
      const {snapshot,...options} = latest
      // Null means the very first input arrived before firmware startup.
      const machine = snapshot === null ? null : btoa(String.fromCharCode(...snapshot))
      const record = JSON.stringify({machine,...options})
      if (record.length > maxSaveLength) throw new Error('Oversized save')
      store.setItem(key,record)
      text = record
      latest = undefined
      if (unreadable && protection) report(protection)
      unreadable = false
    } catch {
      disable('The browser could not save the machine. Check available space and site permissions.')
    }
  }
  function save(snapshot,options,immediate) {
    if (disabled) return
    latest = {snapshot,...options}
    if (immediate) flush()
    else timer ??= setTimeout(flush,1000)
  }
  document.addEventListener('visibilitychange',() => {
    if (document.hidden) flush()
  })
  window.addEventListener('pagehide',flush)

  function reset() {
    try {
      store.removeItem(key)
    } catch {
      report('Unable to delete the saved machine. Check browser permissions and try again.')
      return false
    }
    // In-flight worker replies and pagehide must not recreate the old save.
    disabled = true
    clearTimeout(timer)
    return true
  }
  return {saved,save,reset,invalid}
}
