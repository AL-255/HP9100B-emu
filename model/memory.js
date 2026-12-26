import * as THREE from 'three'
import { box, group, label, material, mesh, texture } from './parts.js'
import { drawLaminate } from './pcb.js'

// Registration marks and population are from the PA4TIM photographs
// ControlCoreSet.jpg and ControlCoreSetdetail.jpg. Douglas Jones' measurements
// of the 9100B core module give the board spacing, headers and core geometry.
// Coordinates in the population lists below are pixels in the first photograph.
const width = 252, height = 114, installed = 70/height

// Correct the taper and slight rotation of each card separately. Both
// registered boards then have their connector edge at local Y=0.
function register(driver) {
  return (x,y) => {
    const t = driver ? (y-301-.011*x)/301 : (y-.015*x)/278
    const left = driver ? 30-19*t : 52-20*t
    const span = driver ? 628+48*t : 601+39*t
    return [(x-left)*width/span,(1-t)*height]
  }
}

export function addMemory(frame) {
  const silver = material(0xe2e0d3,.24,.62)
  const tin = material(0xf2f2ec,.17,.72)
  const nickel = material(0x979688,.32,.52)
  const gold = material(0xe6bb68,.29,.56)
  const red = material(0xae2921,.21,.14)
  const orange = material(0xc94820,.22)
  const black = material(0x252127,.41)
  const ivory = material(0xf0ead3,.44)
  const lilac = material(0x826775,.43)
  const ceramic = material(0x518f8e,.45)
  const carbon = material(0x884021,.37)
  const blue = material(0x547594,.43)
  const plastic = material(0x15666a,.37)
  const unit = new THREE.BoxGeometry()
  const rod = new THREE.CylinderGeometry(1,1,1,7)
  const round = new THREE.CylinderGeometry(1,1,1,14)
  const turn = (profile,n=12) => new THREE.LatheGeometry(
    profile.map(([r,y])=>new THREE.Vector2(r,y)),n)
  // Rolled flange, drawn can, translucent red lacquer over the metal cap.
  const can = turn([[2.47,0],[2.47,.42],[2.08,.52],[2.08,4.55],[1.92,4.81],[0,4.81]],16)
  const paint = turn([[1.84,0],[1.82,.13],[1.46,.22],[0,.26]],16)
  const bead = turn([[.1,-1.74],[.24,-1.69],[.29,-1.2],[.49,-.87],[.77,-.69]],7)
  const dipped = turn([[0,-7.25],[1.45,-7],[2.02,-6.28],[2.18,-4.7],
    [2.22,3.9],[2.04,5.81],[1.5,6.81],[0,7.13]],12)
  const upright = Math.PI/2

  // Build only one instanced mesh for each kind of repeated part on a card.
  function hardware(parent) {
    const batches = new Map(), pose = new THREE.Object3D()
    function add(shape,mat,x,y,z,sx=1,sy=1,sz=1,rx=0,rz=0) {
      if (!batches.has(shape)) batches.set(shape,new Map())
      const types = batches.get(shape)
      if (!types.has(mat)) types.set(mat,[])
      pose.position.set(x,y,z)
      pose.scale.set(sx,sy,sz)
      pose.rotation.set(rx,0,rz)
      pose.updateMatrix()
      types.get(mat).push(pose.matrix.clone())
    }
    function pin(mat,x,y,z,r,h) {
      add(r>1 ? round : rod,mat,x,y,z,r,h,r,upright)
    }
    function finish() {
      for (const [shape,types] of batches) {
        for (const [mat,matrices] of types) {
          const batch = new THREE.InstancedMesh(shape,mat,matrices.length)
          matrices.forEach((m,i)=>batch.setMatrixAt(i,m))
          batch.castShadow = batch.receiveShadow = true
          parent.add(batch)
        }
      }
    }
    return {add,pin,finish}
  }

  // Front and rear contacts of the core module share one drilling pattern.
  const header=[]
  for (const x of [-25.4,25.4]) {
    for (let i=0;i<10;i++) header.push([x,36.8-i*2.54])
  }
  for (let i=0;i<21;i++) header.push([2.54*(i-10),-45])
  for (const x of [-21.6,2.54]) {
    for (let i=0;i<8;i++) header.push([x+i*2.54,45])
  }

  function main(driver) {
    const id = driver ? 'B3' : 'B4'
    const title = driver ? 'Core address drivers' : 'Core sense and inhibit'
    const part = group(frame,id+' '+title,driver?22:38,44,-207)
    part.rotation.y = -upright
    part.scale.y = installed
    part.userData.card = {id,title,face:'-X',expandY:1/installed,description:driver
      ? 'The two orange rows contain 52 capacitors. The drivers select one of 20 rows and one of 32 columns in magnetic memory.'
      : 'Six channels detect bits as the cores switch. Each inhibit driver controls which value is written back after a read.'}
    const {add,pin,finish} = hardware(part)
    const point = register(driver)
    const pads=[],shadows=[]
    function drill(x,y,h,r=.21) {
      pads.push([x,y])
      pin(tin,x,y,h/2,r,h+.1)
      add(bead,tin,x,y,0,1,1,1,upright)
    }
    function link(x,y,dx,dy) {
      const [u,v]=point(x,y),[a,b]=point(x+dx,y+dy)
      add(rod,tin,(u+a)/2,(v+b)/2,1.83,.26,Math.hypot(a-u,b-v),.26,0,-Math.atan2(a-u,b-v))
      drill(u,v,1.86)
      drill(a,b,1.86)
    }
    function transistor(x,y,big=false) {
      const [u,v] = point(x,y)
      const s = big ? 1.75 : 1
      const rise = big ? 1.4 : 2.15
      for (const [dx,dy] of [[-1.08,-.65],[1.08,-.65],[0,1.26]]) drill(u+s*dx,v+s*dy,rise+.3)
      add(can,silver,u,v,rise,s,big?1.39:1,s,upright)
      add(unit,nickel,u-1.7*s,v-1.72*s,rise+.23,1.1*s,.86*s,.4,0,.78)
      if (!big) add(paint,red,u,v,rise+4.82,1,1,1,upright)
      else {
        pin(nickel,u,v,rise+6.71,2.96,.13)
        for (const dx of [-1.1,0,1.1]) add(unit,silver,u+dx,v,rise+6.8,.33,2.6,.1)
      }
      shadows.push([u,v,s*2.52,s*2.52])
    }
    // Horizontal and vertical through-hole parts. The lead bends to the
    // board past the coloured bands, continuing through to the solder side.
    function axial(x,y,body=carbon,along=false,length=5.25,r=.9) {
      const [u,v] = point(x,y)
      const z = 1.18+r
      const span = length+3.65
      const orientation = along ? upright : 0
      const cylinder = (mat,off,radius,len) => add(radius>1 ? round : rod,mat,
        u+(along?off:0),v+(along?0:off),z,radius,len,radius,0,orientation)
      cylinder(tin,0,.235,span)
      cylinder(body,0,r,length)
      for (const side of [-1,1]) {
        const a=side*span/2
        drill(u+(along?a:0),v+(along?0:a),z)
      }
      if (body===silver) {
        cylinder(nickel,length*.42,r+.04,.54)
        cylinder(tin,-length*.46,r+.04,.23)
      } else {
        cylinder(black,-length*.31,r+.045,.61)
        cylinder(body===blue ? gold : red,0,r+.047,.49)
        cylinder(body===carbon ? gold : black,length*.27,r+.047,.56)
      }
      shadows.push([u,v,along?length*.6:r+.4,along?r+.4:length*.6])
    }
    function capacitor(x,y,lean) {
      const [u,v] = point(x,y)
      add(dipped,orange,u,v,4.6,1,1,1.42,0,lean)
      for (const dy of [-5.4,5.4]) drill(u,v+dy,4.3,.26)
      shadows.push([u,v,2.65,7.42])
    }
    function jumper(...points) {
      const coords = points.map(([x,y,z])=>new THREE.Vector3(...point(x,y),z))
      const spline = new THREE.CatmullRomCurve3(coords)
      mesh(part,new THREE.TubeGeometry(spline,24,.67,8),lilac)
      for (const p of [coords[0],coords.at(-1)]) drill(p.x,p.y,p.z)
    }
    function handle(x,y,sign) {
      const [u,v] = point(x,y)
      const flap = [[-2,-1],[-1.2,-2.1],[.7,-2.3],[2.3,-.6],[2.5,5.3],[1.1,18],[.1,18],[-2.3,4.3]]
      const shape = new THREE.Shape(flap.map(([a,b])=>new THREE.Vector2(a*sign,b)))
      const geometry = new THREE.ExtrudeGeometry(shape,{depth:2.15,bevelThickness:.28,
        bevelSize:.27,bevelSegments:2})
      mesh(part,geometry,ivory,u,v,1.05).rotation.z=!driver&&sign===1 ? -1.32 : sign<0 ? .15 : .22
      pin(silver,u,v,1.07,.92,5.1)
      pin(nickel,u,v,3.69,.51,.12)
    }
    if (driver) {
      populateDrivers({transistor,capacitor,axial,link,jumper,handle,blue,black,silver})
    } else {
      populateSense({transistor,axial,link,handle,black,ceramic,silver})
      for (const [x,y] of header) drill(150+x,57+y,1.2)
    }
    laminate(part,driver,pads,shadows)
    finish()
    return part
  }
  main(true)
  const sense = main(false)
  const core = group(sense,'Core Magnetic core plane',150,57,8.56)
  const posts = hardware(core)
  function solder(x,y) {
    posts.pin(gold,x,y,-3.6,.33,10)
    posts.add(bead,tin,x,y,0,1,1,1,-upright)
  }
  for (const [x,y] of header) solder(x,y)
  posts.finish()
  addCorePlane(core)
  const bridge = group(frame,'Bridge Memory interconnect',30,120,-57)
  bridge.rotation.x = -upright
  const sockets = hardware(bridge)
  const bridgeBoard = material(0xffffff,.42,.18)
  bridgeBoard.map = texture(310,820,bridgeFinish)
  box(bridge,bridgeBoard,31,82,1.4,0,0,0)
  label(bridge,'0911-66568 REV A',20,2.7,0,38.9,.74,'#f6d292')
  label(bridge,'0911-66568 REV A',20,2.7,0,-38.9,-.74,'#f6d292').rotation.x=Math.PI
  for (const x of [-8,8]) {
    box(bridge,plastic,11,73.5,8.8,x,0,-5.15,.7)
    box(bridge,black,2.3,71,.25,x,0,-9.6)
    for (let i=0;i<18;i++) {
      const y=(i-8.5)*3.97
      for (const side of [-1,1]) {
        const u=x+side*2.35
        sockets.add(unit,black,u,y,-9.58,2.3,2.6,.26)
        sockets.add(unit,gold,u,y,-9.7,1.4,1.74,.28)
        sockets.add(unit,gold,x+side*1.33,y,-9.61,.72,1.74,.68)
        sockets.add(rod,gold,u,y-.8,-9.79,.24,1.4,.24,0,upright)
        sockets.add(bead,tin,u,y,0,1.28,1,1.28,-upright)
      }
    }
  }
  sockets.finish()
}

