// Prueba muchos diseños: node pruebas/generador.js [cantidad] [familia]
const V = require('../geometria.js');
const N = +process.argv[2] || 100;
const dentro=(b,x,y)=>{let r=false;for(let i=0,j=b.length-1;i<b.length;j=i++){if((b[i][1]>y)!==(b[j][1]>y)&&x<(b[j][0]-b[i][0])*(y-b[i][1])/(b[j][1]-b[i][1])+b[i][0])r=!r}return r};
// Los arcos se comparan como tramos rectos: a menos de 0,05 mm de una línea no se opina.
const cerca=(bs,x,y)=>bs.some(b=>b.some((p,i)=>{const q=b[(i+1)%b.length],dx=q[0]-p[0],dy=q[1]-p[1];const t=Math.max(0,Math.min(1,((x-p[0])*dx+(y-p[1])*dy)/(dx*dx+dy*dy)));return Math.hypot(p[0]+dx*t-x,p[1]+dy*t-y)<.05}));
let malos=0;
for (const [f,{simetrias}] of Object.entries(V.FAMILIAS).filter(x=>!process.argv[3]||x[0]===process.argv[3])) for (const simetria of simetrias) {
  let sin=0,corte=0,hueco=0,encima=0,agr=0,maxAgr=1,ms=0,maxms=0,cant=0,rep=0,ang=999,anc=999,are=999,hun=0;
  for (let k=1;k<=N;k++) {
    const r=V.azar(k+7777);
    const o={familia:f,simetria,semilla:k,ancho:Math.round(15+45*r()),alto:Math.round(15+45*r()),pieza:Math.round((2.5+4*r())*10)/10,centrado:r()<.5,punta:Math.round(46+16*r())};
    const t=performance.now(); const d=V.generar(o); const dt=performance.now()-t; ms+=dt; maxms=Math.max(maxms,dt);
    if(!d){sin++;if(sin<3)console.log('sin',JSON.stringify(o));continue}
    if(JSON.stringify(d)!==JSON.stringify(V.generar(o)))rep++;
    cant+=d.piezas.length; const g=d.pieza/o.pieza; if(g>1.001)agr++; maxAgr=Math.max(maxAgr,g);
    const bs=d.piezas.map(q=>V.contorno(q,60));
    for(const b of bs){const xs=b.map(q=>q[0]),ys=b.map(q=>q[1]);b.caja=[Math.min(...xs),Math.max(...xs),Math.min(...ys),Math.max(...ys)]}
    for(const q of d.piezas){const m=V.medir(q);ang=Math.min(ang,m.angulo);anc=Math.min(anc,m.ancho);are=Math.min(are,m.area);hun=Math.max(hun,m.hundido);if(V.falta(m,d.limites)>0)corte++}
    const total=d.redondo?Math.PI*d.W*d.W/4:d.W*d.H;
    const suma=bs.reduce((s,b)=>s+V.areaPoligono(b),0);
    let h=Math.abs(suma/total-1)>1e-3,e=false;
    for(let i=0;i<600;i++){const x=r()*d.W,y=r()*d.H; if(d.redondo&&Math.hypot(x-d.W/2,y-d.W/2)>d.W/2-.1)continue;
      let c=0;bs.forEach((b,z)=>{const j=b.caja;if(x>=j[0]&&x<=j[1]&&y>=j[2]&&y<=j[3]&&dentro(b,x,y)){c++}});
      if(c!==1&&!cerca(bs,x,y)){if(c)e=true;else h=true}}
    if(h){hueco++;if(hueco<3)console.log('hueco',suma/total,JSON.stringify(o))} if(e)encima++;
  }
  malos+=sin+corte+hueco+encima+rep;
  console.log(f,simetria,`sin=${sin} incortables=${corte} huecos=${hueco} encimadas=${encima} noRepite=${rep} | agrandados=${agr} max x${maxAgr.toFixed(2)} | piezas~${Math.round(cant/N)} ${Math.round(ms/N)}ms max ${Math.round(maxms)}ms | min ${ang.toFixed(1)}° ${anc.toFixed(1)}mm ${are.toFixed(2)}cm2 hundido ${hun.toFixed(1)}%`);
}
console.log(malos?'FALLÓ '+malos:'TODO BIEN'); process.exit(malos?1:0);
