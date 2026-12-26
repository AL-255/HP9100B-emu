import * as THREE from 'three'
import { cardZ, tongueY } from './rack.js'
import { box, group, label, material, mesh, texture } from './parts.js'
import { contactShadows, drawLaminate, etchedFinish } from './pcb.js'

// All card dimensions are millimetres. Correct perspective separately on
// each reference, leaving the lower card-edge connectors at local Y = 0.
const width = 252, height = 114

// Douglas Jones' XYselectA photograph registers both the B3 etched artwork
// and the individual component bodies in the same coordinate system.
function driverPoint(x,y) {
  const t=(y-222+x*.002)/592
  return [(x-23+9*t)*width/(1311+26*t),(1-t)*height*1311/(1311+26*t)]
}

// Use a single coordinate frame for the components and the foil.
// Each pair of photos is registered using its two tongues and upper edge.
function sensePoint(x,y) {
  const t=(y-253+x*.008)/579
  return [(x-33-9*t)*width/(1296+t),(1-t)*height*1296/(1296+t)]
}

// Register the two solder-side views to the component photos. The fit
// uses the four connector ends, ejector pivots and core-plane corners.
// Mirroring alone misses the slope of the drill rows towards the right.
function solderPoint(driver,x,y) {
  if (driver) {
    const w=1+.000004482*x-.000011294*y
    return driverPoint((1361.34-1.0008*x-.000169*y)/w,(.01796*x+.99922*y-7.779)/w)
  }
  const w=1+.000007586*x-.000024358*y
  return sensePoint((1347.747-.971608*x-.017629*y)/w,(.009589*x+.967272*y-27.287)/w)
}

export function addMemory(frame) {
  const silver = material(0xe2e0d3,.24,.62)
  const tin = material(0xf2f2ec,.17,.72)
  const nickel = material(0x979688,.32,.52)
  const gold = material(0xe6bb68,.29,.56)
  // Dipped lacquer varies in coverage and colour, especially on the edges
  // of the transistor lids. Reuse the same small palette across both cards.
  const caps = [0x9e2b16,0xba361c,0xa6321a,0xc44320].map((c,i)=>
    new THREE.MeshPhysicalMaterial({color:c,roughness:.27+i*.02,
      clearcoat:.63,clearcoatRoughness:.15+i*.016}))
  const lacquer = [0x92261f,0x9a1c16,0xbe4130,0x80322c].map(c=>
    material(c,.27,.27))
  const red = lacquer[0]
  const black = material(0x252127,.41)
  const ivory = material(0xf0ead3,.44)
  const lilac = material(0x826775,.43)
  const ceramic = material(0x518f8e,.45)
  const carbon = material(0x884021,.37)
  const blue = material(0x425767,.43)
  const plastic = material(0x15666a,.37)
  const unit = new THREE.BoxGeometry()
  const rod = new THREE.CylinderGeometry(1,1,1,7)
  const round = new THREE.CylinderGeometry(1,1,1,14)
  const turn = (profile,n=12) => new THREE.LatheGeometry(
    profile.map(([r,y])=>new THREE.Vector2(r,y)),n)
  // Rolled flange, drawn can, translucent red lacquer over the metal cap.
  const can = turn([[0,0],[2.38,0],[2.49,.1],[2.49,.33],[2.36,.46],
    [2.09,.46],[2.09,.66],[2.04,4.41],[2.01,4.62],[1.83,4.78],[0,4.78]],16)
  const paint = turn([[1.93,0],[1.91,.11],[1.68,.2],[1.05,.24],[0,.25]],16)
  // The drilled board is 1.42 mm thick. The solder flares to the copper
  // land on both sides. On the back a cut lead protrudes above the fillet.
  const bead = turn([[0,-1.84],[.22,-1.84],[.22,-1.48],[.3,-1.34],
    [.38,-1.09],[.55,-.89],[.76,-.8],[.81,-.7]],9)
  const fillet = turn([[.7,0],[.62,.06],[.39,.17],[.28,.34],[.21,.47]],8)
  const dipped = turn([[0,-7.23],[.93,-7.18],[1.49,-6.93],[1.85,-6.32],
    [1.99,-5.12],[2.01,-3.54],[1.94,.13],[2.05,4.36],[1.99,5.74],
    [1.74,6.43],[1.37,6.91],[.85,7.16],[0,7.27]],16)
  const meniscus = turn([[.25,0],[.37,.48],[.68,.81],[1.04,1.15]],9)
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
      pose.rotation.set(rx,0,rz,'XYZ')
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

  // CoreSenseB shows two banks separated by the diagonal fan, then
  // 18 contacts on each side of the plane and 21 along its lower edge.
  // Locate both halves of the joint from the solder-side photograph.
  const coreY=56.4
  const header=[]
  const contact=(x,y)=>{
    const [u,v]=solderPoint(false,x,y)
    header.push([u-150,v-coreY])
  }
  for(let i=0;i<18;i++) {
    contact(430-.18*i,375+i*13.32)
    contact(690-.26*i,380+i*13.03)
  }
  for(let i=0;i<21;i++) contact(432+12.46*i,814-.18*i)
  for(const x of [450,575]) {
    for(let i=0;i<8;i++) contact(x+i*12.62,332)
  }

  function main(driver) {
    const id = driver ? 'B3' : 'B4'
    const title = driver ? 'Core address drivers' : 'Core sense and inhibit'
    const part = group(frame,id+' '+title,driver?22:38,tongueY,cardZ)
    part.rotation.y = -upright
    part.userData.card = {id,title,face:'-X',description:driver
      ? 'The two orange rows contain 52 capacitors. The drivers select one of 20 rows and one of 32 columns in magnetic memory.'
      : 'Six channels detect bits as the cores switch. Each inhibit driver controls which value is written back after a read.'}
    const {add,pin,finish} = hardware(part)
    const point = driver ? driverPoint : sensePoint
    const pads=[],shadows=[]
    function drill(x,y,h,r=.21) {
      pads.push([x,y])
      pin(tin,x,y,(h-.71)/2,r,h+.81)
      // A slightly uneven shoulder and clipped lead length at each joint.
      const spread = .97+.095*Math.sin(x*3.28+y*2.31)
      const length = .99+.12*Math.cos(x*4.9-y*1.76)
      add(bead,tin,x,y,.71*(length-1),spread,length,1.94-spread,upright)
      add(fillet,tin,x,y,.7,spread,1,spread,upright)
    }
    // A body can be displaced from its drilling. Fit an inclined
    // section of lead between the actual land and the component.
    function formed([x,y],u,v,h,r=.21) {
      drill(x,y,1.12,r)
      const a=u-x,b=v-y,d=h-1.12
      add(rod,tin,(x+u)/2,(y+v)/2,(1.12+h)/2,r,Math.hypot(a,b,d)+.15,r,
        Math.atan2(d,b),-Math.atan2(a,Math.hypot(b,d)))
    }
    function transistor(x,y,big=false,unpainted=false) {
      const [u,v] = point(x,y)
      const s = big ? 1.75 : 1
      const rise = big ? 1.4 : 1.66+.23*Math.sin(u+v*.87)
      if(driver && y<600) {
        // XYselectB shows three widely spread pads per transistor,
        // with the centre pin staggered away from the other two.
        const row=y<490 ? 0:y<550 ? 1:2
        const px=1357-x
        const cy=[467,521,583][row]-.006*px
        for(const [dx,dy] of [[0,-13],[-12.5,0],[0,13]]) {
          formed(solderPoint(true,px+dx,cy+dy),u-dx*.1,v-dy*.1,rise+.26)
        }
      } else {
        for(const [dx,dy] of [[-1.08,-.65],[1.08,-.65],[0,1.26]]) drill(u+s*dx,v+s*dy,rise+.3)
      }
      add(can,silver,u,v,rise,s,big?1.39:1,s,upright)
      add(unit,nickel,u-1.7*s,v-1.72*s,rise+.23,1.1*s,.86*s,.4,0,.78)
      if (!big) {
        const index = Math.round(u*9.42+v*5.37)
        const size = .92+.06*Math.cos(index)
        if(!unpainted) add(paint,lacquer[index%4],u+.13*Math.sin(index),v+.11*Math.cos(index),
          rise+4.74,size,1,size+.02,upright)
      } else {
        pin(nickel,u,v,rise+6.71,2.96,.13)
        for (const dx of [-1.1,0,1.1]) add(unit,silver,u+dx,v,rise+6.8,.33,2.6,.1)
      }
      shadows.push([u,v,s*2.52,s*2.52])
    }
    // Horizontal and vertical through-hole parts. The lead bends to the
    // board past the coloured bands, continuing through to the solder side.
    function axial(x,y,body=carbon,along=false,length=5.25,r=.9,span=length+3.65) {
      const [u,v] = point(x,y)
      const z = 1.18+r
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
      } else if(span>length) {
        cylinder(black,-length*.31,r+.045,.61)
        cylinder(body===blue ? gold : red,0,r+.047,.49)
        cylinder(body===carbon ? gold : black,length*.27,r+.047,.56)
      }
      shadows.push([u,v,along?length*.6:r+.4,along?r+.4:length*.6])
    }
    let ordinal=0
    function capacitor(x,y,lean) {
      const [u,v] = point(x,y)
      const shade = caps[Math.round(9*u+3*v)%caps.length]
      const sx = .99+.04*Math.cos(x*1.15)
      const sy = 1+.028*Math.sin(x*1.38)
      const tilt = .035*Math.sin(v+u*.76)
      const center = 3.83+.18*Math.sin(x*.79)
      add(dipped,shade,u,v,center,sx,sy,1.26,tilt,lean)
      // The lacquer forms two small skirts where the leads emerge. Locate
      // them after the hand-set lean, so the leads always meet their pads.
      const index=ordinal++
      const upper=index<32
      const px=upper ? 1315.5-index*29.2 : 852-(index-32)*29.26
      const y1=upper ? 322.5-.013*px : 622.7-.009*px
      const y2=upper ? 368.6-.011*px : 676-.009*px
      for (const dy of [-6.17,6.17]) {
        const a=u-dy*Math.sin(lean), b=v+dy*Math.cos(lean)
        formed(solderPoint(true,px,dy>0?y1:y2),a,b,center,.265)
        add(meniscus,shade,a,b,center+dy*tilt-2.46,1,1,1,upright)
      }
      shadows.push([u,v,2.18,7.38,1.91,lean])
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
      mesh(part,geometry,ivory,u,v,1.05).rotation.z=!driver&&sign===1 ? .18 : sign<0 ? .15 : .22
      pin(gold,u,v,-.83,1.84,.24)
      pin(silver,u,v,1.07,.92,5.1)
      pin(nickel,u,v,3.69,.51,.12)
    }
    if (driver) {
      populateDrivers({transistor,capacitor,axial,jumper,handle,blue,black,silver})
    } else {
      populateSense({transistor,axial,handle,black,ceramic,silver})
      for (const [x,y] of header) drill(150+x,coreY+y,1.2)
      shadows.push([150,coreY,28.5,48.9,3.6])
    }
    // Additional plated holes visible on the solder face. The top
    // connector and the right-hand extractor both have isolated lands.
    const wells=driver
      ? [[86,365],[135,276],[363,302],[1185,328],[1237,328],[1266,392],
         [57,746],[121,361],[85,544],[720,712],[761,711],[803,730],
         [1300,610],[1268,570],[1254,708],[1300,649],[1300,699],[370,639],[917,641]]
      : [[220,335],[825,315],[823,340],[814,469],[814,664],[734,396],[769,500],[959,737]]
    const vias=wells.map(([x,y])=>solderPoint(driver,x,y))
    laminate(part,driver,pads,shadows,vias)
    finish()
    return part
  }
  main(true)
  const sense = main(false)
  const core = group(sense,'Core Magnetic core plane',150,coreY,8.56)
  const posts = hardware(core)
  function solder(x,y) {
    posts.pin(gold,x,y,-3.6,.33,10)
    posts.add(bead,tin,x,y,.61,.93,.88,.93,-upright)
  }
  for (const [x,y] of header) solder(x,y)
  posts.finish()
  addCorePlane(core)
  const bridge = group(frame,'Bridge Memory interconnect',30,tongueY+height+6,cardZ+151)
  bridge.rotation.x = -upright
  const sockets = hardware(bridge)
  const bridgeBoard = material(0xffffff,.42,.18)
  bridgeBoard.map = texture(310,820,bridgeFinish)
  box(bridge,bridgeBoard,31,82,1.4,0,0,0)
  label(bridge,'0911-66568 REV A',20,2.7,0,38.9,.82,'#f6d292')
  label(bridge,'0911-66568 REV A',20,2.7,0,-38.9,-.82,'#f6d292').rotation.x=Math.PI
  for (const x of [-8,8]) {
    // Split the connector around the 1.42 mm plated tongue.
    box(bridge,plastic,11,73.5,4.5,x,0,-3,.4)
    for (const side of [-1,1]) {
      box(bridge,plastic,4.5,73.5,4.4,x+side*3.25,0,-7.35,.38)
    }
    for (let i=0;i<18;i++) {
      const y=(i-8.5)*3.97
      for (const side of [-1,1]) {
        const u=x+side*2.35
        sockets.add(unit,black,u,y,-9.58,2.3,2.6,.26)
        sockets.add(unit,gold,u,y,-9.7,1.4,1.74,.28)
        sockets.add(unit,gold,x+side*1.33,y,-9.61,.72,1.6,.68)
        sockets.add(rod,gold,u,y-.8,-9.79,.24,1.26,.24,0,upright)
        sockets.add(bead,tin,u,y,0,1.28,1,1.28,-upright)
      }
    }
  }
  sockets.finish()
}