function populateDrivers({transistor,capacitor,axial,link,jumper,handle,blue,black,silver}) {
  handle(27,404,-1)
  handle(665,394,1)
  const rows = [
    [424,[41,61,80,99,118,137,155,174,194,212,231,250,269,287,307,325,345,365,382,403,422,441,459,478,497,521,544,566,588,611,634]],
    [451,[40,58,78,97,116,136,153,172,192,209,227,248,266,286,305,324,345,364,384,402,418,440,458,477,496,517,537,556,574,594,612,635,655]],
    [484,[67,109,130,151,170,187,208,227,245,265,287,305,324,342,361,382,401,419,437,458,478,500,517,537,555,575,594,614,635,656]]
  ]
  for (const [y,positions] of rows) {
    for (const x of positions) transistor(x,y+.011*x)
  }
  for (const [x,y] of [[66,505],[103,514],[124,515],[45,528],[66,528]]) transistor(x,y)
  const top = [35,47,60,78,91,108,119,136,152,164,177,191,205,224,237,252,
    266,282,298,313,327,340,358,370,386,402,417,432,446,463,476,491]
  const bottom = [254,268,291,305,321,336,352,368,381,394,412,428,444,456,471,489,505,520,534,552]
  for (const [xs,y] of [[top,360],[bottom,522]]) {
    xs.forEach((x,i)=>{
      const v=y+.011*x
      capacitor(x,v,((i*11)%7-3)*.013)
      if (i%3===1) axial(x-2,v+31,blue,false,7,1.23)
      else link(x-1,v+18,i%2 ? -3 : 1,27)
    })
  }
  for (const [x,y] of [[499,395],[511,395],[526,395],[539,395],[552,395],[565,395],
      [577,395],[588,395],[600,395],[612,395],[626,395],[644,395],
      [542,353],[556,353],[571,353],[587,353],[602,353],[616,353],[629,353]]) {
    axial(x,y,x===571?black:undefined)
  }
  for (const x of [34,45,56,67,108,119,132,146,159,172,184,196,207,218,228,240,251,263]) {
    axial(x,551,x%3===0 ? blue : undefined)
  }
  for (let i=0;i<11;i++) {
    const x=561+i*9.7
    axial(x,559)
    axial(x,528,i===10?blue:undefined)
  }
  axial(524,352,silver,false,10,1.4)
  axial(44,492,black,true)
  axial(92,515,black,false,24,1.2)
  jumper([502,343,2],[516,333,6],[536,330,6],[550,347,6],[543,369,5],[503,368,1.5])
  jumper([642,371,1.5],[638,356,5],[622,356,6],[614,380,7],[625,401,6],[644,407,2])
  jumper([639,511,1.5],[656,508,5],[667,520,6],[662,536,5],[650,539,2])
  for (let i=0;i<12;i++) {
    const x=144+i*9
    if(i%3===1) axial(x,516,black,false,4.9,.8)
    else link(x,511,6,18)
  }
}

