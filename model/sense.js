// B13/B14. PA4TIM's 9100romboard.jpg sets the component-side coordinates.
// The driver strip is at the bottom in 9100pcbonder2.jpg, so the solder
// side's vertical positions are reversed relative to the source photograph.
export function senseFoil(b,x) {
  const run=(side,points,w=2)=>b.route(points.map(([u,v])=>[x(u),v]),w,side)
  const plate=(...points)=>b.planes.push(points.map(([u,v])=>[x(u),v]))
  plate([18,2],[193,2],[193,27],[151,27],[142,19],[67,19],[50,27],[18,27])
  plate([18,441],[81,441],[89,446],[124,446],[143,439],[194,439],[194,468],
    [66,468],[62,457],[18,457])
  plate([18,229],[172,229],[169,239],[130,239],[126,234],[75,234],[71,239],[18,239])

  for(const bank of [0,1]) {
    const first=33+bank*212.2
    const last=first+15*12.7
    const start=bank?205:14
    for(let i=0;i<20;i++) {
      const y=start+i*8.12
      b.contact.push([x(1),y,x(21)-x(1),5.8])
    }
    for(let i=0;i<16;i++) {
      const y=first+i*12.7, a=i%2 ? 55 : 46, d=a+51
      // Breaks in the vertical supply foils coincide with the brace.
      run(0,[[20.5,y],[25,y],[29,y+3],[34,y+3],[37.5,y],[a-3,y]],1.8)
      run(0,[[a+5,y],[a+7.5,y+4],[63.5,y+4]],2.1)
      run(0,[[63.5,y],[68,y],[72,y-3],[78,y-3],[81,y],[88.5,y],[d-4,y-2]],1.8)
      run(0,[[d+4,y],[111,y],[115,y+3],[120,y+3],[123,y]],2.35)
      run(0,[[131,y],[134,y-3],[137,y-3]],1.7)
      run(0,[[157,y],[160,y-2],[162,y]],2.45)
      // Along the ROM edge the upper and lower leads swing towards
      // the centre. The short straight section meets the header.
      const dy=bank ? (3-i)*2.75 : (12-i)*2.75
      const u=182+Math.min(7,Math.abs(dy)*.24)
      run(0,[[178,y],[182,y],[u,y+dy*.56],[192,y+dy],[194,y+dy]],2.38)

      // Two nested scalloped strips per row on the solder face, offset
      // around the alternating TO-18 lead patterns.
      run(1,[[37.5,y],[a-3,y-4.6],[56,y-4.6],[60,y-1.1],[71,y-1.1],
        [76,y-4.8],[88.5,y-4.8],[d-4,y-.9],[109,y-.9],[114,y-4.8],[124,y-4.8],
        [130,y-1.4],[138,y-1.4],[143,y-4.8],[154,y-4.8],[157,y],[162,y]],1.7)
      run(1,[[63.5,y],[68,y+4],[86,y+4],[90,y+1.7],[96,y+1.7],[100,y+5],[116,y+5],
        [120,y+1.9],[128,y+1.9],[133,y+5],[147,y+5],[151,y+3],[157,y+3]],1.5)
      run(1,[[38,y+2],[41,y+5],[a-2,y+5],[a+2,y+1],[60,y+1]],1.72)
    }
    for(const u of [20.5,63.5,137,157]) run(0,[[u,first],[u,last]],1.75)

    // Connector side. Each of the long elbows follows a separate lane
    // between the thin contact neck and the outer end of a resistor.
    const pin=(j)=>start+2.9+j*8.12
    const link=(j,row,lane)=>{
      const y=pin(j),end=first+row*12.7
      const rise=Math.min(4,Math.abs(end-y)/2)
      const sign=Math.sign(end-y)
      run(1,[[16,y],[lane-rise,y],[lane,y+sign*rise],[lane,end-sign*rise],[lane+rise,end],[37.5,end]],1.8)
    }
    if(!bank) {
      link(2,0,29)
      link(3,1,30)
      link(4,2,30)
      link(6,3,30)
      link(7,4,30)
      link(9,5,30)
      link(10,6,30)
      link(12,7,30)
      link(13,8,30)
      link(15,9,30)
      link(16,10,30)
      link(17,11,30)
      link(18,12,26)
      link(19,14,22)
    } else {
      link(3,0,32)
      link(5,1,32)
      link(7,2,32)
      link(9,3,32)
      link(10,4,32)
      link(12,5,32)
      link(13,6,32)
      link(15,7,32)
      link(16,8,32)
      link(17,10,31)
      link(18,12,26)
      link(19,14,22)
    }
  }
  // At the inside of the first bank a sequence of short jaws swings
  // upwards. The second bank has a tight, parallel bundle dropping down
  // the shoulder to meet the central set of pads.
  for(let i=0;i<16;i++) {
    const y=33+12.7*i
    const t=91.5+i*7.45
    const elbow=180-Math.min(12,i)*.85
    run(1,[[162,y],[166,y],[elbow,y+(t-y)*.31],[185,t],[192,t]],1.73)
  }
  for(let i=0;i<7;i++) {
    const y=245.2+12.7*i
    const t=219+i*14
    run(1,[[162,y],[166,y],[184,t],[192,t]],1.7)
  }
  for(let i=0;i<9;i++) {
    const y=245.2+12.7*(7+i)
    const u=167+i*2.74
    const t=324+i*6.8
    run(1,[[162,y],[u-4,y],[u,y-4],[u,t+3],[u+3,t],[192,t]],1.64)
  }
  // Thin perimeter tracks outside the two rows of active circuits.
  run(1,[[16,16.9],[37,16.9],[44,9],[62,9],[71,20],[102,20],[111,14],[122,14]],1.92)
  run(1,[[16,25],[34,25],[41,20],[45,20],[54,25],[67,25]],1.82)
  run(1,[[19,376],[19,423],[28,437],[28,447],[52,447],[60,451],[125,451]],1.92)
  run(1,[[31,432],[31,443],[57,443],[63,446],[136,446]],1.82)
  run(1,[[86,452],[96,462],[116,462],[124,452]],1.82)
}