function populateDrivers({transistor,capacitor,axial,jumper,handle,blue,black,silver}) {
  handle(32,434,-1)
  handle(1333,394,1)
  const rows = [
    [470,[67,103,143,182,217,257,294,332,374,410,447,483,521,560,597,633,
      674,711,748,787,823,859,897,941,979,1029,1072,1115,1157,1205,1241]],
    [523,[67,105,144,177,214,256,294,333,371,409,448,485,522,561,597,636,
      672,711,746,783,821,859,900,939,979,1021,1054,1090,1126,1169,1207,1249,1294]],
    [588,[125,211,250,292,334,373,413,446,485,522,561,599,636,673,712,749,
      786,825,861,905,938,977,1013,1055,1093,1128,1167,1208,1252,1295]]
  ]
  for (const [y,positions] of rows) {
    for (const x of positions) transistor(x,y-.006*x)
  }
  for (const [x,y] of [[120,624],[201,643],[244,643],[79,668],[116,669]]) transistor(x,y)

  // Individually placed dipped capacitors. There are several intentional
  // wide gaps, particularly in the lower bank near its left end.
  const top = [50,75,102,127,159,188,220,249,274,311,337,367,396,422,457,480,
    517,554,581,609,634,659,694,726,748,785,810,834,859,904,926,956]
  const bottom = [506,529,570,594,632,655,695,718,750,773,802,831,866,895,932,957,986,1007,1038,1067]
  for (const [xs,y] of [[top,340],[bottom,647]]) {
    for (const x of xs) capacitor(x,y-.003*x+1.7*Math.cos(x),.038*Math.sin(x*.77))
  }
  // Small dark axial bodies stand between (and above) the gold runs
  // below the two capacitor banks. Keep their leads clear of the bends.
  for(const x of [114,135,155,177,197,218,239,259,282,305,326,348,369,391,
    413,433,455,514,535,556,577,598,620,639,698,720,742,763,786,806,826,848,868,890,910]){
    axial(x,412-.004*x,x===239 ? undefined : blue,false,4.54,.69,9.17)
  }
  for(const x of [474,492,660,681,953,974,995,1016,1038,1058,1081,1101,1122,1142,
    1166,1186,1205,1228,1250,1272]) axial(x,414-.003*x)
  for(const x of [1070,1100,1128,1160,1192,1226]) axial(x,320,x===1128?black:undefined,false,5.25,.86,11.6)
  for(const x of [520,541,579,600,621,651,674,695,715,746,774,805,834,865,894,920,948,980,1010,1035,1056]){
    axial(x,717.5,x===520||x===541?undefined:blue,false,4.54,.69,9.44)
  }
  for(const x of [57,76,93,116,137,195,217,235,255,278,298,320,341,361,382,408,432,455,475,498]){
    axial(x,718,x===195||x===341||x===455 ? blue : undefined)
  }
  for(const x of [276,296,317,339,358,381,401,422,447,470,490]){
    axial(x,648,x===296 ? black : undefined,false,4.9,.8)
  }
  for (let i=0;i<11;i++) {
    const x=1094+i*20
    axial(x,716)
    axial(x,650,i===10?blue:undefined)
  }
  axial(1035,319,silver,false,10,1.4,16.6)
  axial(68,614,black,true)
  axial(171,645,black,false,24,1.2)
  // Dress the loop around the outside cheek of the bridge socket.
  jumper([973,300,2],[934,274,7],[881,249,7.5],[884,227,7.5],[937,234,7.5],[991,267,2])
  jumper([1269,296,1.5],[1256,269,5],[1197,259,6],[1159,281,6],[1199,315,6],[1271,325,2])
  jumper([1233,664,1.5],[1231,637,5],[1262,626,6],[1283,643,5],[1291,664,2])
}