function populateSense({transistor,axial,link,handle,black,ceramic,silver}) {
  handle(49,97,-1)
  handle(660,94,1)
  // Each bit slice has a sense amplifier and an inhibit driver either
  // side of the central Ampex assembly. The right bank is mirrored.
  for (let i=0; i<3; i++) {
    for (const right of [false,true]) {
      const a=right ? 625-i*1.5 : 204-i*3
      const dir=right ? -1 : 1
      const y=31+i*65+(right?5:0)
      const x=t=>a+dir*t
      for (const b of [0,22]) {
        const v=y+b
        for (const offset of [0,52,105]) transistor(x(offset),v+1.5*offset/52)
        axial(x(26),v+1,undefined,true)
        axial(x(79),v,ceramic,true,7.4,.95)
      }
      transistor(x(49),y+44)
      transistor(x(71),y+44,true)
      axial(x(25),y+44,undefined,true)
      axial(x(99),y+48,undefined,true)
      axial(x(-3),y+44,black,false,4.7,.95)
      axial(x(119),y+18,silver,false,8.2,1.3)
      link(x(66),y+13,dir*25,0)
      link(x(29),y+32,dir*22,0)
    }
  }
  for (const [x,y] of [[98,98],[99,126],[98,168],[98,196]]) transistor(x,y)
  for (const [x,y] of [[73,99],[73,120],[72,145],[71,164],[73,189],[71,218],
      [139,53],[137,69],[137,82],[137,96],[136,113],[135,127],[135,139],
      [132,158],[132,189],[132,201],[132,211],[132,221],
      [163,178],[180,48],[177,113],[171,176],[636,122],[636,186]]) {
    const glass = x>=163
    axial(x,y,glass ? black : x<=73&&y%2 ? silver : undefined,!glass,glass ? 7 : 5.4)
  }
  for (const x of [211,263,296,492,525]) axial(x,229,silver,true,8.4,1.25)
  for (const x of [571,616]) for (const y of [235,253]) axial(x,y,undefined,true,5.2,.84)
  axial(529,245,black,false,4.2,1.25)
}

// The plated tongues differ in width and in their unpopulated positions.
function laminate(part,driver,pads,shadows) {
  const crown = driver
    ? [[240,114],[197,114],[197,106],[187,106],[187,114],[115,114],[115,106],
       [104,106],[104,114],[78,114],[78,106],[40,106]]
    : [[238,114],[196,114],[196,106],[185,106],[185,114],[115,114],[115,106],
       [104,106],[104,114],[80,114]]
  const right = driver ? 233 : 231.5
  const edge = [[0,7],[30,7],[30,1.5],[31.5,0],[95,0],[96,1.5],[96,7],
    [165,7],[165,1.5],[166.5,0],[right-1.5,0],[right,1.5],[right,7],[252,7],[252,82],
    ...crown,[0,98]]
  const shape = new THREE.Shape(edge.map(([x,y])=>new THREE.Vector2(x,y)))
  const geometry = new THREE.ExtrudeGeometry(shape,{depth:1.22,bevelEnabled:true,
    bevelSize:.1,bevelThickness:.1,bevelSegments:1})
  geometry.translate(0,0,-.61)
  const {normal,position,uv} = geometry.attributes
  for (let i=0;i<uv.count;i++) {
    const nz=normal.getZ(i)
    const y=Math.abs(nz)>.8 ? position.getY(i)+(nz<0 ? 116 : 0) : 115
    uv.setXY(i,position.getX(i)/width,y/230)
  }
  const board = material(0xffffff,.61,.67)
  const pixels = document.createElement('canvas')
  const rate=6
  pixels.width=rate*width
  pixels.height=rate*230
  const ctx=pixels.getContext('2d',{willReadFrequently:true})
  ctx.fillStyle='#9baf88'
  ctx.fillRect(0,0,pixels.width,pixels.height)
  for (const back of [true,false]) {
    ctx.save()
    ctx.setTransform(rate,0,0,-rate,0,rate*(back ? 114 : 230))
    ctx.beginPath()
    ctx.rect(0,0,width,height)
    ctx.clip()
    drawLaminate(ctx,width,height,back)
    ctx.fillStyle=back ? '#3a4b5b55' : '#38313fa1'
    ctx.fillRect(0,0,width,height)
    const gold = ctx.createLinearGradient(0,0,width,30)
    gold.addColorStop(0,'#efc461')
    gold.addColorStop(.43,'#ffe6a4')
    gold.addColorStop(.76,'#d4a446')
    gold.addColorStop(1,'#ffdd90')
    ctx.fillStyle=gold
    drawCopper(ctx,driver,back,gold)
    ctx.fillStyle=gold
    for (const [x,y] of pads) {
      ctx.beginPath()
      ctx.arc(x,y,.88,0,Math.PI*2)
      ctx.fill()
    }
    if (back) { ctx.restore(); continue }
    ctx.fillStyle='#0e1121'
    for (const [x,y,w,h] of shadows) {
      for(let i=0;i<4;i++) {
        ctx.globalAlpha=.17-.031*i
        ctx.beginPath()
        ctx.ellipse(x+.18,y-.36,w+.55*i,h+.55*i,0,0,Math.PI*2)
        ctx.fill()
      }
    }
    ctx.globalAlpha=1
    const x=driver?201:4, y=driver?109:97
    ctx.translate(x,y)
    ctx.scale(1,-1)
    ctx.fillStyle='#ffe29d'
    ctx.lineWidth=.34
    ctx.strokeStyle=gold
    ctx.strokeRect(0,-1.9,7.5,4.7)
    ctx.font='bold italic 4.5px serif'
    ctx.fillText('hp',1,1.76)
    ctx.font='bold 2.1px monospace'
    ctx.fillText('MADE IN U.S.A.',9,.1)
    ctx.fillText(driver?'09100-66553 REV C':'09100-66554 REV B',9,2.7)
    ctx.restore()
  }
  board.map = new THREE.CanvasTexture(pixels)
  board.map.colorSpace=THREE.SRGBColorSpace
  board.map.anisotropy=8
  const foil = document.createElement('canvas')
  foil.width=pixels.width/2
  foil.height=pixels.height/2
  const mask=foil.getContext('2d',{willReadFrequently:true})
  mask.drawImage(pixels,0,0,foil.width,foil.height)
  const img=mask.getImageData(0,0,foil.width,foil.height)
  for (let i=0;i<img.data.length;i+=4) {
    const metal=img.data[i]>126
    img.data[i]=255
    img.data[i+1]=metal?108:211
    img.data[i+2]=metal?178:26
  }
  mask.putImageData(img,0,0)
  board.metalnessMap=board.roughnessMap=new THREE.CanvasTexture(foil)
  mesh(part,geometry,board)
}

