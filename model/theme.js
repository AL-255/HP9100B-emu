// Resolve the backdrop before first paint, including in the offline viewer.
{
  const system = matchMedia('(prefers-color-scheme: dark)')
  const key = 'hp9100b:theme:' + new URL('.',location.href).pathname
  const root = document.documentElement
  let preference = 'system'
  try {
    const saved = localStorage.getItem(key)
    if (saved === 'light' || saved === 'dark') preference = saved
  } catch { /* Storage can be unavailable on file URLs. */ }

  function applyTheme() {
    const theme = preference === 'system' ? (system.matches ? 'dark' : 'light') : preference
    if (root.dataset.theme === theme) return
    root.dataset.theme = theme
    root.style.colorScheme = theme
    window.dispatchEvent(new Event('themechange'))
  }
  applyTheme()
  system.addEventListener('change',applyTheme)

  document.addEventListener('DOMContentLoaded',() => {
    const control = document.createElement('label')
    control.className = 'theme'
    control.innerHTML = `
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
        <path d="M12 2v2" />
        <path d="M14.837 16.385a6 6 0 1 1-7.223-7.222c.624-.147.97.66.715 1.248a4 4 0 0 0 5.26 5.259c.589-.255 1.396.09 1.248.715" />
        <path d="M16 12a4 4 0 0 0-4-4" />
        <path d="m19 5-1.256 1.256" />
        <path d="M20 12h2" />
      </svg>
      <select id="theme" aria-label="Theme" autocomplete="off">
        <option value="system">System</option>
        <option value="light">Light</option>
        <option value="dark">Dark</option>
      </select>`
    const select = control.querySelector('select')
    select.value = preference
    select.title = 'Theme: ' + select.selectedOptions[0].text
    select.onchange = () => {
      preference = select.value
      select.title = 'Theme: ' + select.selectedOptions[0].text
      applyTheme()
      // Return calculator shortcuts after pointer input, retaining keyboard focus.
      if (!select.matches(':focus-visible')) select.blur()
      try {
        if (preference === 'system') localStorage.removeItem(key)
        else localStorage.setItem(key,preference)
      } catch { /* Keep the choice for this session. */ }
    }
    document.querySelector('#mute')?.before(control)
  })
}

/* Lucide sun-moon icon - ISC License
Copyright (c) 2026 Lucide Icons and Contributors

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE. */