function populateSense({transistor,axial,handle,black,ceramic,silver}) {
  // CoreSenseAweb, in the same photographic coordinates as senseCopper.
  // Coordinates for each can refer to the centre of its mounting flange.
  handle(45,455,-1)
  handle(1325,415,1)
  for(const [x,y] of [[369,314],[368,354],[477,403],
    [370,447],[373,495],[481,539],[368,587],[367,635],[482,678],
    [1235,301],[1237,358],[1119,398],[1236,440],[1238,487],[1121,538],
    [1240,579],[1241,626],[1123,677],[166,613]]) transistor(x,y)
  for(const [x,y] of [[481,310],[483,355],[598,317],[589,353],
    [474,452],[484,490],[596,451],[598,496],
    [480,591],[481,634],[591,583],[586,636],
    [999,312],[996,354],[1114,305],[1117,357],
    [995,442],[996,486],[1121,444],[1124,491],
    [1000,579],[999,624],[1116,585],[1123,626],
    [159,460],[165,523],[169,673]]) transistor(x,y,false,true)
  for(const [x,y] of [[521,406],[525,545],[525,683],
    [1077,400],[1076,537],[1081,676]]) transistor(x,y,true)

  // Record both ends of each resistor row. The long parts and the small
  // glass diodes have different bodies even on the same drilling pitch.
  function row(a,b,ys,body,length=5.95,r=1.02) {
    for(const y of ys) axial((a+b)/2,y,body,true,length,r,(b-a)*252/1296)
  }
  function column(x,a,b,body,length,r) {
    axial(x,(a+b)/2,body,false,length,r,(b-a)*114/579)
  }

  // Two columns at the clipped end, with three long aluminium bodies
  // spanning a wider pair of holes than the surrounding resistors.
  row(77,140,[429,490,511,695],black)
  row(77,140,[450,531,572,592,613,674])
  row(77,140,[470],ceramic,6.4,1.07)
  row(76,139,[716,735,756],undefined,3.85,.75)
  row(68,156,[551,633,654],silver,11,1.58)
  row(213,302,[347],silver,11,1.58)
  row(213,275,[368,429,449,470,550,571,653,674,694])
  row(213,275,[388,409,490,510,531,592],undefined,3.9,.72)
  row(212,275,[613,633],black)
  row(212,274,[715,735,755],undefined,3.9,.72)

  // Six channels. The row offsets differ on each side of the core.
  row(319,380,[397,417,534,554,673,693],undefined,4.15,.71)
  row(396,458,[306,347,445,485,582,623])
  row(396,458,[327,367,465,505,603,644],black)
  row(396,458,[397,417,534,554,673,693],undefined,6.4,1.13)
  row(510,572,[307,348,444,485,582,623],undefined,5.45,.97)
  row(510,572,[327,367,465,505,603,644],black,4.85,.81)
  row(550,636,[396,417,531,554,669,692],black,8.52,1.56)
  column(629,299,383,silver,11,1.61)
  column(631,431,516,silver,11,1.61)
  column(632,570,655,silver,11,1.61)
  column(653,330,365,black,3.9,.88)

  column(969,297,377,silver,11,1.61)
  column(969,423,510,silver,11,1.61)
  column(973,562,649,silver,11,1.61)
  row(966,1054,[392,412,527,550,665,691],black,8.52,1.56)
  row(1032,1095,[299,340,437,479,577,617],undefined,5.45,.97)
  row(1032,1095,[319,360,458,500,597,638],black,4.85,.81)
  row(1149,1212,[297,338,436,477,575,616])
  row(1149,1212,[318,359,457,498,596,637],black)
  row(1149,1212,[388,408,526,547,666,687],undefined,6.4,1.13)
  row(1227,1291,[384,405,526,546,665,686],undefined,4.15,.71)

  // The dark encapsulated parts stand over their two mounting holes.
  for(const [x,y] of [[324,351],[324,490],[325,628],
    [1265,340],[1271,482],[1272,620]]) axial(x,y,black,false,9.8,1.77,6.15)
  axial(169,720,black,true,9.8,1.77,6.15)

  // Additional components outside the repeated slices, above and below
  // the long card-edge connections.
  row(363,449,[725],silver,11,1.58)
  row(469,555,[723],silver,11,1.58)
  row(1044,1132,[274],silver,11,1.58)
  row(1148,1211,[274],silver,7.65,1.31)
  for(const [a,b] of [[331,392],[413,474],[493,555]]) {
    row(a,b,[763])
    row(a,b,[784],undefined,3.94,.73)
  }
  row(576,636,[762,782],undefined,3.94,.73)
  row(1091,1155,[740,761,781],undefined,5.75,.97)
  row(1170,1235,[720],black,5.75,.97)
  row(1170,1235,[740,760,781],undefined,3.94,.73)
  row(1250,1314,[720,740,760,781],undefined,3.94,.73)
  column(1057,739,776,undefined,5.2,1.42)
}

// The plated tongues differ in width and in their unpopulated positions.
function laminate(part,driver,pads,shadows,vias) {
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
    ctx.fillStyle=back ? '#19362184' : '#38313fa1'
    ctx.fillRect(0,0,width,height)
    const gold = ctx.createLinearGradient(0,0,width,30)
    gold.addColorStop(0,'#efc461')
    gold.addColorStop(.43,'#ffe6a4')
    gold.addColorStop(.76,'#d4a446')
    gold.addColorStop(1,'#ffdd90')
    ctx.fillStyle=gold
    drawCopper(ctx,driver,back,gold,pads,vias)
    // A dark ring of flux around each solder joint. Leave metallic
    // highlights to the curved fillet and the exposed end of the lead.
    if(back) {
      for(const [r,alpha] of [[1.56,.17],[1.23,.33],[1.04,.6]]) {
        ctx.fillStyle='rgba(40,21,9,'+alpha+')'
        ctx.beginPath()
        for(const [x,y] of pads) {
          const size=r+.1*Math.cos(x*11+y*13)
          ctx.moveTo(x+size,y)
          ctx.arc(x,y,size,0,Math.PI*2)
        }
        ctx.fill()
      }
    }
    ctx.fillStyle=gold
    for (const [x,y] of pads) {
      ctx.beginPath()
      ctx.arc(x,y,.88,0,Math.PI*2)
      ctx.fill()
    }
    if (back) { ctx.restore(); continue }
    // The high capacitor rows and core plane cast a broader penumbra
    // than the low axial components alongside them.
    contactShadows(ctx,spread => {
      for (const [x,y,w,h,lift=1,angle=0] of shadows) {
        const margin = spread*.7*Math.sqrt(lift)
        const a=w+margin, b=h+margin
        ctx.save()
        ctx.translate(x,y)
        ctx.rotate(angle)
        ctx.roundRect(.29*lift-a,-.53*lift-b,2*a,2*b,Math.min(a,b,3.2))
        ctx.restore()
      }
    })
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
    const r=img.data[i],g=img.data[i+1],b=img.data[i+2]
    // The green resist on the solder side covers the runs but leaves the
    // plated pads exposed. Resist carries relief without a metal highlight.
    const gold=THREE.MathUtils.smoothstep(r-b,23,73)
    const resist=THREE.MathUtils.smoothstep(g-b,25,66)
    img.data[i]=16+221*gold+118*(1-gold)*resist
    img.data[i+1]=208-99*gold-30*(1-gold)*resist
    img.data[i+2]=12+178*gold
  }
  mask.putImageData(img,0,0)
  etchedFinish(board,new THREE.CanvasTexture(foil))
  mesh(part,geometry,board)
}