function addCorePlane(core) {
  const epoxy = material(0xffffff,.48,.13)
  epoxy.map = texture(570,960,(ctx,w,h)=>{
    ctx.fillStyle='#aba065'
    ctx.fillRect(0,0,w,h)
    ctx.fillStyle='#826739'
    for (let i=0;i<24;i++) {
      const x=32+22*i
      ctx.fillRect(x,49,5,h-96)
      ctx.fillRect(x,16,10,34)
    }
    ctx.save()
    ctx.filter='blur(6px)'
    ctx.strokeStyle='#483d31'
    ctx.lineWidth=26
    for(const x of [69,391]) {
      ctx.strokeRect(x,105,100,347)
      ctx.strokeRect(x,514,100,347)
    }
    ctx.strokeStyle='#45382c'
    ctx.lineWidth=15
    ctx.strokeRect(119,109,322,749)
    ctx.restore()
    ctx.fillStyle='#8a7943bd'
    ctx.fillRect(0,0,w,h)
    const grain=ctx.getImageData(0,0,w,h)
    let seed=71
    for(let i=0;i<grain.data.length;i+=4) {
      seed=Math.imul(seed,1664525)+1013904223|0
      for(let c=0;c<3;c++) grain.data[i+c]+=seed>>29
    }
    ctx.putImageData(grain,0,0)
    // The stamped identification in the photographed Ampex assembly.
    ctx.translate(w/2,h/2)
    ctx.rotate(-Math.PI/2)
    ctx.fillStyle='#8365337d'
    ctx.fillRect(-173,-94,348,191)
    ctx.fillStyle='#181711'
    ctx.textAlign='center'
    ctx.font='bold 38px monospace'
    ctx.fillText('AMPEX',0,-53)
    ctx.fillText('P/N 3250664-01',0,-7)
    ctx.fillText('F',-38,39)
    ctx.fillText('S/N FA 2107',0,81)
  })
  box(core,epoxy,57,96,1.42,0,0,0)
  const shield = new THREE.MeshPhysicalMaterial({
    color:0xffefcc,roughness:.28,transparent:true,opacity:.18,depthWrite:false
  })
  box(core,shield,56,95,.59,0,0,.93,.25).castShadow=false
  // Six patches are mounted on the underside of the memory daughterboard.
  const winding = material(0xffffff,.43,.23)
  winding.map = texture(400,512,(ctx,w,h)=>{
    ctx.fillStyle='#3e3129'
    ctx.fillRect(0,0,w,h)
    for(let i=0;i<20;i++) {
      ctx.fillStyle='#bf724d'
      ctx.fillRect(i*20+9,0,2,h)
    }
    for(let j=0;j<32;j++) {
      ctx.fillStyle='#db9f54'
      ctx.fillRect(0,j*16+7,w,2)
      for(let i=0;i<20;i++) {
        ctx.beginPath()
        ctx.ellipse(i*20+10,j*16+8,6.8,3.9,(i+j)%2 ? .72 : -.72,0,2*Math.PI)
        ctx.lineWidth=3.8
        ctx.strokeStyle='#100d0d'
        ctx.stroke()
        ctx.lineWidth=1.4
        ctx.strokeStyle='#6f645b'
        ctx.stroke()
      }
    }
  })
  for(const x of [-10.55,10.55]) {
    for(const y of [-27.8,0,27.8]) box(core,winding,20.45,27,.86,x,y,-1.13)
  }
  box(core,shield,45,85,.8,0,0,-2.09,.35).castShadow=false
}

function bridgeFinish(ctx,w,h) {
  drawLaminate(ctx,w,h)
  ctx.fillStyle='#464b41aa'
  ctx.fillRect(0,0,w,h)
  ctx.lineWidth=5
  ctx.strokeStyle='#dcc382'
  for(let i=0;i<18;i++) {
    const y=410+(i-8.5)*39.7
    for(const x of [51,98,212,259]) {
      ctx.beginPath()
      ctx.arc(x,y,10,0,2*Math.PI)
      ctx.stroke()
    }
  }
}

// Vector artwork digitized in the photograph's own coordinate system.
// Store vertices before rectification so that solder pads, parts and copper
// all use the same registration. A run stops where it disappears from view.
function drawCopper(ctx,driver,back,gold) {
  // Douglas Jones' four orthogonal photos, XYselectA/B and CoreSenseA/B.
  // Anchor both ends of each long edge independently. The B views are
  // mirror images in local X. Their copper is covered with green resist.
  function at(x,y) {
    if (driver) {
      if (!back) {
        const t=(y-222+x*.002)/592
        return [(x-23+9*t)*width/(1311+26*t),(1-t)*height]
      }
      const t=(y-219+x*.007)/590
      return [(1340+7*t-x)*width/(1310+19*t),(1-t)*height]
    }
    if (!back) {
      const t=(y-253+x*.008)/579
      return [(x-33-9*t)*width/(1296+t),(1-t)*height]
    }
    const t=(y-282+x*.005)/586
    return [(1338-8*t-x)*width/(1320-6*t),(1-t)*height]
  }
  const color=back?'#8dbf78':gold
  ctx.lineJoin='round'
  ctx.lineCap='round'
  ctx.fillStyle=gold
  const eyes=[]
  function path(coords) {
    ctx.beginPath()
    for(let i=0;i<coords.length;i+=2) ctx.lineTo(...at(coords[i],coords[i+1]))
  }
  function stroke(size,...coords) {
    path(coords)
    ctx.lineWidth=size+.17
    ctx.strokeStyle='#271b1599'
    ctx.stroke()
    ctx.lineWidth=size
    ctx.strokeStyle=color
    ctx.stroke()
  }
  const line=stroke.bind(null,.78), heavy=stroke.bind(null,1.53), bus=stroke.bind(null,2.84)
  function fill(...coords) {
    path(coords)
    ctx.closePath()
    ctx.fill()
  }
  // The 22-position bottom connectors have different vacant fingers.
  // Measure the top of each pad, allowing for the tilted board outline.
  function comb(x,y,pitch,count,skip=[],top=false,holes=[]) {
    for (let i=0;i<count;i++) {
      if (skip.includes(i)) continue
      const [u,v]=at(x+pitch*i,y)
      const half=top?1.31:1.065
      ctx.fillRect(u-half,v,2*half,(top?height:0)-v)
      ctx.beginPath()
      ctx.arc(u,v,half,0,Math.PI*2)
      ctx.fill()
      if (holes.includes(i)) eyes.push([u,v])
    }
  }
  if (driver && back) {
    comb(1169,768,-15.73,22,[12,17])
    comb(465,774,-15.95,22)
    comb(897,242,-19.6,4,[],true,[0,1,2,3])
    comb(732,250,-19.56,18,[],true,[17])
  } else if (driver) {
    comb(189,779,15.9,22,[12,17])
    comb(905,780,15.95,22)
    comb(463,252,19.66,4,[],true)
    comb(628,252,19.62,18,[],true,[16])
  } else if (back) {
    comb(1158,833,-15.48,22,[2])
    comb(460,836,-15.61,22,[12,13])
    comb(732,316,-19.65,18,[],true)
  } else {
    comb(210,799,15.48,22,[2])
    comb(900,798,15.56,22,[12,13])
    comb(633,283,19.24,18,[],true)
  }
  ctx.fillStyle=color
  if (driver && back) driverRear(line,heavy,bus)
  else if (driver) driverCopper(line,heavy,bus)
  else if (back) senseRear(line,heavy,bus,fill)
  else senseCopper(line,heavy,bus)
  ctx.fillStyle='#322c20'
  for(const [x,y] of eyes) {
    ctx.beginPath()
    ctx.arc(x,y,.56,0,Math.PI*2)
    ctx.fill()
  }
}

