// The odd and even ROM amplifiers use the same 16-pair cell layout. The
// photographed boards differ at the breakouts, mounting lugs and buses.
// Coordinates increase from the side connector towards the ROM. x() only
// changes which edge is innermost when the two cards are assembled.
export function senseFoil(b,x,odd) {
  const route=(face,weight,points)=>b.route(points.map(([a,y])=>[x(a),y]),weight,face)
  const front=(...p)=>route(0,1.95,p)
  const back=(...p)=>route(1,1.53,p)
  const plane=(...p)=>b.planes.push(p.map(([a,y])=>[x(a),y]))
  // Eighteen fingers on each tongue, including the two wider end gaps.
  const fingers=[]
  for(const start of odd?[14.6,200.4]:[17.4,202.6]) {
    for(let i=0;i<18;i++) {
      const y=start+i*8.76
      fingers.push(y)
      b.contact.push([x(1),y-2.94,x(21)-x(1),5.88])
    }
  }
  if(odd) {
    plane([19,3],[192,3],[192,24],[155,24],[144,18],[76,18],[64,23],[19,23])
    plane([20,435],[54,435],[71,444],[111,444],[128,438],[194,438],
      [194,468],[69,468],[69,458],[20,458])
    front([32,430.25],[32,434],[54,451],[93,451])
    front([87,458],[123,458],[145,444],[185,444])
    back([22,420],[22,438],[34,451],[64,451],[74,443],[105,443],[110,450])
    back([41,442],[65,442],[70,437],[115,437])
    back([86,447],[94,456],[114,456],[123,447])
    back([21,15],[44,15],[55,6],[127,6])
    back([25,23],[40,23],[48,19],[68,19])
  } else {
    plane([19,2],[195,2],[195,21],[174,21],[165,15],[118,15],[107,22],[19,22])
    plane([18,433],[76,433],[85,438],[130,438],[141,444],[176,444],
      [184,438],[195,438],[195,468],[18,468])
    front([79,432],[94,444],[123,444],[135,453],[165,453])
    front([32,431.25],[44,439],[67,439],[79,450])
    back([19,428],[19,454],[47,454],[63,438],[118,438])
    back([32,444],[56,444],[66,434],[101,434])
    back([96,445],[115,457],[147,457])
    back([19,14],[42,14],[49,21],[86,21],[96,11],[169,11])
    back([72,5],[142,5],[148,10])
  }

  const rows=[]
  for(const bank of [0,1]) {
    const y0=(bank?245:32)+(odd?0:1)
    const pitch=12.35
    const bottom=y0+pitch*15
    // Parallel foil strips visible between the resistor and transistor rows.
    for(const u of [32,65,114,134,151]) route(0,u===134?3.6:2.1,[[u,y0-5],[u,bottom+5]])
    for(let i=0;i<16;i++) {
      const y=y0+i*pitch
      const alt=i%2
      const first=alt?58:50, second=alt?99:107
      const a=[[first-4,y+2.6],[first,y-3],[first+4,y+2.6]]
      const c=[[second-4,y-2.6],[second+4,y-2.6],[second,y+3.4]]
      const d=[[120,y+3],[121,y-3],[128,y-2]]
      const row={y,first,second,a,c,d}
      rows.push(row)
      // Short, individually terminated runs around the three cases.
      front([32,y],[42,y],[first-6,y+2.6],a[0])
      front(a[2],[65,y+2.6],[65,y])
      front([87,y],[90,y],c[0])
      front(c[1],[114,y-2.6],[114,y])
      front(d[1],[117,y-3],[114,y])
      front([134,y],[137,y],[142,y-2],[147,y-2])
      front([151,y],[154,y],[157,y+2.8])
      // Measured rear foil. Each land at the end of a link is also the
      // footprint used by the corresponding lead in programMemory().
      back(d[2],[132,y],[147,y],[151,y+3],[157,y+2.8])
      back([147,y-6],[141,y-6],[137,y-8])
      back(c[0],c[1])
      if(alt) {
        back(a[0],[first-7,y+2.6],[first-10,y-1],[42,y-1])
        back(a[2],[67,y+2.6],[71,y-1],[84,y-1],[87,y-4])
        back(c[2],[108,y+3.4],[112,y],[114,y])
        back([88,y+1],[91,y-2.6],c[0])
      } else {
        back(a[1],[first+5,y-3],[first+9,y+1],[60,y+1])
        back(a[2],[59,y+7],[64,y+7],[65,y+5],[65,y])
        back([65,y],[70,y],[74,y+5],[85,y+5],[91,y],c[0])
        back(c[2],[114,y+3.4],d[0])
      }
    }
  }

  // The contact necks step around the two breaks in the card edge. Keep
  // the unused fingers clear rather than spanning them with a common path.
  const left=odd ? [
    [2,0,27],[4,1,28],[5,2,27],[7,3,28],[8,4,27],[10,5,28],
    [11,6,27],[13,7,29],[14,8,26],[16,9,28],[17,10,24],
    [18,13,26],[19,14,28],[20,15,30],[23,16,27],[24,17,28],[26,18,27],
    [27,19,28],[29,20,28],[30,21,28],[32,22,27],[33,23,27],[35,24,29]
  ]:[
    [1,0,28],[3,1,29],[4,2,26],[6,3,27],[7,4,26],[9,5,27],
    [10,6,28],[12,7,29],[13,8,28],[15,9,26],[16,10,24],[17,11,23],
    [18,14,30],[20,15,29],[22,16,28],[24,17,27],[25,18,27],[27,19,28],
    [28,20,27],[30,21,28],[31,22,27],[33,23,28],[34,24,27]
  ]
  for (const [i,n,u] of left) {
    const y=fingers[i], v=rows[n].y
    const dz=Math.sign(v-y)*Math.min(Math.abs(v-y)/2,3)
    back([19,y],[u-2,y],[u,y+dz],[u,v-dz],[u+2,v],[32,v])
  }
  if(odd) {
    back([19,fingers[35]],[22,355],[22,375],[29,382],[32,382])
    back([20,352],[20,403],[26,409],[32,409])
    back([25,380],[25,397],[31,403])
    front([20,fingers[17]],[25,fingers[17]],[25,209],[31,215])
    front([20,fingers[35]],[24,fingers[35]],[24,416],[32,424])
  } else {
    back([19,fingers[0]],[30,fingers[0]],[35,21],[35,26],[41,32])
    back([20,fingers[35]],[27,fingers[35]],[27,385],[32,390])
    back([21,365],[21,408],[31,418],[41,418])
    front([19,175],[26,182],[26,200],[32,206])
    front([20,fingers[33]],[23,fingers[33]],[23,411],[32,420])
  }

  // 9100pcbonder2, facing the solder side with the driver card below.
  // Alternating rows of the sense-line header connect on opposite faces.
  // The upper elbows open downwards. Below the brace, the nine long lanes
  // return towards the middle, leaving clearance around the mounting lug.
  const header=odd?[78,87,95,104,112,121,129,138,146,155,163,172,180,189,197,206,
    214,223,231,240,248,257,265,274,282,291,299,308,316,325,333,342]
    :[76,85,93,102,110,119,127,136,144,153,161,170,178,187,195,204,
      212,221,229,238,246,255,263,272,280,289,297,306,314,323,331,340]
  for(const [i,{y}] of rows.entries()) {
    const t=header[i]
    const near=(i%2===0)===odd
    const u=near?185:191
    const dy=y+2.8
    const lane=i<12 ? 179.5-1.67*i : 160.9+(i-12)*1.15
    const bend=Math.min(4,Math.abs(t-dy)*.5)
    const turn=Math.sign(t-dy)*bend
    const points=[[157,dy],[lane-bend,dy],[lane,dy+turn],[lane,t-turn],[lane+bend,t],[u,t]]
    route(near?1:0,near?1.53:2.4,points)
    b.pin(x(u),t)
    if(near) front([u,t],[193,t])
    else back([u,t],[194,t])
  }
  return rows
}