function addCorePlane(core) {
  // Registers from PA4TIM's ControlCoreSetdetail photograph, with its
  // long axis horizontal and the lead-out combs at the right. The buried
  // conductors and the outer marking are distinct layers under the potting.
  function registerCore(ctx,w,h) {
    ctx.translate(0,h)
    ctx.rotate(-Math.PI/2)
    ctx.scale(h/773,w/421)
    ctx.translate(-9,-12)
  }
  const epoxy = material(0xffffff,.64,.08)
  epoxy.map = texture(570,960,(ctx,w,h)=>{
    ctx.save()
    registerCore(ctx,w,h)
    const resin=ctx.createLinearGradient(0,10,0,433)
    resin.addColorStop(0,'#a09968')
    resin.addColorStop(.19,'#7d703e')
    resin.addColorStop(.47,'#928246')
    resin.addColorStop(.77,'#726236')
    resin.addColorStop(1,'#968c56')
    ctx.fillStyle=resin
    ctx.fillRect(0,0,800,460)
    ctx.filter='blur(4px)'
    function trace(...points){
      ctx.beginPath()
      for(let i=0;i<points.length;i+=2) ctx.lineTo(points[i],points[i+1])
      ctx.stroke()
    }
    ctx.strokeStyle='#382f23cf'
    ctx.lineWidth=10
    trace(33,228,134,228)
    trace(143,97,356,97,356,32)
    trace(240,98,242,357)
    trace(438,102,448,358)
    trace(355,386,355,421)
    ctx.fillStyle='#32261dbd'
    for (const [x,y,a,b,n] of [[96,109,52,243,26],[138,70,174,31,18],
      [156,353,171,37,18],[375,64,130,32,14],[375,355,135,35,14],
      [564,69,193,33,20],[566,341,192,36,20]]) {
      ctx.fillRect(x,y,a,b)
      ctx.strokeStyle='#64462ad1'
      ctx.lineWidth=4
      for(let i=0;i<n;i++){
        if(a>b) trace(x+10*i,y-12,x+10*i,y+b+12)
        else trace(x-9,y+9*i,x+a+13,y+9*i)
      }
    }
    ctx.lineWidth=6
    ctx.strokeStyle='#382c1ec9'
    for(let i=0;i<7;i++){
      trace(559+18*i,85,559+18*i,193-16*i,751,193-16*i)
      trace(559+18*i,364,559+18*i,257+16*i,751,257+16*i)
    }
    ctx.filter='none'
    ctx.fillStyle='#e8d9ab4a'
    ctx.font='bold 35px monospace'
    for(const y of [98,355]){
      ctx.save()
      ctx.translate(505,y)
      ctx.rotate(Math.PI/2)
      ctx.fillText('M',0,0)
      ctx.restore()
    }
    ctx.restore()
    // Mottled amber resin. The variation is fixed in board coordinates.
    const grain=ctx.getImageData(0,0,w,h)
    let seed=71
    for(let i=0;i<grain.data.length;i+=4) {
      const x=(i/4)%w, y=Math.floor(i/(w*4))
      seed=Math.imul(seed,1664525)+1013904223|0
      const edge=Math.min(x,y,w-1-x,h-1-y)
      const value=(seed>>28)+4*Math.sin(x/31+y/27)+3*Math.cos(x/17-y/33)
        +4*Math.sin(x/9.2)*Math.cos(y/13.5)+29*Math.exp(-edge/22)
      for(let c=0;c<3;c++) grain.data[i+c]+=value
    }
    ctx.putImageData(grain,0,0)
  })
  box(core,epoxy,57,97.8,1.42,0,0,0,.44)
  const shield = new THREE.MeshPhysicalMaterial({
    roughness:.38,transparent:true,depthWrite:false,clearcoat:.32,clearcoatRoughness:.26
  })
  shield.map = texture(570,960,(ctx,w,h)=>{
    registerCore(ctx,w,h)
    ctx.fillStyle='#dad3a132'
    ctx.fillRect(0,0,800,450)
    ctx.strokeStyle='#fff2bf4a'
    ctx.lineWidth=4
    ctx.strokeRect(12,15,765,414)
    // The faded transfer on the surface has a separate, slightly glossy
    // clear backing. It is legible over the soft shapes under the cover.
    ctx.fillStyle='#7346043d'
    ctx.beginPath()
    ctx.roundRect(247,157,338,148,7)
    ctx.fill()
    const stain=ctx.createRadialGradient(488,249,2,488,249,56)
    stain.addColorStop(0,'#211403a3')
    stain.addColorStop(1,'#38200100')
    ctx.fillStyle=stain
    ctx.fillRect(428,178,119,126)
    ctx.fillStyle='#17130de8'
    ctx.font='bold 33px monospace'
    ctx.fillText('AMPEX',355,197)
    ctx.fillText('P/N 3250664-01',261,230)
    ctx.fillText('F',341,261)
    ctx.fillText('S/N FA 2107',265,292)
  })
  box(core,shield,57,97.8,.63,0,0,1,.3).castShadow=false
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
  const backing = new THREE.MeshStandardMaterial({
    color:0xbdaf76,roughness:.37,transparent:true,opacity:.28,depthWrite:false
  })
  box(core,backing,45,85,.8,0,0,-2.09,.35).castShadow=false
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
function drawCopper(ctx,driver,back,gold,pads,vias) {
  // Douglas Jones' four orthogonal photos, XYselectA/B and CoreSenseA/B.
  // Anchor both ends of each long edge independently. The B views are
  // mirror images in local X. Their copper is covered with green resist.
  const at=back ? (x,y)=>solderPoint(driver,x,y) : driver ? driverPoint : sensePoint
  const color=back?ctx.createLinearGradient(0,0,width,height):gold
  if(back) {
    color.addColorStop(0,'#8db858')
    color.addColorStop(.52,'#b5d881')
    color.addColorStop(1,'#7bbe73')
  }
  ctx.lineJoin='round'
  ctx.lineCap='round'
  ctx.fillStyle=gold
  const eyes=[...vias]
  const lands=[...pads,...vias]
  for(const [u,v] of vias) {
    ctx.beginPath()
    ctx.arc(u,v,1.02,0,Math.PI*2)
    ctx.fill()
  }
  const finger=driver ? driverPoint : sensePoint
  function path(coords) {
    ctx.beginPath()
    for(let i=0;i<coords.length;i+=2) ctx.lineTo(...at(coords[i],coords[i+1]))
  }
  const runs=[]
  function stroke(size,...coords) {
    const pts=[]
    for(let i=0;i<coords.length;i+=2) pts.push(at(coords[i],coords[i+1]))
    runs.push({size,pts})
  }
  function touches([x,y],run) {
    for(const {size,pts} of runs) {
      if(pts===run.pts) continue
      const r=(size+run.size)/2
      for(let i=1;i<pts.length;i++) {
        const [a,b]=pts[i-1], [c,d]=pts[i]
        if(x<Math.min(a,c)-r || x>Math.max(a,c)+r ||
           y<Math.min(b,d)-r || y>Math.max(b,d)+r) continue
        const u=c-a,v=d-b
        const t=Math.min(1,Math.max(0,((x-a)*u+(y-b)*v)/(u*u+v*v||1)))
        if((x-a-u*t)**2+(y-b-v*t)**2<r*r) return true
      }
    }
    return false
  }
  // The photos locate the ends of the foil separately from the holes.
  // Close sub-millimetre gaps only at a single unambiguous land and
  // leave existing branches alone. Hidden continuations stay omitted.
  function landing(p,run) {
    const [x,y]=p
    let land
    for(const [u,v] of lands) {
      const d2=(x-u)**2+(y-v)**2
      if(d2>1.8**2) continue
      if(land || d2<(.73+run.size/2)**2) return
      const t=1-.76/Math.sqrt(d2)
      land=[x+(u-x)*t,y+(v-y)*t]
    }
    if(land && !touches(p,run) && !touches(land,run)) return land
  }
  const line=stroke.bind(null,.79), heavy=stroke.bind(null,driver ? 1.13:1.31), bus=stroke.bind(null,2.68)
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
      const [u,v]=finger(x+pitch*i,y)
      const half=top?1.31:1.065
      ctx.fillRect(u-half,v,2*half,(top?height:0)-v)
      ctx.beginPath()
      ctx.arc(u,v,half,0,Math.PI*2)
      ctx.fill()
      lands.push([u,v])
      if (holes.includes(i)) eyes.push([u,v])
    }
  }
  // Include the small holes visible at the contact heels in the two
  // B views. Both drawings count from the same physical end of the comb.
  const driverEyes=[0,2,4,6,7,8,9,10,11,13,14,15,16,18,19,20,21]
  const senseEyes=[0,1,4,6,8,9,10,11,12,13,14,15,16,17,18,19,20,21]
  const senseRight=[10,11,14,15,16,17,18,19,20,21]
  if (driver) {
    comb(189,779,15.9,22,[12,17],false,driverEyes)
    comb(905,780,15.95,22)
    comb(463,252,19.66,4,[],true,[0,1,2,3])
    comb(628,252,19.62,18,[],true,[16,17])
  } else {
    comb(210,799,15.48,22,[2],false,senseEyes)
    comb(900,798,15.56,22,[12,13],false,senseRight)
    comb(633,283,19.24,18,[],true)
  }
  ctx.fillStyle=color
  if (driver && back) driverRear(line,heavy,bus)
  else if (driver) driverCopper(line,heavy,bus)
  else if (back) senseRear(line,heavy,bus,fill)
  else senseCopper(line,heavy,bus)
  ctx.strokeStyle=color
  for(const run of runs) {
    const {size,pts}=run
    const start=landing(pts[0],run),end=landing(pts.at(-1),run)
    if(start) pts.unshift(start)
    if(end) pts.push(end)
    ctx.beginPath()
    ctx.moveTo(...pts[0])
    for(let i=1;i<pts.length;i++) ctx.lineTo(...pts[i])
    ctx.lineWidth=size
    ctx.stroke()
  }
  ctx.fillStyle='#322c20'
  for(const [x,y] of eyes) {
    ctx.beginPath()
    ctx.arc(x,y,.56,0,Math.PI*2)
    ctx.fill()
  }
}