function senseCopper(l,h,b) {
  // Wide edge plating and the two asymmetric fingers flanking the low cutout.
  h(209,803,209,790,54,790,54,702,76,694,76,634,64,634)
  h(226,800,218,788,202,788)
  h(258,801,232,776,137,776,137,755)
  h(274,801,239,766,166,766,135,739,76,739,76,756)
  h(289,801,246,765,216,765)
  h(306,800,290,782,275,751)
  h(320,800,321,775,275,733)
  l(335,800,329,793,329,768)
  for (const x of [348,363,379,395]) l(x,800,x-9,787,x-9,737)
  l(413,800,403,789,405,769,482,769,491,778)
  l(430,800,429,781,476,781,476,790)
  l(504,800,507,789,585,788,600,780,614,780)
  l(519,800,520,785)
  l(535,800,545,790,586,790)

  // Left edge, the axial parts beside the handle, and the two collector buses.
  h(159,451,194,417,194,341,334,292,389,282,484,282,505,286,544,286)
  h(229,340,337,302,393,291,483,291,502,296,531,296,545,305)
  b(234,357,340,357,353,342,387,342,403,331)
  h(75,428,75,468,142,468,153,453,193,453,193,506,150,506,150,472)
  h(75,490,133,506)
  h(76,527,121,527)
  h(140,550,165,579,208,597,244,597)
  h(167,525,196,580,243,580,243,510,243,489,311,489)
  h(83,570,121,594,151,623)
  h(155,671,175,657,175,632)
  h(141,696,185,657,185,617,217,608)
  h(178,685,202,661,202,635,210,627,277,627,295,643,295,704,302,710,
    341,710,353,706,371,706,381,714)
  h(264,574,264,600,290,600)
  h(277,586,299,586,311,605,311,648)
  h(320,651,307,663,307,698,342,698,355,695,377,695,400,719)
  l(76,716,206,716,206,681,223,681,223,653,210,653)
  l(205,735,205,694,222,694,222,752,206,752)
  l(274,652,282,659,282,705,293,725,347,735,347,750)
  l(274,673,287,684,287,714,296,720,336,721,354,715,367,715,381,725)

  // Three sense stages either side of the memory, on a common 140 px pitch.
  for(const dy of [0,140,280]) {
    function run(...p) { l(...p.map((v,i)=>i%2?v+dy:v)) }
    function wide(...p) { h(...p.map((v,i)=>i%2?v+dy:v)) }
    run(273,389,284,383,357,383,357,353,372,353)
    run(313,394,395,394,403,382,535,382)
    wide(313,414,460,414,481,420,553,420)
    run(392,305,459,305)
    run(383,330,397,326,460,326)
    run(396,363,466,363,484,371,540,371)
    wide(469,339,468,314,482,310,494,335,572,335,589,349)
    wide(497,315,578,315,588,326)
    run(569,363,590,374,630,385)
    run(596,310,610,325,629,360)
    run(972,373,1005,361,1032,360)
    run(977,418,1015,399,1035,409,1092,409)
    run(1007,345,1022,325,1129,325,1129,310)
    run(1013,309,1021,315,1114,315)
    run(1146,338,1167,338,1167,294,1213,294)
    wide(1116,385,1135,375,1170,375,1187,384,1220,384,1229,393)
    wide(1129,409,1225,409)
  }
  h(263,475,308,475,320,447,372,420)
  h(330,486,343,453,374,444)
  h(397,428,455,428,479,436,539,436,550,444)
  h(383,574,464,574,480,579,544,579)
  h(395,709,582,709,591,699,643,699)
  b(390,734,622,734,660,703,670,703)
  h(398,744,646,744,661,730)
  h(390,752,649,752,667,739)
  l(631,253,657,286,666,327)
  h(644,362,656,392,656,454,668,461)
  h(628,345,645,391,645,461,669,473)
  h(646,486,666,498)
  h(641,628,654,565,668,552)
  h(643,694,656,585,668,565)
  h(948,459,960,452,960,375,971,366,972,319)
  h(948,447,952,410,958,401,958,355,969,343)
  h(947,479,961,470)
  h(948,499,962,493)
  h(946,523,956,523,971,549)
  h(948,562,970,577)
  h(948,582,963,599,963,670,976,689)
  h(947,600,954,613,954,682,968,693)

  // Right perimeter and the bottom fan, including the two blank positions.
  h(1113,297,1126,285,1233,285,1233,346)
  h(1194,314,1194,369,1241,375,1241,411,1272,449,1272,568,
    1282,581,1282,636,1302,636,1302,679,1271,679,1258,690)
  h(1262,368,1251,381,1251,405,1284,441,1284,511,1274,524)
  h(1293,384,1304,392,1304,502,1292,526)
  h(1198,463,1198,510,1237,515,1262,515,1262,450)
  h(1292,545,1313,550,1313,695,1326,707,1326,781,1318,781)
  h(1201,600,1201,650,1262,650,1262,526)
  h(1222,599,1222,637)
  h(948,700,1036,700,1042,694,1122,694,1130,690,1238,690,1263,668,1292,668)
  h(948,710,1037,710,1047,703,1117,703,1129,698,1244,698,1255,686)
  h(948,719,1037,719,1048,712,1121,712,1133,706,1245,706)
  for(const x of [952,968,984,999,1015]) h(x,798,945,798-(x-945))
  h(1030,798,1009,769,977,752,951,736)
  h(1046,798,1026,763,1019,763)
  h(1061,798,1034,748,1034,734,1048,722,1127,722,1134,716,1164,716)
  h(1076,798,1076,779,1069,750)
  h(1047,751,1058,777,1131,777,1155,768)
  h(1096,759,1120,741,1163,741)
  for(const y of [735,755,776]) h(1178,y,1298,y,1313,y+7)
  for(const x of [1165,1181,1197,1213]) l(x,798,x+17,778)
}

