// Dibuja los vidrios con WebGL. Cada tipo se calcula por código, sin fotos, y en mm:
// las vetas y los martillados tienen siempre el mismo tamaño real.
(function (root) {
'use strict';

// `veta`: la dirección importa al cortar. `dos`: lleva un segundo color.
const TIPOS = {
  catedral:     { n: 0, nombre: 'Catedral', detalle: 'Transparente y liso' },
  martillado:   { n: 1, nombre: 'Martillado', detalle: 'Transparente, con hoyitos' },
  relieve:      { n: 8, nombre: 'Con relieve', detalle: 'Transparente, con lomos grandes de 1,5 a 3 cm' },
  agua:         { n: 2, nombre: 'Agua', detalle: 'Transparente, con ondas', veta: true },
  burbujas:     { n: 3, nombre: 'Con burbujas', detalle: 'Transparente, con aire adentro' },
  opalescente:  { n: 4, nombre: 'Opalescente', detalle: 'Lechoso, casi opaco' },
  veteado:      { n: 5, nombre: 'Veteado', detalle: 'Dos colores en vetas', veta: true, dos: true },
  nubes:        { n: 6, nombre: 'Con nubes', detalle: 'Transparente con velos blancos', veta: true },
  iridiscente:  { n: 7, nombre: 'Iridiscente', detalle: 'Con brillo de nácar por delante' },
};

const VERT = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
const FRAG = `
precision highp float;
uniform sampler2D uId, uBorde, uDatos;
uniform vec2 uTam, uOrigen, uCaja, uLuz;
uniform float uK, uLado, uN, uModo;

float azar(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 azar2(vec2 p){ return vec2(azar(p), azar(p+71.7)); }
float ruido(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(azar(i),azar(i+vec2(1,0)),f.x),mix(azar(i+vec2(0,1)),azar(i+vec2(1,1)),f.x),f.y); }
float nube(vec2 p){ float v=0., a=.5; for(int i=0;i<4;i++){ v+=a*ruido(p); p=p*2.03+17.3; a*=.5; } return v/.9375; }

// Lo que hay detrás de la ventana: cielo, follaje fuera de foco y el sol.
vec3 afuera(vec2 u){
  vec3 c=mix(vec3(1.02,.99,.93),vec3(.74,.79,.82),clamp(u.y,0.,1.));
  float m=smoothstep(.42,.66,nube(u*5.5+3.)+(u.y-.5)*.3);
  c=mix(c,vec3(.34,.38,.26),m*.75);
  float d=distance(u,uLuz);
  return c*.92+vec3(1.,.9,.7)*exp(-d*d*70.)*1.1+vec3(.5,.45,.34)*exp(-d*d*7.);
}
// La misma luz ya desparramada por un vidrio lechoso.
vec3 difusa(vec2 u){ float d=distance(u,uLuz); return vec3(.66,.65,.62)+vec3(.62,.56,.46)*exp(-d*d*4.); }

vec4 dato(float i,float col){ return texture2D(uDatos,vec2((col+.5)/3.,(i+.5)/uN)); }

void main(){
  vec2 px=vec2(gl_FragCoord.x,uTam.y-gl_FragCoord.y);
  vec4 t=texture2D(uId,px/uTam);
  float id=floor(t.r*255.+.5)+floor(t.g*255.+.5)*256.-1.;
  if(id<0.||id>=uN){ gl_FragColor=vec4(0.); return; }
  vec2 p=(px-uOrigen)/uK;                       // mm
  vec2 u=(p-uCaja)/uLado;
  vec4 a=dato(id,0.), b=dato(id,1.), g=dato(id,2.);
  vec3 c1=pow(a.rgb,vec3(2.2)), c2=pow(b.rgb,vec3(2.2));
  float tipo=floor(a.a*255.+.5), ang=g.r*3.14159265;
  vec2 s=p+g.gb*900.;                           // cada pieza sale de otro lugar de la plancha
  vec2 e=vec2(cos(ang),sin(ang)), v=vec2(-e.y,e.x);
  vec2 w=vec2(dot(s,e),dot(s,v));               // w.x va a lo largo de la veta
  float tono=.93+.14*b.a;

  vec2 n=vec2(nube(s*.045)-.5,nube(s*.045+40.)-.5)*.5;
  float refr=5., lente=0., opaco=0.;
  vec3 color=c1;

  if(tipo<.5){ }
  else if(tipo<1.5){
    vec2 q=s/5.2, i=floor(q); float d1=9., d2=9.; vec2 r1=vec2(0.);
    for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 o=i+vec2(x,y); vec2 r=q-o-.15-.7*azar2(o); float d=dot(r,r); if(d<d1){d2=d1;d1=d;r1=r;}else if(d<d2)d2=d; }
    n=r1*1.5*smoothstep(0.,.25,sqrt(d2)-sqrt(d1)+.05); refr=26.; lente=(.42-sqrt(d1))*.9;
  } else if(tipo<2.5){
    vec2 q=vec2(w.x*.035,w.y*.12); q+=.9*vec2(nube(q*.7),nube(q*.7+9.));
    float h=nube(q), hx=nube(q+vec2(.12,0.)), hy=nube(q+vec2(0.,.12));
    vec2 k=vec2(hx-h,hy-h)*6.; n=e*k.x*.5+v*k.y; refr=24.; lente=(h-.5)*1.5+k.y*.35;
  } else if(tipo<3.5){
    vec2 q=vec2(w.x*.8,w.y)/6.5, i=floor(q);
    for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 o=i+vec2(x,y), z=azar2(o); if(azar(o+5.)<.35) continue;
      vec2 r=(q-o-z)*6.5; r.x*=.75; float R=.35+1.15*z.x*z.x, d=length(r)/R;
      lente+=.75*smoothstep(.62,.9,d)*smoothstep(1.12,.98,d)*(r.y<0.?1.:-.55)+.35*smoothstep(.45,.1,length(r/R+vec2(.3,.35)));
      if(d<1.) n+=r/R*.5; }
    refr=8.;
  } else if(tipo<4.5){
    opaco=1.; color=mix(c1,vec3(dot(c1,vec3(.3,.5,.2))+.12),.1)*(.84+.32*nube(s*.028))+.012;
  } else if(tipo<5.5){
    vec2 q=vec2(w.x*.011,w.y*.075); q.y+=1.6*nube(vec2(w.x*.014,w.y*.03));
    float f=nube(q)+.28*(nube(vec2(w.x*.02,w.y*.42))-.5);
    color=mix(c1,c2,smoothstep(.36,.62,f)); opaco=.72;
  } else if(tipo<6.5){
    vec2 q=vec2(w.x*.016,w.y*.06); q+=1.3*vec2(nube(q*1.3+4.),nube(q*1.3+30.));
    float f=pow(1.-abs(2.*nube(q)-1.),5.)*.75+smoothstep(.52,.8,nube(q*1.4+60.))*.6;
    f=clamp(f,0.,1.); color=mix(c1,vec3(.92,.93,.9),f*.82); opaco=f*.9;
  } else if(tipo<7.5){ opaco=.35; }
  else {
    // Lomos redondos encimados: en cada punto manda el más alto.
    vec2 q=s/14., i=floor(q); float alto=-9.; vec2 r1=vec2(0.); float d1=0.;
    for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){ vec2 o=i+vec2(x,y); float R=.62+.5*azar(o+31.); vec2 r=q-o-azar2(o); float dd=dot(r,r)/(R*R), h=R*(1.-dd)+.25*azar(o+77.); if(h>alto){alto=h;r1=r/R;d1=dd;} }
    vec2 grano=vec2(ruido(s*2.6)-.5,ruido(s*2.6+50.)-.5);
    n=r1*.85+grano*.5; refr=34.; lente=.24-.62*min(d1,1.)-r1.y*.3+grano.x*.16;
  }

  vec3 res;
  float luzBorde=texture2D(uBorde,px/uTam).r;
  if(uModo<.5){
    // Con luz atrás: el vidrio filtra lo que pasa.
    vec3 pasa=afuera(u+n*refr/uLado);
    vec3 clara=pow(color,vec3(.82))*pasa*(1.+lente);
    float sol=exp(-pow(distance(u,uLuz),2.)*90.);
    clara+=vec3(1.,.95,.85)*sol*.28*(1.-opaco);
    vec3 lechosa=pow(color,vec3(.9))*difusa(u)*1.08;
    res=mix(clara,lechosa,opaco)*tono*luzBorde;
    if(tipo>6.5&&tipo<7.5) res*=.92;
  } else {
    // Sin luz atrás: se ve lo que refleja. Lo transparente queda oscuro.
    vec3 L=normalize(vec3(uLuz-u,.55)), N=normalize(vec3(-n*(tipo<.5?.35:tipo>2.5&&tipo<3.5&&lente==0.?.35:1.),1.)), H=normalize(L+vec3(0,0,1));
    float cae=.5+.6*exp(-pow(distance(u,uLuz),2.)*2.2);
    float brillo=pow(max(dot(N,H),0.),tipo<.5||opaco>.5?28.:80.);
    vec3 honda=color*.2+.006;
    honda*=1.+lente*.8;
    vec3 cuerpo=color*(.78+.2*dot(N,L));
    res=mix(honda,cuerpo,opaco)*cae*luzBorde;
    res+=vec3(1.,.97,.92)*brillo*(tipo<2.5&&tipo>.5?.34:.07);
    if(tipo>7.5) res+=mix(vec3(.72,.77,.92),color,.5)*pow(max(dot(N,H),0.),9.)*.46*cae;
    if(tipo>6.5&&tipo<7.5){
      float f=nube(s*.011)*1.5+dot(u-uLuz,vec2(.8,1.3));
      vec3 nacar=.5+.5*cos(6.28318*(f+vec3(0.,.33,.67)));
      res=mix(res,mix(nacar*nacar,vec3(.45),.35)*.6*cae+color*.2,.55);
    }
  }
  gl_FragColor=vec4(pow(clamp(res,0.,1.),vec3(1./2.2)),1.);
}`;

const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));