function senseCopper(l,h,b) {
  // CoreSenseA, top-left origin. Finger centres are shared with comb().
  // The first and third groups have isolated heel lands between the runs.
  const left=i=>210+15.48*i
  const right=i=>900+15.56*i
  h(left(1),799,222,789,54,789,54,702,76,694,76,663,68,654)
  l(left(3),799,231,775,137,775,137,756)
  l(left(5),799,240,766,166,766,136,739,76,739,76,756)
  l(left(7),799,290,782,275,755)
  l(left(8),799,319,786,319,775,289,747,275,734)
  l(left(10),799,359,789,359,780,349,767,349,739,288,730,274,715)
  l(left(11),799,366,785,356,762,356,733,291,724,283,715,283,681,275,673)
  l(left(12),799,382,785,365,761,363,725,348,716,329,717,300,717,
    292,716,292,667,275,653)
  l(left(15),799,440,791,401,791,401,771,382,771,376,757,376,726,382,716)
  l(left(17),799,473,782)
  l(left(18),799,487,778,481,771,411,771,411,761)
  l(left(19),799,508,784,493,784)
  l(left(21),799,538,791,589,791,607,781,620,781,635,764)

  // Two outer perimeter tracks. The wide bus steps in under the first
  // upright glass diode. The L below the handle runs between the leads.
  l(142,450,195,401,195,341,336,292,387,281,483,281,505,286,547,286,572,307)
  l(213,347,339,303,390,288,483,288,501,293,532,293,543,306,543,315)
  b(213,347,232,357,340,357,353,341,385,341,396,327)
  h(75,429,75,468,141,468,150,468,150,506,195,506,195,450,159,454)
  l(77,490,140,511)
  h(77,511,77,530,114,530,140,531)
  l(213,388,213,426)
  l(213,471,213,510)
  l(213,550,222,550,222,571,213,571)
  h(156,551,166,579,213,602,213,592)
  h(165,517,196,581,243,581,243,502,257,480,310,480,320,446,380,417)
  h(77,572,106,583,126,583,140,613)
  l(163,676,174,658,174,616)
  l(140,695,168,681,186,659,186,616,212,613)
  l(76,716,190,716,190,676,202,662,202,639,211,629,276,629,302,648,
    302,709,317,709,344,709,356,705,368,705,382,716,392,734)
  l(212,735,206,735,206,684,222,684,222,653,213,653)
  l(212,755,206,756,222,756,222,694,213,694)
  l(275,571,264,572,264,600,275,592)
  l(275,592,298,592,310,609,310,661.5)
  l(325,644,307,665,307,702,334,702,356,697,378,697,399,716,396,693)

  // The left hand stages repeat with a small offset between the pins
  // on the TO-18 packages. Register the ends at each individual lead.
  l(275,388,284,382,357,382,357,357,374,357)
  l(275,490,356,490,356,534,380,534)
  l(275,550,300,568,358,568,380,554)
  l(324,474,343,453,375,450)
  l(362,638,347,632,329,632,325,644)
  l(319,673,311,673,311,697,334,702)
  for(const [dy,trans,cap,can,lead,casePin,edge] of [
    [0,[471,406],[475,313],[589,347],[592,320],[374,357],[629,383]],
    [138,[475,542],[468,455],[598,490],[590,454],[379,498],[631,516]],
    [276,[476,681],[474,594],[586,630],[585,586],[373,638],[632,655]]
  ]) {
    l(319,417+dy,320,406+dy,461,406+dy,...trans)
    l(396,397+dy,403,383+dy,534,383+dy,550,396+dy)
    l(...casePin,403,358+dy,450,358+dy,458,367+dy)
    l(458,347+dy,469,347+dy,...cap,495,336+dy,574,336+dy,...can)
    l(510,307+dy,510,315+dy,577,315+dy,...lead)
    l(572,367+dy,594,375+dy,608,375+dy,...edge)
  }
  l(598,311,612,329,629,368,629,383)
  l(602,454,612,463,631,487,631,516)
  l(597,586,613,607,632,642,632,655)
  l(363,317,342,317,324,335)
  l(396,306,376,306,369,308)
  l(396,327,375,327,375,317)
  l(396,465,374,465,375,450)
  l(396,603,375,603,362,590)
  l(482,406,490,417,536,417,550,417)
  l(396,417,396,426,453,426,479,430,537,430,550,437,572,444)
  l(396,445,396,434,457,434,474,446)
  l(487,542,491,555,540,555,550,554)
  l(396,554,396,564,453,564,479,568,538,568,550,574,572,582)
  l(396,582,396,572,460,572,480,585)
  l(515,689,520,693,535,689)
  h(449,725,449,706,583,706,590,699,636,692)
  h(392,763,392,734,621,734,656,701,675,701)
  l(392,744,646,742,671,721)
  l(392,751,649,751,672,733)
  // Header feed-throughs disappear under the Ampex module.
  l(633,283,657,307,657,328,672,344)
  l(652,283,667,301)
  l(653,330,647,345,658,364,658,452,679,462)
  l(653,365,645,391,645,461,675,478)
  l(631,516,631,482,672,494)
  l(636,554,654,548,671,536)
  l(632,655,642,628,653,566,672,551)
  l(636,692,642,692,658,588,677,564)

  // The right-hand amplifier bank starts higher and has a different
  // layout around the silver cans and the outer pair of upright diodes.
  for(const [dy,lower,upper,outer,base,signal] of [
    [0,[996,348],[1120,308],[999,306],[1108,308],[1119,392]],
    [139,[1002,489],[1127,447],[995,436],[1115,447],[1121,532]],
    [278,[999,618],[1122,588],[1000,573],[1110,588],[1123,671]]
  ]) {
    l(...lower,1023,328+dy,1131,328+dy,...upper)
    l(...outer,1012,299+dy,1023,307+dy,...base)
    l(1149,338+dy,1166,338+dy,1166,297+dy,1212,297+dy)
    l(...signal,1135,374+dy,1170,374+dy,1187,386+dy,1227,dy===0?384:dy+387)
    l(1149,408+dy,1153,396+dy,1228,396+dy,1227,405+dy)
  }
  l(969,377,992,365,1017,365,1032,360)
  l(969,510,991,504,1016,504,1032,500)
  l(973,649,991,643,1016,643,1032,638)
  l(969,423,1012,417,1028,424,1110,424,1127,418,1193,418,1212,408)
  l(995,436,1007,432,1111,432,1128,425,1228,425,1236,434)
  l(990,489,1001,473,1001,445)
  l(973,562,1004,558,1028,564,1032,577)
  l(1116,579,1135,565,1226,565,1240,573)
  l(1054,665,1034,657,1044,648,1091,648,1114,652,1134,648,1198,648)
  h(966,665,1016,681,1054,691)
  l(942,455,951,452,951,410,957,402,957,358,965,346,965,312)
  l(942,470,965,454,965,409,966,390)
  l(942,483,966,473,990,489)
  l(942,500,965,490,969,510)
  l(942,523,955,523,966,550)
  l(942,561,961,576,973,562)
  l(942,575,962,591,962,658,966,665)
  l(942,588,954,603,954,682,966,691)
  l(960,283,960,301,965,312)
  // Right perimeter, interleaved return rails and the three short lower
  // strings. The last five fingers turn below the lowest resistor row.
  l(1114,295,1124,285,1233,285,1237,352)
  l(1212,318,1194,318,1194,369,1241,375,1241,411,1273,449,1273,568,
    1285,581,1285,636,1303,636,1303,677,1270,677,1259,689,1240,696)
  l(1265,356,1252,381,1252,406,1285,441,1285,510,1291,526)
  l(1292,384,1302,391,1302,504,1291,526)
  l(1212,457,1198,463,1198,508,1238,514,1262,514,1262,449,1236,434)
  l(1292,545,1313,551,1313,695,1325,707,1325,781,1314,781)
  l(1212,596,1198,600,1198,656,1262,656,1262,526,1227,526)
  l(1212,596,1228,599,1235,629)
  l(945,701,1035,701,1054,691,1121,693,1132,686,1181,686,1227,686,1242,686,1262,665,1291,665)
  l(948,710,1036,710,1047,701,1122,701,1131,696,1240,696)
  l(948,718,1039,718,1048,711,1123,711,1135,703,1245,703,1250,720)
  l(1057,739,1057,729,1123,729,1135,719,1170,720)
  l(1170,720,1250,720,1291,720,1291,686)
  l(1170,720,1167,729,1296,729,1314,739)
  l(1170,740,1167,750,1298,750,1314,760)
  l(1170,760,1167,770,1301,770,1314,781)
  h(right(3),798,930,780)
  for(const [i,v] of [[4,772],[5,756],[6,744],[7,731]]) h(right(i),798,942,v)
  l(right(8),798,971,744,946,725)
  l(right(9),798,1020,757,971,744)
  l(right(10),798,1034,749,1034,735,1049,721,1121,721,1134,710,1244,710,1250,720)
  l(right(11),798,1071,778,1056,778,1047,751,1057,739)
  l(1057,739,1071,751,1075,770,1134,770,1154,761)
  l(1091,761,1120,743,1170,740)
  l(right(17),798,1182,781,1170,781)
  l(right(18),798,1197,775,1203,770)
  l(right(19),798,1211,779,1215,770)
  l(right(20),798,1227,781,1235,781)
}