function senseRear(l,h,b,f) {
  // Insulated wide power distribution and shielded module footprint.
  b(137,296,295,296,295,394,352,440,364,440,385,430)
  b(361,440,408,560,408,694,398,700)
  b(238,836,242,776,165,728,165,315,201,315)
  b(220,313,189,313,189,728,211,744,317,744,328,711)
  b(283,416,287,662,310,685,365,694,378,713,403,713,
    436,691,677,691,708,714,749,714,839,675,839,607,858,596,858,559,
    840,544,840,467,858,456,858,425,842,407,842,309,1001,309,
    1243,361,1284,404,1279,645)
  b(1143,832,1175,807,1263,807,1263,415,1227,377,1003,320,929,320,
    929,742,722,742,696,724,360,729)
  b(1158,832,1176,820,1275,820,1275,657)
  b(926,768,1014,768,1057,747,1078,699,1078,580)
  b(1021,361,1021,722,1012,746)
  b(1168,378,1223,425,1223,568,1204,587,1220,598,1220,647,1254,688)
  b(709,390,709,694)
  b(409,628,708,628)
  f(436,490,701,490,701,594,653,594,653,610,436,610)
  f(475,477,612,340,669,340,654,366,654,477)
  h(399,313,409,380,415,388,415,482,697,482,697,385,722,385)
  for(let i=0;i<5;i++){
    const x=553+10*i
    if(i===0) l(435,419,451,419,519,348)
    else l(435,419+i*12,451+i*5,419+i*12,x-16,351,x-16,325,x-9,315)
  }
  l(438,312,422,340,422,363,432,375)
  l(445,324,436,342,436,358,451,370,451,397,443,406,435,406)
  l(688,314,660,357,660,470,684,470)
  l(707,314,672,368,672,457,684,457)
  l(725,314,691,363,691,394)
  l(722,385,778,460,814,469)
  l(727,363,746,380,783,380,803,370,811,337,825,315)
  l(725,339,747,366,784,366,796,357,796,332)
  l(726,377,763,424,798,424,823,388,823,340)
  l(727,460,753,500,769,500)
  l(813,479,813,546,799,558,799,600,814,612,814,664)
  l(730,607,745,637,762,637)
  for(const y of [367,413,508,551,646,693]) l(859,y-9,875,y,917,y)
  for(const y of [409,551,691]){
    h(121,y,249,y,249,y-54,259,y-54)
    l(126,y,126,y-54,116,y-54)
    l(222,y-32,222,y-54,232,y-54)
    l(239,y+33,256,y+15,270,y+15)
  }
  l(137,297,137,342,102,342,82,368)
  l(112,376,94,376,66,394,76,442,61,445,61,479)
  l(85,433,85,460,50,520,78,559,78,581,55,581,55,679,77,694,77,715,55,715)
  l(61,565,42,565,42,706,57,706)
  l(86,461,149,461)
  l(129,468,129,532,116,532)
  l(108,515,94,515,94,590,77,590)
  l(136,601,55,601)
  l(63,726,94,726,94,664,131,664,131,626)
  l(41,709,41,743,95,795,114,795)
  l(134,839,138,816,126,790,217,790,217,839)
  l(57,716,57,734,152,739,191,758)
  l(109,775,122,770,181,770,188,779)
  l(254,779,254,818,284,818)
  l(274,813,297,823,318,817,354,747,648,747,718,805,886,805,
    886,785,966,785,977,792)
  l(278,801,298,812,308,809,345,723,358,744)
  for(let i=0;i<8;i++){
    l(330+i*15.5,838,407+i*3,754+i*8.2,634-i*6,754+i*8.2,682-i*13,813)
  }
  h(728,743,750,767,868,767,868,790)
  h(842,744,842,767)
  l(732,817,754,824,842,824,850,833)
  l(892,822,914,822,925,806,965,806,976,818)
  l(1035,720,1035,689,1065,689,1065,582,1102,582)
  h(1036,676,1051,668,1051,633,1035,626,1035,560)
  h(1047,534,1053,523,1053,493,1037,486,1037,408,1140,408,1140,480,
    1179,480,1179,584,1206,611,1206,628)
  for(let i=0;i<6;i++) {
    const x=1106+i*8
    l(997+i*16,835,997+i*16,800+i*3,x,745,x,575-i*20,1098,575-i*20)
  }
  l(1111,835,1128,821,1147,776,1205,776,1221,760)
  l(1145,587,1180,622,1180,655,1213,679)
  l(1266,642,1317,642,1317,688)
}

function driverCopper(l,h,b) {
  // Long jogs from the two upper tongues, above the orange capacitor bank.
  h(463,250,441,271,242,271,88,307)
  h(483,250,454,280,270,280,254,287,198,287,97,311)
  h(503,250,462,287,315,287,295,298,178,298,133,308)
  h(522,250,464,295,364,295,357,300,339,300)
  h(628,251,610,270,530,270,488,294,472,294,464,301,431,301)
  h(648,251,622,278,535,278,495,304,474,304,467,311,429,311)
  h(668,251,631,286,542,286,521,297)
  h(688,251,680,259,671,259,633,293,549,293,529,306)
  h(708,251,695,267,679,267,636,300,559,300,537,317)
  h(728,251,705,280,681,280,659,299)
  h(748,251,720,291,682,291,670,300)
  for (const [x,u] of [[767,730],[787,754],[807,766],[826,795],[846,825],
    [865,844],[884,869],[903,896],[922,942],[961,970]]) h(x,252,u,300)
  h(970,288,1011,288,1011,310)
  for(const y of [331,343,355]) h(430,y,445,y)
  for(const y of [331,343,355]) h(492,y,552,y)

  // Border buses, the stepped left plating and the fan around the right handle.
  b(192,779,183,771,29,771,29,579,61,579)
  b(38,650,62,650,62,690,36,690)
  h(34,349,34,378,71,418,29,451,29,579)
  h(54,374,82,406,82,425,41,456,41,570,106,570,112,576,142,576)
  h(65,374,97,408,97,439,49,459,49,560,110,560,116,565,148,565,159,575,186,575)
  h(76,374,89,394,89,431,65,447)
  h(1272,294,1325,370,1310,389)
  h(1275,329,1302,367,1291,391)
  h(1311,406,1330,429,1330,553,1260,533)
  h(1224,498,1235,508,1235,551,1272,562,1280,584,1280,623,1302,652,
    1302,714,1252,714)
  h(1247,501,1265,500,1279,530,1279,544,1332,562,1332,723,1317,723)
  h(1260,493,1280,493,1300,536,1341,557,1341,733,1317,733,1317,763,1079,763)
  h(1068,752,1308,752,1308,741)
  h(1260,632,1287,661,1287,680)
  h(1245,640,1276,670,1276,691)

  // Individual visible bends in the spaces below the capacitor bank.
  for(const x of [116,138,159,181,204,226]) l(x,376,x,423,x+12,439)
  for(const x of [266,287,308,328,349,370,391,412,433,454]) l(x,376,x,425,x-8,439)
  l(243,374,235,383,235,394)
  h(432,435,441,377,461,377,473,370)
  h(465,443,465,399,472,390,492,434)
  for(const x of [522,543,564,586,608,629,650,670,691,714,736,757,779,800,821,843,864,885,906,928]){
    l(x,377,x,425,x-7,436)
  }
  h(980,347,980,443,1000,454,1000,490,1100,490,1100,460,1070,438,1070,374,
    1081,374,1081,317,1068,295)
  h(994,359,1004,374,1004,453)
  h(1014,452,1029,438,1029,395,1035,389)
  h(1047,437,1047,356,1063,356)
  h(1097,282,1112,309,1112,373,1090,373,1090,437,1110,455)
  h(1118,280,1118,373,1131,373,1131,439,1158,456)
  h(1160,293,1146,325,1146,370,1157,381,1157,415)
  h(1189,289,1179,316,1179,384,1188,397,1188,484,1225,484,1225,440,1238,435)
  h(1197,395,1197,440,1214,440)
  h(1250,456,1278,435,1278,422)

  // Three ranks of metal cans and their horizontal trunks.
  h(65,480,106,510)
  h(70,454,104,491,132,491,132,509)
  h(101,445,101,408)
  h(150,419,167,447,167,478,180,508)
  h(177,442,196,458,209,458,209,494,218,505)
  h(198,431,221,452,242,493,426,493,430,477)
  h(218,429,237,449,502,449,516,463)
  h(275,448,275,478,302,485,381,485,392,472)
  h(461,473,461,501,530,501,545,514)
  h(471,473,471,492,533,492,544,501,649,501,649,520)
  h(552,445,763,445,772,459)
  h(550,476,550,492,626,492,648,485,716,485,725,469)
  h(662,447,662,479,684,485)
  h(749,482,765,492,876,492,892,472)
  h(801,472,801,491)
  h(790,450,814,425)
  h(882,470,919,470)
  h(877,499,909,499,926,471,947,471)
  h(937,501,1099,501,1110,492,1221,492,1239,505)
  h(1103,489,1103,462,1118,450)
  h(1140,521,1140,503,1192,503,1203,511)
  h(92,528,92,548,149,548,158,558,196,558,201,562,257,562,283,545,299,545,334,583)
  h(134,550,142,537,178,537,186,543,209,543,219,551,264,551,276,541,304,541)
  h(258,528,275,502,418,502)
  h(300,529,319,549,342,557,368,585)
  h(326,529,325,548,350,556,360,577)
  h(351,537,359,568,380,585)
  h(395,504,395,527,384,558,384,575,395,585)
  h(403,529,399,549,399,573,407,581)
  h(438,479,433,520,422,537,414,537,410,558,424,581)
  h(492,529,492,546,457,546,450,557,465,583)
  h(514,532,514,557,468,557,460,565,470,583,463,610,497,610)
  h(474,563,518,563,530,555,607,555,620,552,749,552,783,519)
  h(605,530,605,546,534,546)
  h(485,598,579,598,579,562,780,562,819,517)
  h(659,592,659,562,780,562)
  h(802,599,802,570,857,512)
  h(859,525,873,544,931,544,937,532)
  h(964,576,964,543,978,531)
  h(991,523,984,539,984,563,995,578)
  h(996,501,1010,517,1001,534,1001,556,1017,578)
  h(1028,530,1028,566,1043,581,1022,605)
  h(1042,527,1042,548,1068,563,1089,559,1101,571,1116,558,1153,558,1170,541)
  h(1055,534,1128,534,1136,524)
  h(1167,518,1152,543,1113,543,1100,557)
  h(1186,530,1185,557,1160,573,1160,611,1183,611)
  h(1190,517,1190,554,1180,564)
  h(1197,527,1197,557,1229,585,1219,598,1166,598)
  h(1209,527,1209,552,1239,582,1230,597,1206,617)

  // Lower perimeter, the two groups of staggered contacts and the short links.
  h(88,582,88,610,106,581)
  h(115,646,115,682,100,694,100,728)
  h(123,736,123,690,147,690)
  h(125,711,158,736,192,736)
  h(132,734,163,753,196,753,221,780)
  h(204,779,187,762,147,762)
  h(203,690,217,690,217,633,227,624,227,601)
  h(236,776,236,636,248,623,248,600)
  for(const [x,u,v] of [[253,253,628],[268,259,657],[285,277,680],[301,294,716],
    [316,316,724],[332,340,695],[349,359,678],[397,380,686],[413,402,706],
    [428,443,678],[445,464,685],[477,496,723],[492,505,688]]){
    l(x,779,u,779-Math.abs(x-u),u,v)
  }
  h(524,779,537,769,575,769,575,689)
  for (const x of [277,294,318,331,352,374,395,414,452,489,528,561,601,667,711,751,786,824,862]){
    l(x,596,x+5,609,x-8,628)
  }
  h(394,601,401,611,432,611,449,624)
  h(475,610,498,610,498,625)
  h(619,596,619,616)
  h(637,599,674,599,674,589)
  h(704,599,870,599,888,583)
  for(const x of [907,940,978,1014,1051,1094,1130]) h(x,583,x-13,607,x-27,607)
  for(const x of [1119,1140,1162,1184,1206,1227,1248]) l(x,628,x+10,646,x+10,677,x+20,688)
  h(590,691,590,771,893,771,906,781)
  h(611,693,611,762,898,762,921,781)
  h(632,697,632,753,903,753,937,781)
  for (const x of [655,676,698,718,755,775,817,838,864]) l(x,689,x,731,x-9,743)
  for(const [x,u,v] of [[953,887,687],[968,908,686],[984,937,686],[1000,966,687],
    [1016,971,714],[1032,1026,705],[1048,1059,703]]){
    h(x,781,u,v+39,u,v)
  }
}

