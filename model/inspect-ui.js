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
  #inspector button:last-child { font-size:12px; white-space:nowrap; height:32px; background:#ffffff14 }
  #inspector button:last-child:hover { background:#ffffff26 }
  #inspector select { text-overflow:ellipsis }
  #rail { position:fixed; z-index:2; left:50%; transform:translateX(-50%); width:min(680px,95vw);
    padding:6px; background:#fffffff2; box-shadow:0 4px 18px #17262b15; border-radius:14px }
  #rail:not([hidden]) { display:flex; gap:5px; align-items:center }
  @media(prefers-reduced-motion:no-preference) {
    #rail { transition:opacity .22s }
    #inspector:not([hidden]) { animation:board-info .23s ease-out }
    @keyframes board-info { from { opacity:0; transform:translate(-50%,-7px) } }
  }
  #rail button { font:600 12px/1 monospace; flex:none; height:auto; padding:6px 5px;
    color:#33566b; border:1px solid transparent; background:#edf1f1; border-radius:8px }
  #rail button:hover { border-color:#85a6b4 }
  #rail button[aria-current=true] { background:#d2f0f5; border-color:#14708d; color:#12445a }
  [data-theme=dark] #rail { background:#26292cf5 }
  [data-theme=dark] #rail button { background:#373c40; color:#d7e8ef }
  [data-theme=dark] #rail button[aria-current=true] { background:#24536a; border-color:#93d8ec; color:white }
  #rail>button { font-size:23px; background:none; padding:10px 7px }
  #previews { display:flex; gap:5px; overflow-x:auto; scrollbar-width:none; overscroll-behavior-x:contain }
  #previews button { display:block; width:82px }
  #previews canvas { display:block; position:static; cursor:pointer; width:70px; height:39px;
    transform:scaleY(-1); touch-action:pan-x; margin-bottom:4px }
  #boardUI [hidden] { display:none }
  @media(max-width:600px) {
    #inspector { padding:8px 10px 10px }
    #inspector p { font-size:12px }
    #inspector select { font-size:12px; padding:6px 2px }
    #rail>button { padding:8px 4px }
    #previews button { width:68px }
    #previews canvas { width:56px; height:32px }
  }
  @media(max-height:500px) {
    #previews canvas { display:none }
    #rail,#rail>button { padding:2px }
    #inspector { width:min(650px,96vw) }
  }
</style>
<aside id="boardTip" hidden role="tooltip">
  <b></b><strong></strong><p></p><span>Click to inspect</span>
</aside>
<section id="inspector" aria-label="Circuit board viewer" hidden>
  <div>
    <select aria-label="Circuit board"></select>
    <button aria-label="Return to machine">Put back</button>
  </div>
  <p aria-live="polite"></p>
</section>
<nav id="rail" aria-label="Board gallery" hidden>
  <button aria-label="Previous board">‹</button>
  <div id="previews"></div>
  <button aria-label="Next board">›</button>
</nav>
`
  document.body.append(panel)
  return panel
}