function senseRear(l,h,b,f) {
  // CoreSenseBweb, solder face. The two vertical bars at the left
  // separate the banks: each branch terminates on its own side.
  b(138,295,295,295,295,394,352,440,364,440,386,430)
  b(361,440,408,560,408,694,398,700)
  b(243,834,242,776,165,728,165,315,201,315)
  b(220,335,220,329,189,329,189,728,211,744,317,744,328,712)
  b(261,333,271,338,273,398,287,416,287,662,310,685,365,694,378,713,403,713,
    436,691,677,691,708,714,749,714,839,675,839,607,858,596,858,559,
    840,544,840,467,858,456,858,425,842,407,842,309,1001,309,
    1243,361,1284,404,1279,645)
  b(1143,832,1145,808,1155,801,1251,801,1251,670,1220,647,
    1219,608,1201,598,1222,568,1223,425,1170,390)
  b(1158,832,1176,820,1275,820,1275,661,1263,650,1263,415,1227,377,
    1003,320,929,320,929,742,722,742,696,724,436,728,410,742,361,742,348,712,296,712)
  b(917,757,917,768,1014,768,1057,747,1065,730,1065,707,1078,692,1078,664,1096,664)
  b(975,335,959,335,959,737)
  b(1006,347,1006,357,1021,357,1014,733,1006,750)
  b(697,470,709,470,709,694,721,701)
  b(409,628,708,628)
  f(436,490,697,490,697,594,653,594,653,610,436,610)
  f(475,477,612,340,659,340,654,363,654,477)
  // Returns round the header. The top row is split in two with
  // a gap above the diagonal lines leading into the Ampex plane.
  h(399,313,409,380,415,388,415,482,697,482,697,385,722,385,779,460,814,469)
  l(438,312,422,340,422,363,430,375)
  l(437,315,445,324,436,342,436,358,451,370,451,397,443,406,430,406)
  l(431,419,448,419,516,350,516,332)
  for(let i=0;i<4;i++) {
    const u=545+i*10.4, v=433+12.6*i
    l(429,v,451+6*i,v,u,351,u,327,535+19.6*i,316)
  }
  l(688,314,660,357,660,470,684,470)
  l(707,314,672,368,672,457,684,457)
  l(725,314,691,363,691,394)
  l(697,438,711,438,711,406)
  l(697,411,711,411)
  l(712,364,727,358,746,381,797,381,812,368,812,333,825,315)
  l(735,329,724,342,749,366,785,366,796,357,796,332)
  l(734,396,739,396,762,425,799,425,823,388,823,340)
  l(727,460,753,500,769,500)
  l(759,481,778,481,792,475)
  l(814,469,813,546,799,558,799,600,814,612,814,664)
  l(730,607,745,637,762,637,766,629)
  l(767,621,757,629,781,629,793,621)
  l(772,674,777,672,793,661)
  for(const y of [367,413,508,551,646,693]) l(855,y-9,875,y,912,y,912,y-10)
  for(const y of [409,551,691]){
    h(121,y,165,y)
    h(189,y,249,y,249,y-54,259,y-54)
    l(126,y,126,y-54,116,y-54,116,y-63)
    l(208,y-28,222,y-28,222,y-54,232,y-54,232,y-64)
    l(239,y+33,256,y+15,279,y+15)
    if(y>409) l(262,y-12,275,y-12,275,y+5,279,y+12)
    l(320,y-76,342,y-66,355,y-66)
    l(320,y-56,342,y-46,355,y-46,355,y-37,361,y-30)
  }
  // Short links around the left latch and the two cut corners.
  l(137,297,137,342,102,342,89,360)
  l(124,376,94,376,66,394,76,442,61,445,61,461,85,461)
  l(74,430,85,430,85,461,50,520,78,559,78,581,55,581,55,679,77,694,77,715,55,715)
  l(61,565,42,565,42,706,68,706)
  l(85,461,145,461,145,473)
  l(120,515,94,515,94,590,65,590)
  l(145,613,145,601,55,601)
  l(63,726,94,726,94,664,126,664)
  l(41,709,41,743,95,795,114,795)
  l(134,834,138,816,126,790,212,790,212,834)
  l(57,716,57,734,152,739,191,758)
  l(109,775,122,770,181,770,188,779)
  l(268,779,254,779,254,821,269,821)
  l(269,821,297,823,318,817,354,747,648,747,718,805,886,805,
    886,785,966,785,977,792)
  l(278,801,298,812,308,809,345,723,358,744)
  // Parallel take-offs from the two card-edge tongues.
  for(let i=0;i<8;i++) {
    const y=754+i*7.7
    l(321+i*15.6,834,407+i*3,y,634-i*6,y,681-i*12.46,810.4+i*.18)
  }
  l(446,834,459,828,551,828,569,812)
  h(728,743,750,767,868,767,868,799)
  h(842,744,842,767)
  l(732,817,754,824,842,824,850,833)
  l(892,822,914,822,925,806,965,806,976,818)
  l(1049,720,1035,720,1035,689,1065,689,1065,582,1096,582)
  h(1047,534,1053,523,1053,493,1037,486,1037,408,1140,408,1140,480,
    1179,480,1179,584,1206,611,1206,639)
  h(1036,676,1051,668,1051,633,1035,626,1035,565,1048,565)
  l(1097,461,1077,461,1077,561,1096,561)
  l(1077,500,1097,500)
  for(let i=0;i<6;i++){
    const x=1107+i*8.1
    const y=[621,562,550,537,528,518][i]
    const finger=1002+i*15.4
    const path=[finger,836,finger,796+i*6,x,747+i*2,x,y]
    if(i>=3) {
      const u=1100+(i-3)*7, v=[461,438,417][i-3]
      path.push(u,y-31,u,v,1097,v)
    }
    else if(i>0) path.push(1096,i===1?562:y-7)
    else path.push(1096,621)
    l(...path)
  }
  l(1111,835,1128,821,1147,776,1205,776,1221,760)
  l(1161,587,1180,622,1180,655,1213,679)
  l(1279,645,1317,645,1317,688,1305,688)
}

