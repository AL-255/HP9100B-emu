// Both the standalone viewer and the emulator embed the same inspector.
export function mountBoardUI() {
  const panel = document.createElement('div')
  panel.id = 'boardUI'
  panel.innerHTML = `<style>
  #boardTip,#inspector { position:fixed; z-index:2; background:#122f40f7; color:white;
    box-shadow:0 6px 24px #0e203129; border-radius:14px; padding:16px 18px }
  #boardTip { pointer-events:none; width:min(290px,calc(100% - 24px)) }
  #boardTip strong { font-size:15px }
  #boardTip b { display:inline-block; padding:3px 6px; color:#123746; background:#97edf5;
    border-radius:5px; margin-right:6px; font:700 13px monospace }
  #boardTip span { color:#99e7f2; display:block; margin-top:9px; font-size:12px }
  #inspector { text-align:center; top:19px; left:50%; transform:translateX(-50%);
    width:min(460px,calc(100% - 24px)); padding:10px 16px 14px }
  #inspector div { display:flex; align-items:center; gap:6px }
  #inspector button { font-size:22px; border-radius:7px; padding:4px 10px }
  #inspector button:hover { background:#ffffff26 }
  #inspector select { border:0; border-radius:7px; padding:8px; color:inherit; flex:1; min-width:0;
    font:bold 14px Arial,sans-serif; text-align:center; background:#254859; cursor:pointer }
  #inspector p,#boardTip p { display:block; margin:8px 0 0; color:#edf5fa; font-size:13px; line-height:1.45 }
  body[data-interface=panel] #boardUI { display:none }
  body[data-interface=model] #inspector { top:92px }
  @media(max-width:1000px) {
    body[data-interface=model] #views button { font-size:12px; padding:0 8px }
  }
  @media(max-width:400px) {
    body[data-interface=model] #views button { font-size:11px; padding:0 5px }
  }
  @media(max-width:1080px) { #inspector { top:76px } }
  @media(max-width:860px) { #inspector { top:66px } }
  @media(max-height:500px) {
    body[data-interface=model] #inspector { top:54px }
    #inspector { top:54px; padding:4px 10px 7px }
    #inspector p { font-size:12px; margin-top:4px; line-height:1.3 }
  }
</style>
<aside id="boardTip" hidden role="tooltip">
  <b></b><strong></strong><p></p><span>Click to inspect</span>
</aside>
<section id="inspector" aria-label="Circuit board viewer" hidden>
  <div>
    <button aria-label="Previous board">‹</button>
    <select aria-label="Circuit board"></select>
    <button aria-label="Next board">›</button>
    <button aria-label="Return to machine">×</button>
  </div>
  <p aria-live="polite"></p>
</section>
`
  document.body.append(panel)
  return panel
}