function driverRear(l,h,b) {
  // Fan-in from the top comb to the staggered runs above the capacitors.
  l(373,273,420,267,420,251)
  l(442,250,437,310)
  l(462,250,492,352,1006,345,1017,332,1138,332,1153,318,1285,318,1285,311)
  l(481,250,523,346,1000,336,1012,324,1071,324,1078,312)
  l(501,250,551,339,977,333,986,314)
  l(520,250,553,312)
  l(539,250,583,310)
  l(557,250,606,329,952,325,960,312)
  l(576,250,639,307)
  l(596,250,661,307)
  l(615,250,685,307,685,325,779,325,787,313)
  for(let i=0;i<7;i++){
    const x=633+16.2*i, y=304-7*i
    l(x,249,694+9*i,y,1091+i*3,y-8,1111+i*34,306-i)
  }
  l(333,274,350,302)
  h(170,276,170,268,211,268,267,362,295,373,1034,367,1034,346,1154,346,
    1154,362,1303,362)
  b(213,402,307,407,539,407,551,401,783,397)
  l(235,355,209,372,209,403)
  l(327,395,446,395)
  l(86,371,38,424,32,744,52,746)
  h(135,276,103,344,103,375,90,394,90,416,53,445,53,609)
  h(170,291,138,347,138,361,122,361)
  h(200,289,154,345,154,368,139,384)
  l(112,397,112,412,66,448,66,492,133,514,133,535,99,544,84,544)
  l(119,429,131,402,196,402)
  l(135,428,141,417,211,417,218,428)
  l(83,487,83,449,95,440,122,440,131,452)
  l(89,489,139,501,139,525)
  l(142,485,155,476,168,476)
  l(117,469,147,454,155,454)
  l(178,441,178,493,139,493)
  l(74,523,113,533)
  l(68,506,112,518)
  l(164,522,193,491,283,491,283,527,299,545,358,545,373,526)
  l(167,535,188,535,197,544)
  l(202,529,218,501,269,501,274,512)
  l(209,548,220,512,253,512)
  l(206,455,251,477,267,469,267,439)
  l(247,440,255,430,393,427)
  l(192,445,226,445)
  l(289,469,313,469,313,440)
  l(311,459,318,481,361,481)
  l(341,468,357,468,357,443)
  l(394,474,418,439,418,425,531,423,549,411,841,407,854,412,914,411,
    928,402,1248,401,1314,442,1314,719,1186,719,1162,701,1094,701,1082,711)
  // Four traces around the upper-right margin, each with different landings.
  l(557,391,781,391,793,399,916,394,932,386,1253,383,1266,392)
  l(701,397,841,397,861,404,910,404,925,393,1254,393,1324,438,1324,731,
    1187,731,1158,711,1104,711,1091,722,941,722,941,680,896,680)
  h(1101,364,1137,364)
  l(1185,328,1203,339,1304,339,1304,395,1333,432,1333,753,1180,753,1170,766)
  l(1237,328,1317,328,1317,345)
  l(1300,438,1251,411,927,411,914,418,569,422,569,443,547,466,536,466)
  l(1108,413,1108,434,1192,434,1201,452)
  l(1251,422,1251,441,1261,450)
  l(1269,422,1292,438,1292,450)
  l(1094,448,1078,448,1078,473,1098,503)
  l(1134,457,1164,457)
  l(1111,482,1190,482,1200,470,1217,470)
  l(1258,470,1296,470)
  l(1062,427,1034,456,1042,471,1028,494)
  l(1088,425,1065,440,1053,462,1053,484,1071,484,1081,499)
  l(1039,425,1018,445,1018,470)
  l(1018,419,1002,437,1002,493,993,499)
  l(972,424,927,452,927,489,944,507)
  l(944,424,921,443,916,453)
  l(939,475,977,491,961,533,948,540)
  l(933,489,956,504,948,516)
  l(919,420,910,438,873,438,853,424)
  l(886,442,886,461,864,461)
  l(845,421,845,437,866,448)
  l(833,423,853,449,853,488,919,488,934,507)
  l(813,433,813,501,798,516)
  l(766,455,793,496)
  l(744,425,734,493,728,500)
  l(669,421,669,441,699,441,711,460)
  l(660,423,660,472,689,504)
  l(620,423,625,442,625,481,651,509)
  l(576,422,590,441,590,473,612,505)
  l(500,439,518,451)
  // Two groups of closely spaced cross-board buses weave through the rows.
  l(301,519,323,519,338,488,516,488,529,496,562,496,562,527)
  l(330,511,344,498,506,498,527,505,545,505)
  l(311,535,348,535,361,522)
  l(77,574,152,550,242,550,242,518)
  l(154,561,238,561,255,551,278,551,293,561,360,561,379,550,427,550,427,538)
  l(169,574,189,569,246,569,255,576,283,576,291,586,291,597)
  l(236,522,271,545,297,545,305,551,369,551,381,543,413,543,416,521)
  l(346,576,361,566,489,566,503,588)
  l(445,509,435,519,462,550,513,550,513,608,531,616)
  l(463,518,479,518,496,538,613,538,642,566,795,566)
  l(496,523,512,523,512,534)
  l(541,527,567,527)
  l(566,486,587,486,587,527,603,527)
  l(588,478,613,506,613,522,652,558,871,558,895,540,880,516,890,500)
  l(628,489,628,527,652,527,658,550,824,550,839,536,874,536,887,528)
  l(663,507,663,529,687,529,690,541,817,541,817,515,829,504,845,504)
  l(727,525,746,501,762,501,784,529,804,529)
  l(907,527,916,543,934,543,941,549,968,542,988,522)
  l(985,514,998,514,1009,534)
  l(1021,535,1144,535,1165,511,1190,511,1204,492,1269,492,1273,532,1256,541,
    1160,541,1152,548,975,548,939,560,919,550,893,550)
  l(1186,524,1260,524,1257,511)
  l(1289,499,1301,506,1301,559)
  l(1294,521,1282,577,1304,577)
  l(1280,581,1300,610)
  l(76,604,135,604,141,611)
  l(157,585,165,585,189,632,254,632,268,645,377,645,401,629,438,629,438,587)
  l(202,598,245,598,245,587)
  l(239,614,260,596,260,586)
  l(273,595,287,604,346,604,365,588)
  l(266,628,273,636,341,636,354,616,370,616)
  l(279,616,303,627,337,627)
  l(381,597,381,582,398,582,412,561)
  l(429,582,446,582)
  l(464,595,498,595)
  l(531,575,531,598,564,614,564,627,407,627)
  l(540,573,590,617)
  l(579,571,588,580,588,602,619,618)
  l(602,575,602,597,636,616,636,641)
  l(627,572,627,588,660,618,660,637,841,637,841,609,819,598,819,575)
  l(659,568,659,595,695,631,806,631,806,619,783,601,783,576)
  l(693,572,710,590,710,617)
  l(727,571,757,618)
  l(778,565,778,609,799,625)
  l(797,574,797,597)
  l(816,570,833,570,833,595,848,615)
  l(847,576,862,576,854,597,865,613,865,644,401,644,382,656,264,656,251,648,161,648,161,627)
  l(183,627,265,637,376,637)
  l(144,663,375,663,405,652,861,652,879,664)
  l(282,682,389,682,406,662,498,662,506,670)
  l(511,651,520,660,622,660)
  l(890,567,912,557,928,557,938,566,970,553,1070,553,1085,561,1102,553,1159,553)
  l(885,658,902,618,902,589,892,577,910,565,931,565)
  l(924,594,950,594,980,557,1021,557,1030,567)
  l(945,615,964,628,975,605,1019,605,1043,594,1034,580,1045,560,1072,560)
  l(993,594,1025,594)
  l(973,621,988,614,1008,627,1020,614,1034,614,1049,596,1042,580,1051,568,1065,568)
  l(1034,612,1082,598,1143,598,1176,555,1194,555,1194,592,1236,592,1268,570)
  l(1078,583,1093,590,1135,590)
  l(1128,625,1151,625,1174,578,1174,667,1091,667)
  l(1200,555,1252,555,1252,565)
  l(1249,606,1264,598,1277,605)
  l(1189,610,1202,620)
  l(1267,616,1255,652,1238,666,1238,683)
  l(1250,631,1223,631,1192,631,1192,655)
  l(1200,663,1220,663,1220,680)
  l(1268,648,1254,674,1254,708)
  l(1300,649,1287,667)
  l(1300,699,1300,707,1262,707)
  l(1195,655,1195,708,1229,708,1245,691)
  l(1023,656,1039,635,1082,635,1098,649,1118,649)
  l(1055,652,1084,652)
  l(965,688,965,637,976,626,1013,647,1013,674)
  l(973,702,973,682,991,668,1011,668)
  l(902,645,942,645)
  l(894,668,894,633,911,633)

  // Lower fan and clearances for the vacant lands on the second connector.
  for(const x of [65,83]) h(x,626,x+17,667)
  l(129,775,109,765,81,765,78,745)
  for(const x of [145,161,177]) l(x,775,x-16,757,x-36,745)
  l(161,766,153,729,124,701)
  l(191,775,170,748,170,719,147,696)
  l(204,775,183,748,183,714,153,681,109,681,109,710,132,737,132,748)
  l(219,775,195,748,195,712,173,683,152,683)
  for(const x of [234,250,266]) l(x,775,x-18,750,x-18,712,x-24,698)
  l(279,775,279,740,271,731,271,710,277,699)
  l(294,775,294,745)
  l(311,775,311,705,386,705,405,684,523,684)
  l(325,775,337,756,337,713,388,713,409,693,568,693,568,674)
  for(let i=0;i<5;i++){
    const x=354+15.5*i, y=701+i*9
    l(x,776,x+11,755,x+11,y+21,388+i*13,y+21,410+i*13,y,
      575+i*13,y,600+i*13,y-20,600+i*13,668)
  }
  l(431,775,466,749,621,749,621,711,642,696,642,674)
  l(449,775,467,757,683,757,683,713,728,698,728,674,744,674)
  l(465,775,477,765,695,765,720,747,803,747)
  l(698,716,716,716,716,702,747,702)
  l(737,699,737,722,782,722,782,692)
  l(772,710,772,679,801,679,808,667)
  l(848,769,832,741,832,695,841,685)
  l(861,769,841,743,841,674,834,661)
  l(881,748,855,748,855,683,837,665,821,665)
  l(881,768,881,735,895,709,895,680,938,680,938,715)
  l(916,768,900,750,986,750)
  l(896,741,896,722,908,709,908,694)
  l(990,768,987,749,897,749)
  l(1024,768,1011,746,993,746)
  h(1041,768,1018,741)
  h(1099,740,1099,749,1042,749)
  l(1110,768,1121,738)
  h(1159,768,1132,739)
}