function driverCopper(l,h,b) {
  // XYselectA. The two tongues fan out independently. The upper rows
  // at the left follow the sloping edge before meeting the capacitor row.
  h(463,250,441,271,242,271,75,307,75,319)
  h(483,250,454,280,270,280,254,287,198,287,102,307,102,319)
  h(503,250,462,287,315,287,295,298,178,298,127,307)
  h(522,250,464,295,364,295,357,300,339,300,337,307,337,319)
  h(628,251,610,272,530,272,488,296,472,296,464,302,457,307,457,319)
  h(648,251,622,279,535,279,495,304,480,307,480,319)
  h(668,251,631,286,542,286,517,307,517,319)
  h(688,251,680,259,671,259,633,293,549,293,554,307,542,319)
  h(708,251,695,267,679,267,636,300,587,300,581,307,571,319)
  h(728,251,705,280,681,280,640,306,629,319)
  h(748,251,720,291,682,291,660,307,660,319)
  for (const [i,u] of [[7,726],[8,748],[9,785],[10,810],[11,829],[12,840],[13,859],
    [14,898],[15,950]]) h(628+i*19.62,252,u,306,u,317)
  h(961,250,970,286,1011,286,1014,391)
  // Short tracks visible in the gaps between the dipped bodies.
  l(191,319,188,307,179,340,179,372,177,386)
  l(274,319,274,307,265,340,265,372,259,386)

  // Parallel returns around the left extractor. The outside run widens
  // into a band behind the pair of large parts at the bottom left.
  b(189,779,183,771,29,771,31,579,45,579,45,614)
  h(50,372,35,353,35,378,70,419,32,453,31,579)
  h(74,372,81,389,81,427,42,457,42,570,106,570,112,576,125,581)
  h(77,372,91,392,91,431,51,455,51,560,110,560,116,565,148,565,159,575,183,575,211,573)
  h(101,372,101,445,84,445,59,461,59,552,117,552,124,558,166,558,177,566,206,566,217,581)

  // The vertical strips run in the narrow gaps between links.
  // They bend back to the solder pads at alternating ends of a row.
  for(const [start,x,u] of [[102,105,114],[127,126,135],[159,147,155],
    [159,167,177],[188,189,197],[220,210,218]]){
    h(start,372,x,386,x,420,u,433)
  }
  for(const [start,x,u] of [[274,273,259],[311,294,282],[311,315,305],[337,336,326],
    [367,357,348],[396,378,369],[422,399,391],[422,420,413],[457,441,433]]){
    h(start,371,x,382,x,424,u,435)
  }
  h(249,372,233,381,233,392,239,386)
  h(455,434,462,426,462,397,454,389,474,389,492,436)
  for(const [start,x,u] of [[517,524,514],[542,545,535],[571,566,556],[609,587,577],
    [609,608,598],[634,629,620],[659,643,639],[694,691,698],
    [718,712,720],[748,733,742],[748,754,763],[777,775,786],[810,796,806],
    [834,817,826],[859,838,848],[859,858,868],[904,879,890],[904,900,910]]) {
    h(start,371,x,382,x,423,u,434)
  }
  h(926,370,921,383,921,420,910,433)
  h(659,371,659,397,673,397,681,392)

  // The tall traces to the right change direction above the front row.
  h(973,300,973,362,984,375,984,449,1000,460,1000,490,1100,490,1100,458,
    1068,437,1068,374,1081,374,1081,315,1070,296)
  h(995,392,1005,409,1005,451,1021,462,1037,451)
  h(1016,438,1026,428,1026,396,1038,392)
  h(1038,438,1047,438,1047,356,1070,343)
  h(1100,297,1111,309,1111,373,1089,373,1089,437,1124,451)
  h(1128,296,1118,309,1118,369,1132,373,1132,439,1166,450)
  h(1160,297,1146,325,1146,370,1157,381,1157,415,1166,438)
  h(1192,296,1178,316,1178,384,1188,397,1188,484,1214,484,1214,445,1228,438)
  h(1186,392,1197,401,1197,437,1205,438)
  h(1251,449,1272,438)

  // The two elbows flanking the right handle leave room for the screw.
  h(1269,296,1317,369,1283,417,1272,438)
  h(1271,325,1299,370,1287,395,1272,395)
  h(1205,392,1226,409,1249,409,1249,393)
  h(1288,516,1280,491,1231,491,1225,485,1225,462,1228,438)
  h(1294,516,1301,545,1330,555,1330,723,1312,723,1312,756,1071,756,1071,738,1094,738)
  h(1272,438,1300,407,1340,444,1340,732,1319,732,1319,765,1071,765,1071,756)
  h(1249,516,1264,541,1323,560,1323,713,1294,713,1294,741)
  h(1213,516,1228,553,1261,568,1279,580,1279,623,1302,652,1302,702,1273,702,1273,693)

  // Three ranks of cans. Stop where the photographs lose the run
  // under a flange. Some obscured ends cannot be assigned to a pin.
  h(62,472,62,480,105,511)
  h(72,472,106,502,132,502,132,513,138,519)
  h(103,473,143,473,143,514)
  h(149,471,159,471,176,512)
  h(177,472,184,494,210,514)
  h(155,433,179,458)
  h(177,434,215,458)
  h(197,433,229,464,242,493,426,493,442,463)
  h(218,433,237,457,257,457,265,468)
  h(239,435,248,448,503,448,517,464)
  h(295,472,295,483,412,483,417,471)
  h(452,463,461,473,461,501,530,501,545,514,554,514)
  h(477,467,470,477,470,492,533,492,544,501,649,501,649,518,641,518)
  h(483,471,483,482,523,482,523,471)
  h(556,432,556,445,763,445,779,461)
  h(559,471,559,482,592,482,597,470)
  h(550,469,550,492,626,492,648,486,716,486,725,469,718,469)
  h(674,471,674,478,711,478,711,470)
  h(749,470,765,492,876,492,892,467)
  h(790,458,806,434)
  h(781,472,774,481,759,481,749,470)
  h(823,472,865,472,865,468)
  h(877,499,909,499,926,471,941,471)
  h(853,513,877,499)
  h(939,508,945,501,1099,501,1110,492,1221,492,1239,505,1249,513)
  h(1126,510,1126,503,1192,503,1203,511)

  // The left group steps down around the switch. The next group has
  // three separate stepped runs between the second and third rows.
  h(67,524,67,548,113,548,122,554,160,554,173,562,259,562,279,546,293,546,334,580)
  h(105,524,105,540,139,540,149,548,174,548,184,555,254,555,275,538,293,524)
  h(144,524,144,534,168,534,176,544,188,544,198,550,248,550,266,531,294,523)
  h(255,524,275,502,427,502,442,470)
  h(293,524,320,551,340,556,366,585)
  h(333,524,343,543,353,546,367,577)
  h(372,524,372,584)
  h(408,525,396,529,384,558,384,575,408,585)
  h(415,525,399,549,399,573,407,581)
  h(438,479,433,520,422,537,414,537,410,558,442,581)
  h(492,525,492,546,457,546,450,557,462,577,453,588)
  h(521,520,514,532,514,557,468,557,460,565,470,583,463,610,497,610,510,624)
  h(478,583,474,563,518,563,530,555,607,555,620,552,749,552,783,519)
  h(597,522,597,546,534,546,522,523)
  h(485,592,579,592,579,562,780,562,819,517)
  h(666,581,655,573,655,562)
  h(792,583,802,570,857,512)
  h(859,520,873,544,931,544,937,521)
  h(939,512,955,512,970,522,964,538,964,577,975,583)
  h(985,520,984,539,984,563,1007,580)
  h(996,501,1010,517,1001,534,1001,556,1017,578)
  h(1025,518,1025,566,1043,581,1022,605,1012,621)
  h(1048,517,1042,548,1068,563,1089,559,1101,571,1116,558,1153,558,1170,541,1170,516)
  h(1055,518,1055,534,1128,534,1136,524,1131,516)
  h(1167,518,1152,543,1113,543,1100,557,1093,557,1087,552,1077,553,1065,549,1055,534)
  h(1175,519,1185,557,1160,573,1160,611,1183,611,1194,627)
  h(1196,517,1190,554,1167,573,1167,581)
  h(1202,517,1197,557,1229,585,1219,598,1160,598)
  h(1209,517,1209,552,1239,582,1230,597,1207,617,1214,627)
  h(1253,583,1253,607,1239,626)
  h(1294,581,1294,609,1291,626)

  // On the right tongue the first eleven fingers have visible tracks.
  // The remaining contacts stop at their heels on the component face.
  h(201,641,188,654,188,677,177,689,137,689,137,695)
  h(115,668,115,682,100,694,100,712,94,742)
  h(123,740,123,690,116,674)
  h(137,695,137,721,158,736,192,736,195,742)
  h(132,737,163,753,196,753,221,780)
  h(205,779,188,762,141,762,137,741)
  h(203,694,217,690,217,633,227,624,227,601,217,590)
  h(236,779,236,654,226,633,241,615,249,590)
  h(268,779,259,757,259,700,254,694)
  h(285,779,278,757,278,736)
  h(301,779,294,756,294,733,280,710,280,695)
  h(316,779,316,735,295,703,295,687,317,670)
  h(332,779,337,756,337,730,316,696,316,680,339,670)
  h(349,779,359,751,359,734,337,695,337,678,358,670)
  h(396,779,379,754,379,716,362,675)
  h(413,779,400,753,400,701,408,690,408,695)
  h(428,779,443,754,443,678,447,670)
  h(445,779,464,755,464,684,454,669)
  h(476,779,494,756,494,691,490,670)
  h(492,779,505,751,505,699,506,675)
  h(524,779,537,769,569,769,569,709,570,677)
  for(const [x,u] of [[276,292],[296,292],[317,334],[339,334],[358,373],
    [381,373],[401,413],[422,413],[447,446],[470,485],[490,485]]){
    l(u,592,u,610,x,626)
  }
  h(605,589,619,601,619,615,632,615)
  h(637,592,674,592,674,577)
  h(704,593,704,607,870,607,888,583,901,577)
  for(const [x,u] of [[905,895],[938,923],[1013,986],[1093,1038],[1128,1067]]){
    h(x-6,580,u+12,606,u,615)
  }

  // Parallel traces passing between the lower resistor leads to the ROM.
  h(590,679,590,771,893,771,906,781)
  h(594,677,611,693,611,762,898,762,921,781)
  h(632,678,632,753,903,753,937,781)
  for(const [start,x,u] of [[655,653,651],[695,674,674],[695,695,695],
    [718,704,715],[750,754,746],[773,762,774],[802,813,805],[831,822,834],[866,848,865]]) {
    h(start,677,x,696,x,731,u,743)
  }
  h(715,691,744,691)
  h(774,691,805,691)
  h(948,691,980,691)
  h(953,781,910,745,892,732,873,720,868,681)
  h(968,781,930,743,902,725,895,679)
  h(984,781,961,751,961,716,932,704,932,679)
  h(1000,781,970,742,970,715,999,699,1007,679)
  h(1016,781,999,750,999,720,1029,700,1038,679)
  h(1032,781,1029,750,1029,724,1058,701,1055,693)
  h(1048,781,1055,751,1055,730,1080,713,1080,688,1067,678)
  for(let i=0;i<8;i++){
    const u=1100+21*i
    h(u-6,627,u+9,645,u+9,676,u+14,691)
  }
  h(1094,693,1109,724,1294,724)
  h(1114,693,1128,713,1294,713)
  h(1134,693,1149,702,1273,702)
  h(1094,741,1254,741)
}