function crear() {
  const lienzo = document.createElement('canvas');
  let gl = null, prog = null, u = {}, tex = [], firma = null, perdido = false;

  function preparar() {
    gl = lienzo.getContext('webgl', { alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true, antialias: false });
    if (!gl) return false;
    const sombra = (tipo, texto) => { const s = gl.createShader(tipo); gl.shaderSource(s, texto); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    try {
      prog = gl.createProgram();
      gl.attachShader(prog, sombra(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, sombra(gl.FRAGMENT_SHADER, FRAG));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error('no enlazó');
    } catch (e) { console.warn('Trasluz: sin WebGL,', e.message); gl = null; return false; }
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.bindAttribLocation(prog, 0, 'a'); gl.vertexAttribPointer(gl.getAttribLocation(prog, 'a'), 2, gl.FLOAT, false, 0, 0);
    for (const n of ['uId', 'uBorde', 'uDatos', 'uTam', 'uOrigen', 'uCaja', 'uLuz', 'uK', 'uLado', 'uN', 'uModo']) u[n] = gl.getUniformLocation(prog, n);
    tex = [gl.NEAREST, gl.LINEAR, gl.NEAREST].map((f, i) => {
      const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    });
    ['uId', 'uBorde', 'uDatos'].forEach((n, i) => gl.uniform1i(u[n], i));
    firma = null;
    return true;
  }
  lienzo.addEventListener('webglcontextlost', e => { e.preventDefault(); perdido = true; });
  lienzo.addEventListener('webglcontextrestored', () => { perdido = false; preparar(); });
  const anda = preparar();

  // v: {w, h, k, x, y, caja, piezas: [{ruta, vidrio, giro, numero}], luz: [0..1, 0..1], modo: 0 atrás | 1 delante, forma}
  // `forma` cambia solo cuando cambian el dibujo, el tamaño o la escala.
  function pintar(v) {
    if (lienzo.width !== v.w || lienzo.height !== v.h) { lienzo.width = v.w; lienzo.height = v.h; firma = null; }
    if (!anda || perdido) return simple(v);
    gl.viewport(0, 0, v.w, v.h);
    if (firma !== v.forma) { subirForma(v); firma = v.forma; }
    const n = v.piezas.length, datos = new Uint8Array(n * 12);
    v.piezas.forEach((p, i) => {
      const g = p.vidrio, m = p.numero, giro = ((p.giro % 180) + 180) % 180;
      datos.set([...rgb(g.color), TIPOS[g.tipo].n, ...rgb(g.color2 || '#ffffff'), m * 97 % 256, Math.round(giro / 180 * 255), m * 53 % 256, m * 151 % 256, 255], i * 12);
    });
    gl.activeTexture(gl.TEXTURE2); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 3, n, 0, gl.RGBA, gl.UNSIGNED_BYTE, datos);
    const lado = Math.max(v.caja.w, v.caja.h);
    gl.uniform2f(u.uTam, v.w, v.h); gl.uniform2f(u.uOrigen, v.x, v.y); gl.uniform2f(u.uCaja, v.caja.x, v.caja.y);
    gl.uniform2f(u.uLuz, v.luz[0] * v.caja.w / lado, v.luz[1] * v.caja.h / lado);
    gl.uniform1f(u.uK, v.k); gl.uniform1f(u.uLado, lado); gl.uniform1f(u.uN, n); gl.uniform1f(u.uModo, v.modo);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return lienzo;
  }

  // Qué pieza hay en cada punto, y cuánto oscurece el estaño cerca del borde.
  function subirForma(v) {
    const t = document.createElement('canvas'); t.width = v.w; t.height = v.h;
    let c = t.getContext('2d');
    c.setTransform(v.k, 0, 0, v.k, v.x, v.y); c.lineWidth = 1.2 / v.k;
    v.piezas.forEach((p, i) => { c.fillStyle = `rgb(${(i + 1) % 256},${Math.floor((i + 1) / 256)},0)`; c.fill(p.ruta, 'evenodd'); });
    gl.activeTexture(gl.TEXTURE0); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, t);
    const b = document.createElement('canvas'), q = 0.5; b.width = Math.ceil(v.w * q); b.height = Math.ceil(v.h * q);
    c = b.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, b.width, b.height);
    c.setTransform(v.k * q, 0, 0, v.k * q, v.x * q, v.y * q); c.lineJoin = 'round'; c.strokeStyle = 'rgba(0,0,0,.05)';
    const todo = new Path2D(); v.piezas.forEach(p => todo.addPath(p.ruta));
    const g = v.grosor || 3;
    for (let i = 1; i <= 8; i++) { c.lineWidth = g * (1 + i * 0.36); c.stroke(todo); }
    gl.activeTexture(gl.TEXTURE1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, b);
  }

  // Sin WebGL: colores planos, para que la página igual sirva.
  let plano = null;
  function simple(v) {
    plano = plano || document.createElement('canvas'); plano.width = v.w; plano.height = v.h;
    const c = plano.getContext('2d'); c.setTransform(v.k, 0, 0, v.k, v.x, v.y);
    for (const p of v.piezas) {
      c.fillStyle = p.vidrio.color; c.fill(p.ruta, 'evenodd');
      const turbio = /opal|vete|nubes/.test(p.vidrio.tipo);
      if (v.modo === 1) { c.fillStyle = `rgba(0,0,0,${turbio ? 0.15 : 0.7})`; c.fill(p.ruta, 'evenodd'); }
    }
    return plano;
  }
  return { pintar, conGL: anda };
}

root.Vidrio = { TIPOS, crear };
})(typeof self !== 'undefined' ? self : this);