function driverRear(l,h,b) {
  // Fan-in from the top comb to the staggered runs above the capacitors.
  l(373,273,420,267,420,251)
  l(442,250,437,310)
  l(462,250,492,352,1006,345,1017,332,1138,332,1153,318,1285,318,1285,311)
  l(481,250,523,346,1000,336,1012,324,1071,324,1078,312)
  l(501,250,551,339,977,333,992,311)
  l(520,250,553,312)
  l(539,250,583,310)
  l(557,250,606,329,952,325,960,312)
  l(576,250,639,307)
  l(596,250,661,310,671,314)
  l(615,250,685,307,685,325,779,325,787,313)
  // Six separate tracks leave the main tongue, with a seventh
  // perimeter run entering from the four-contact tongue to its right.
  for(const [i,end] of [1108,1138,1197,1226,1256,1286].entries()){
    const x=634+19.56*i,y=307-8.51*i
    l(x,250,694+10.9*i,y,1091+i*2.4,y-7,end,308-.01*(end-1108))
  }
  l(837,242,837,255,1106,250,1315,302)
  l(333,274,350,302,363,302)
  h(170,289,170,268,211,268,267,362,295,373,1034,367,1034,346,1154,346,
    1154,362,1303,362)
  h(213,402,269,405,308,407,536,407,550,402,839,398,851,403,909,403,
    925,393,1254,393,1324,438,1324,731,1187,731,1158,711,1104,711,
    1091,722,941,722,941,680,896,680)
  h(300,411,532,411,548,405)
  l(235,355,209,372,209,403)
  l(327,395,446,395,453,385)
  l(86,365,38,424,32,744,57,746)
  h(135,276,103,344,103,375,90,394,90,416,53,445,53,600,62,596)
  h(170,291,138,347,138,361,122,361)
  h(200,289,154,345,154,368,139,384)
  l(112,397,112,412,66,448,66,492,133,514,133,535,99,544,84,544)
  l(117,436,131,402,196,402,200,391)
  l(138,437,141,417,211,417,223,436)
  l(89,489,83,487,83,449,95,440,108,440,116,453)
  l(89,489,139,501,139,525)
  l(139,493,155,476,178,476)
  l(116,479,147,454,155,454)
  l(178,441,178,493,139,493)
  l(63,533,113,533)
  l(68,506,108,507)
  l(176,520,193,491,283,491,283,527,299,545,358,545,373,526)
  l(150,533,188,533)
  l(188,533,203,533,218,501,269,501,274,512)
  l(209,548,220,512,253,512)
  l(206,455,251,477,267,469,267,439)
  l(247,440,255,430,393,427)
  l(199,436,223,436)
  l(285,478,290,469,313,469,313,440)
  l(318,464,318,481,365,481,365,465)
  l(328,478,357,468,357,438,348,438)
  l(403,465,418,439,418,425,531,423,549,411,841,407,854,412,914,411,
    928,402,1248,401,1314,442,1314,719,1186,719,1162,701,1094,701,1082,711,1082,722)
  // Four traces around the upper-right margin, each with different landings.
  l(553,391,781,389,793,393,816,393,824,386)
  l(849,383,860,390,915,390,932,386,1253,383,1266,392)
  l(517,385,517,392,553,391)
  h(1101,376,1101,364,1137,364)
  l(1185,328,1203,339,1304,339,1304,395,1333,432,1333,753,1180,753,1170,766)
  l(1237,328,1317,328,1317,350)
  l(1292,438,1251,411,927,411,914,418,569,422,569,443,547,466,534,477)
  l(1108,413,1108,434,1192,434,1201,452)
  l(1251,422,1251,441,1261,450)
  l(1269,422,1292,438,1292,450)
  l(1094,448,1078,448,1078,473,1098,503)
  l(1134,457,1164,457)
  l(1100,473,1111,482,1190,482,1200,470,1217,470)
  l(1258,470,1296,470)
  l(1062,427,1034,456,1042,471,1028,494)
  l(1079,425,1065,440,1053,462,1053,484,1071,484,1088,515)
  l(1039,425,1018,445,1018,470)
  l(1018,419,1002,437,1002,493,993,499)
  l(972,424,927,452,927,489,944,507)
  l(944,424,921,443,916,453)
  l(939,475,977,491,961,533,948,528)
  l(927,489,956,504,948,528)
  l(928,425,910,438,873,438,853,424)
  l(874,449,886,449,886,461,864,461)
  l(845,421,845,437,874,449)
  l(833,423,853,449,853,488,919,488,934,507)
  l(805,427,813,433,813,501,796,503)
  l(766,455,796,503)
  l(744,425,734,493,728,500)
  l(669,421,669,441,699,441,711,460)
  l(660,423,660,472,689,504)
  l(620,423,625,442,625,481,651,509)
  l(576,422,590,441,590,473,617,502)
  l(496,430,522,464)
  // Two groups of closely spaced cross-board buses weave through the rows.
  l(290,519,323,519,338,488,516,488,529,496,562,496,562,527)
  l(330,511,344,498,506,498,527,505,545,505)
  l(311,535,348,535,361,522)
  l(62,569,152,550,242,550,231,533)
  l(149,569,154,561,238,561,255,551,278,551,293,561,360,561,379,550,427,550,427,538,418,531)
  l(178,582,178,574,189,569,246,569,255,576,283,576,291,586,291,597,302,594)
  l(231,533,271,545,297,545,305,551,369,551,381,543,413,543,418,531)
  l(346,576,361,566,393,566,407,558,484,558,503,588)
  l(445,509,435,519,462,550,513,550,513,608,531,616)
  l(457,505,463,518,479,518,496,538,613,538,642,566,795,566)
  l(496,523,512,523,512,531,498,531)
  l(541,527,567,527)
  l(570,477,570,486,587,486,587,527,603,527)
  l(590,473,588,478,588,522,614,528,647,558,871,558,895,540,880,516,896,516)
  l(628,489,628,527,652,527,658,550,824,550,839,536,874,536,887,528)
  l(672,517,663,517,663,529,687,529,690,541,817,541,817,515,829,504,835,503)
  l(727,525,746,501,762,501,784,529,804,529)
  l(907,527,916,543,934,543,941,549,968,542,988,522)
  l(974,515,998,514,1010,535,1021,535)
  l(1021,535,1144,535,1165,511,1190,511,1204,492,1269,492,1273,532,1256,541,
    1160,541,1152,548,975,548,939,560,919,550,895,540)
  l(1186,524,1260,524,1252,500)
  l(1289,499,1301,506,1301,559,1314,559)
  l(1294,521,1282,577,1314,577)
  l(1269,599,1300,610)
  l(62,595,76,604,135,604,149,595)
  l(149,595,157,585,170,585,186,638,250,638,263,647,377,647,401,633,438,633,438,583)
  l(190,595,245,598,245,587)
  l(235,627,260,596,264,595)
  l(264,595,287,604,346,604,365,588)
  l(274,627,273,636,341,636,354,616,384,619)
  l(274,627,303,627,325,620)
  l(381,597,381,582,398,582,411,564,419,567)
  l(406,580,446,582)
  l(452,595,498,595)
  l(532,567,531,598,564,614,564,627,442,619)
  l(532,567,590,617)
  l(579,571,588,580,588,602,619,618)
  l(602,575,602,597,636,616,636,641)
  l(627,572,627,588,660,618,660,637,841,637,841,609,819,598,819,575)
  l(659,568,659,595,695,631,806,631,806,619,783,601,783,576)
  l(684,566,710,590,710,617)
  l(721,566,757,618)
  l(799,572,778,572,778,609,794,615)
  l(797,574,797,597)
  l(822,578,833,570,833,595,848,615)
  l(859,578,862,576,854,597,865,613,865,644,401,644,382,656,264,656,251,648,161,648,161,627)
  l(190,595,204,630,257,630,270,639,370,639)
  l(144,663,375,663,405,652,861,652,879,664)
  l(275,692,282,682,389,682,406,662,498,662,506,670)
  l(511,652,520,660,618,660,618,670)
  l(892,577,890,567,912,557,928,557,938,566,970,553,1070,553,1085,561,1102,553,1146,563)
  l(885,658,902,618,902,589,892,577,910,565,931,577)
  l(911,590,950,594,980,557,1021,557,1030,567)
  l(945,615,964,628,975,605,1019,605,1043,594,1034,580,1045,560,1072,560)
  l(984,590,1025,594)
  l(980,615,988,614,1008,627,1020,614,1034,614,1049,596,1042,580,1051,568,1065,568)
  l(1049,596,1082,598,1143,598,1176,555,1194,555,1194,592,1236,592,1268,570)
  l(1065,590,1093,590,1146,590)
  l(1123,633,1151,625,1174,578,1174,667,1085,657)
  l(1194,555,1252,555,1252,565,1233,565)
  l(1246,612,1264,598,1269,599)
  l(1174,608,1192,616,1202,620,1235,620)
  l(1269,599,1255,652,1238,666,1238,683)
  l(1244,647,1244,631,1223,631,1192,631,1192,655)
  l(1195,655,1200,663,1220,663,1220,680)
  l(1276,656,1254,674,1254,708)
  l(1300,649,1287,655)
  l(1300,699,1300,707,1254,708)
  l(1195,655,1195,708,1229,708,1244,679)
  l(1023,656,1039,635,1082,635,1098,649,1123,633)
  l(1065,658,1084,652)
  l(954,683,965,683,965,637,976,626,1013,647,1020,683)
  l(980,683,973,682,991,668,1004,658)
  l(902,645,940,660)
  l(894,668,899,641,917,641)

  // Lower fan and clearances for the vacant lands on the second connector.
  h(77,630,82,667)
  h(96,630,100,667)
  l(130,775,118,764,81,764,78,745)
  l(145,775,127,755,109,745)
  l(161,775,145,755,130,745)
  l(177,775,152,747,152,727,124,699)
  l(193,775,170,748,170,719,156,694)
  l(209,775,183,748,183,714,153,681,109,681,109,710,132,737,132,745)
  l(225,775,207,748,207,715,184,695,184,681,153,681)
  l(241,775,228,756,228,712,238,695,257,695)
  l(257,775,249,750,249,707,257,695)
  l(273,775,263,752,263,705,273,695)
  l(289,775,280,740,271,731,271,710,275,692)
  l(305,775,297,752,297,739,311,739)
  l(321,775,311,760,311,705,386,705,405,684,532,688)
  l(337,775,337,713,388,713,409,693,568,693,568,674)
  l(354,775,365,757,365,721,390,721,413,701,578,701,589,671)
  l(370,775,373,757,373,728,390,728,417,709,610,709,631,689,618,670)
  l(385,775,397,756,397,734,419,718,614,718,642,691,642,672,653,672)
  l(401,775,432,747,432,726,617,726,645,698,660,690,660,669,678,669)
  l(417,775,457,747,457,735,622,735,649,707,672,699,672,678,686,678)
  l(433,775,466,749,632,749,632,738,654,716,677,707,677,690,696,690)
  l(449,775,467,757,687,757,687,713,728,698,728,674,735,669)
  l(465,775,477,765,695,765,720,747,803,747,803,730)
  l(720,730,720,712,737,712)
  l(737,687,737,722,782,722,782,687)
  l(761,711,772,711,772,679,801,679,794,669)
  l(839,769,832,741,832,695,841,685)
  l(855,769,841,743,841,680,823,668)
  l(887,748,855,748,855,683,843,661,823,668)
  l(887,768,887,735,895,709,895,680,938,680,938,715)
  l(918,768,900,750,986,750)
  l(897,749,896,722,908,709,908,684)
  l(998,768,987,749,897,749)
  l(1013,768,1001,746,1001,729)
  h(1029,768,1021,729)
  h(1106,727,1099,749,1045,749,1045,767)
  l(1107,768,1126,727)
  h(1154,768,1144,727)
}
