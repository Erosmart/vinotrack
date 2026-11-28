'use strict';

/* ============================================================
   VinoTrack · Mesa de diseño
   Galería offline de conceptos. Sin módulos, sin fetch, sin red.
   Funciona abriendo index.html directamente (file://).
   ============================================================ */

/* ---------- Datos de la mesa (forma exigida) ---------- */
const concepts = [
 {id:'surco',name:'Atlas de surcos',note:'El origen se lee como un mapa de parcela.'},
 {id:'acta',name:'Acta de bodega',note:'La evidencia se lee como un documento foliado.'},
 {id:'turno',name:'Turno de embotellado',note:'Las acciones se leen como una orden de trabajo.'},
 {id:'herbario',name:'Herbario de cepas',note:'La cepa y su procedencia se leen como una lámina botánica.'},
 {id:'espectro',name:'Espectro de lote',note:'La verificación se lee como un informe instrumental.'}
];

/* ---------- Fixture del lote (alineado con docs/vector-lote-v1.json; todo simulado) ---------- */
const LOTE = {
  producto:'Malbec 2026',
  cepa:'Malbec',
  vendimia:'2026',
  bodega:'Finca del Viento',
  region:'Valle de Uco',
  pais:'Argentina',
  lote:'L-2026-0412',
  formato:'750 ml',
  unidades:'600 botellas',
  botellas:600,
  alcohol:'13,5 % vol.',
  embotellado:'15 nov 2026',
  estado:'Anclado · simulado',
  hashDatos:'bcba3e6b…3e737',
  idLoteCadena:'064a9d53…069eaa',
  parcela:'Parcela N°4 · 4,2 ha'
};

const ETAPAS = [
 {n:'01',nombre:'Borrador',   detalle:'Lote abierto desde la parcela N°4',          fecha:'02 oct 2026', quien:'Sistema',               estado:'registrado'},
 {n:'02',nombre:'Embotellado',detalle:'600 botellas de 750 ml · línea 2',           fecha:'15 nov 2026',quien:'Maestro de bodega',     estado:'registrado'},
 {n:'03',nombre:'Cerrado',    detalle:'Acta generada · huella de datos calculada',  fecha:'18 nov 2026',quien:'Dirección técnica',     estado:'firmado'},
 {n:'04',nombre:'Anclado',    detalle:'Anclaje simulado · sin red real',            fecha:'18 nov 2026',quien:'Sistema (simulado)',    estado:'anclado · simulado'},
 {n:'05',nombre:'Exportado',  detalle:'Dossier UE y destino final',                 fecha:'pendiente',  quien:'Dirección técnica',     estado:'en espera'}
];
const ETAPA_ACTUAL = 3; /* índice de «Anclado» */

const SIGUIENTE = [
 {que:'Firma del enólogo en el acta de cierre', quien:'Enólogo jefe',       cuando:'pendiente'},
 {que:'Dossier de exportación UE',              quien:'Dirección técnica',  cuando:'tras la firma del enólogo'},
 {que:'Certificado de laboratorio (nivel 4)',   quien:'Laboratorio externo',cuando:'solicitado el 18 nov 2026'}
];

const HISTORIAL = [
 {f:'02 oct 2026',  a:'Borrador creado',      d:'Lote abierto desde la parcela N°4 · responsable: sistema'},
 {f:'15 nov 2026',  a:'Embotellado',          d:'600 botellas de 750 ml en línea 2 · responsable: maestro de bodega'},
 {f:'18 nov 2026',  a:'Cierre de lote',       d:'Acta generada · huella de datos bcba3e6b…3e737 · dirección técnica'},
 {f:'18 nov 2026',  a:'Anclaje simulado',     d:'Demostración local del anclaje · sin red real'}
];

const COMPARATIVA = {
 surco:'Comparar: aquí el origen manda y el resto de datos se ordena como índice catastral del plano.',
 acta:'Comparar: aquí la evidencia manda y cada dato parece un asiento foliado a la espera de firma.',
 turno:'Comparar: aquí la operación manda y el lote se lee como una orden de trabajo con cola priorizada.',
 herbario:'Comparar: aquí la colección manda y la cepa se cataloga como espécimen de lámina.',
 espectro:'Comparar: aquí la medición manda y la evidencia se ordena como secuencia calibrada de controles.'
};

/* ---------- Utilidades ---------- */
function rng(seed){
  let a=seed>>>0;
  return function(){
    a|=0; a=a+0x6D2B79F5|0;
    let t=Math.imul(a^a>>>15,1|a);
    t=t+Math.imul(t^t>>>7,61|t)^t;
    return ((t^t>>>14)>>>0)/4294967296;
  };
}
function hashSeed(s){
  let h=2166136261;
  for(let i=0;i<s.length;i++){ h^=s.charCodeAt(i); h=Math.imul(h,16777619); }
  return h>>>0;
}
function smooth(pts,closed){
  const n=pts.length;
  if(n<3) return '';
  const ult=closed?n:n-1;
  let d=`M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for(let i=0;i<ult;i++){
    const p0=pts[(i-1+n)%n], p1=pts[i], p2=pts[(i+1)%n], p3=pts[(i+2)%n];
    const c1x=p1[0]+(p2[0]-p0[0])/6, c1y=p1[1]+(p2[1]-p0[1])/6;
    const c2x=p2[0]-(p3[0]-p1[0])/6, c2y=p2[1]-(p3[1]-p1[1])/6;
    d+=`C${c1x.toFixed(1)} ${c1y.toFixed(1)} ${c2x.toFixed(1)} ${c2y.toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return closed?d+'Z':d;
}
function contorno(cx,cy,brx,bry,seed){
  const r=rng(seed);
  const p1=r()*6.2832,p2=r()*6.2832,p3=r()*6.2832,p4=r()*6.2832;
  const pts=[];const N=80;
  for(let i=0;i<N;i++){
    const t=i/N*Math.PI*2;
    const m=1+0.09*Math.sin(3*t+p1)+0.06*Math.sin(5*t+p2)+0.04*Math.sin(9*t+p3)+0.03*Math.sin(2*t+p4);
    pts.push([cx+Math.cos(t)*brx*m, cy+Math.sin(t)*bry*m]);
  }
  return smooth(pts,true);
}

/* ============================================================
   SVGs originales (trazados a mano / generados de forma determinista)
   ============================================================ */

/* 1 · Plano de parcelas con curvas de nivel (Atlas de surcos) */
function mapaSurco(conMarcadores){
  const W=520,H=430,cx=275,cy=212;
  let s=`<svg class="mk-svg mk-surco__svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Plano esquemático de la parcela N°4: curvas de nivel, el lote L-2026-0412 sombreado y marcas de estación" xmlns="http://www.w3.org/2000/svg">`;
  for(let x=44;x<W-8;x+=46) s+=`<line class="mk-surco__rejilla" x1="${x}" y1="18" x2="${x}" y2="${H-16}"/>`;
  for(let y=44;y<H-8;y+=46) s+=`<line class="mk-surco__rejilla" x1="18" y1="${y}" x2="${W-8}" y2="${y}"/>`;

  /* estaciones de nivel (signos de ascenso) en el margen izquierdo */
  s+=`<g class="mk-surco__estaciones">`;
  for(let i=0;i<9;i++){
    const y=52+i*40, alto=(i%3===0)?16:(i%3===1?11:8);
    s+=`<line x1="20" y1="${y}" x2="${20+alto}" y2="${y}"/>`;
    if(i%2===0) s+=`<text x="44" y="${y+3}">N-${i+1}</text>`;
  }
  s+=`</g>`;

  /* curvas de nivel concéntricas */
  const anillos=[[1.00,1.00,11],[0.87,0.89,23],[0.74,0.77,34],[0.60,0.64,45],[0.46,0.51,56]];
  anillos.forEach(([fx,fy,sd],i)=>{
    s+=`<path class="mk-surco__curva mk-surco__curva--${i}" d="${contorno(cx,cy,215*fx,168*fy,sd)}"/>`;
  });

  /* parcela / lote */
  const parcela=contorno(318,238,92,70,77);
  s+=`<defs><clipPath id="mk-surco-clip"><path d="${parcela}"/></clipPath></defs>`;
  s+=`<path class="mk-surco__parcela" d="${parcela}"/>`;

  /* hilera de vides dentro de la parcela */
  const rfilas=rng(913);
  s+=`<g clip-path="url(#mk-surco-clip)" class="mk-surco__filas">`;
  for(let j=0;j<7;j++){
    const y=196+j*14+rfilas()*5;
    const x0=238+rfilas()*30, x1=398-rfilas()*24;
    const ym=y+(rfilas()*16-8);
    s+=`<path d="M${x0.toFixed(0)} ${y.toFixed(0)} Q ${((x0+x1)/2).toFixed(0)} ${ym.toFixed(0)} ${x1.toFixed(0)} ${(y+(rfilas()*10-5)).toFixed(0)}"/>`;
  }
  s+=`</g>`;

  /* rótulos del plano */
  s+=`<g class="mk-surco__rótulos">`;
  s+=`<g class="mk-surco__norte"><line x1="452" y1="60" x2="452" y2="24"/><path d="M452 18 L447 30 L457 30 Z"/><text x="466" y="34">N</text></g>`;
  s+=`<text class="mk-surco__area" x="392" y="150">${LOTE.parcela.split('·')[1].trim()}</text>`;
  s+=`<text class="mk-surco__lote-plano" x="318" y="128">${LOTE.lote}</text>`;
  s+=`<line class="mk-surco__líder" x1="330" y1="136" x2="318" y2="180"/>`;
  s+=`<g class="mk-surco__escala"><line x1="330" y1="404" x2="430" y2="404"/><line x1="330" y1="399" x2="330" y2="409"/><line x1="430" y1="399" x2="430" y2="409"/><text x="330" y="392">0</text><text x="404" y="392">100 m</text></g>`;
  s+=`</g>`;

  /* marcas de etapa (solo panel) */
  if(conMarcadores){
    const pts=[[238,318],[282,330],[332,322],[392,292],[412,238]];
    s+=`<g class="mk-surco__marcas">`;
    ETAPAS.forEach((e,i)=>{
      const [mx,my]=pts[i];
      const cls=i<ETAPA_ACTUAL?'hecho':(i===ETAPA_ACTUAL?'actual':'pendiente');
      s+=`<g class="mk-surco__marca mk-surco__marca--${cls}"><circle cx="${mx}" cy="${my}" r="11"/><text x="${mx}" y="${my+3.5}">${i+1}</text></g>`;
    });
    s+=`</g>`;
  }
  s+='</svg>';
  return s;
}

/* 2 · Roseta de guilloche (Acta de bodega) */
function guillocheRoseta(){
  const cx=200,cy=140;
  function hypo(R,r,d,rot){
    const pts=[];const N=520;const k=(R-r)/r;
    for(let i=0;i<=N;i++){
      const t=i/N*Math.PI*2;
      pts.push([cx+(R-r)*Math.cos(t)+d*Math.cos(k*t+rot),
                cy+(R-r)*Math.sin(t)-d*Math.sin(k*t+rot)]);
    }
    return smooth(pts);
  }
  let g='';
  [0,Math.PI/3,2*Math.PI/3].forEach(rot=>{ g+=`<path d="${hypo(118,47,42,rot)}"/>`; });
  g+=`<circle cx="${cx}" cy="${cy}" r="10"/>`;
  return `<svg class="mk-acta__guilloche" viewBox="0 0 400 280" aria-hidden="true" xmlns="http://www.w3.org/2000/svg"><g fill="none" stroke="currentColor" stroke-width="0.8">${g}</g></svg>`;
}

/* 3 · Sello redondo ciego (Acta de bodega) */
function selloRedondo(){
  return `<svg class="mk-acta__sello-svg" viewBox="0 0 140 140" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
  <defs><path id="mk-acta-arco" d="M70 70 m -46 0 a 46 46 0 1 1 92 0 a 46 46 0 1 1 -92 0"/></defs>
  <circle cx="70" cy="70" r="65" fill="none" stroke="currentColor" stroke-width="2.4"/>
  <circle cx="70" cy="70" r="56" fill="none" stroke="currentColor" stroke-width="1" stroke-dasharray="2 3"/>
  <text class="mk-acta__sello-txt"><textPath href="#mk-acta-arco" startOffset="0" textLength="284" lengthAdjust="spacingAndGlyphs">ACTA DE LOTE · FICHA PÚBLICA · VERIFICACIÓN SIMULADA · </textPath></text>
  <text x="70" y="64" text-anchor="middle" class="mk-acta__sello-centro">0412</text>
  <text x="70" y="82" text-anchor="middle" class="mk-acta__sello-sub">Finca del Viento</text>
</svg>`;
}

/* 4 · Firma manuscrita trazada (Acta de bodega) */
function firmaTrazo(){
  return `<svg class="mk-svg mk-acta__firma" viewBox="0 0 120 42" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
  <path d="M6 30 C 18 4, 34 36, 50 20 S 78 32, 90 12 S 110 30, 116 18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>
  <path d="M10 36 C 46 31, 84 38, 112 33" fill="none" stroke="currentColor" stroke-width="1" opacity="0.6"/>
</svg>`;
}

/* 5 · Cinta de embotellado, dibujo técnico (Turno de embotellado) */
function cintaBotellas(){
  const xs=[64,168,272,376,480];
  let s=`<svg class="mk-svg mk-turno__cinta" viewBox="0 0 560 140" role="img" aria-label="Dibujo técnico de la cinta de embotellado con botellas de 750 ml" xmlns="http://www.w3.org/2000/svg">`;
  s+=`<path class="mk-turno__flecha" d="M30 44 H530" marker-end="url(#mk-turno-flecha)"/>`;
  s+=`<defs><marker id="mk-turno-flecha" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto"><path d="M0 0 L8 4 L0 8 Z"/></marker></defs>`;
  for(let x=24;x<560;x+=56) s+=`<circle class="mk-turno__rodillo" cx="${x}" cy="106" r="8"/>`;
  s+=`<rect class="mk-turno__banda" x="8" y="92" width="544" height="14" rx="3"/>`;
  s+=`<line class="mk-turno__rail" x1="14" y1="26" x2="546" y2="26"/>`;
  s+=`<line class="mk-turno__rail" x1="14" y1="34" x2="546" y2="34"/>`;
  xs.forEach(x=>{
    s+=`<g class="mk-turno__botella" transform="translate(${x} 0)">
      <rect x="0" y="46" width="30" height="46" rx="6"/>
      <rect x="9" y="28" width="12" height="20"/>
      <rect x="8" y="18" width="14" height="11" rx="1.5"/>
      <line class="mk-turno__botella-linea" x1="5" y1="66" x2="25" y2="66"/>
      <line class="mk-turno__botella-linea" x1="5" y1="73" x2="25" y2="73"/>
    </g>`;
  });
  s+=`</svg>`;
  return s;
}

/* 5b · Perforación de ticket (dientes triangulares, determinista) */
function perfTicket(){
  const W=560,H=17,passo=20;
  let d=`M0 0 H${W} V4 `;
  for(let x=W-10;x>0;x-=passo){
    d+=`L${x} 13 L${x-10} 4 `;
  }
  d+=`L0 4 V0 Z`;
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true" xmlns="http://www.w3.org/2000/svg"><path d="${d}"/></svg>`;
}

/* 6 · Lámina de parra, tinta y tramas (Herbario de cepas) */
function laminaParra(){
  /* contorno dentado de la hoja (Vitis) */
  const N=120,cx=160,top=38,base=258,maxW=96;
  function ancho(t){
    const lóbulo=0.78+0.22*Math.sin(4*Math.PI*t+0.5);
    return Math.sin(Math.PI*t)*lóbulo;
  }
  function yEn(t){ return top+(base-top)*t; }
  function xEn(t){ return cx+16*Math.sin(Math.PI*t); }
  const der=[],izq=[];
  for(let i=0;i<=N;i++){
    const t=i/N;
    const diente=(i%2===0)?1.0:0.90;
    const w=ancho(t)*maxW*diente;
    der.push([xEn(t)+w,yEn(t)]);
    izq.push([xEn(t)-w,yEn(t)]);
  }
  const borde=der.concat(izq.reverse());
  const hoja=smooth(borde,true);

  let s=`<svg class="mk-svg mk-herbario__lamina-svg" viewBox="0 0 360 400" role="img" aria-label="Lámina botánica dibujada a pluma: hoja de vid con nervaduras, zarcillo y racimo" xmlns="http://www.w3.org/2000/svg">`;
  s+=`<defs><clipPath id="mk-hoja-clip"><path d="${hoja}"/></clipPath></defs>`;

  /* tramas de tramas: sombreado a pluma dentro de la hoja */
  s+=`<g clip-path="url(#mk-hoja-clip)" class="mk-herbario__trama">`;
  for(let x=-40;x<210;x+=15) s+=`<line x1="${x}" y1="-30" x2="${x+140}" y2="300"/>`;
  s+=`</g>`;
  s+=`<g clip-path="url(#mk-hoja-clip)" class="mk-herbario__trama mk-herbario__trama--cruz">`;
  for(let x=-40;x<210;x+=26) s+=`<line x1="${x+140}" y1="-30" x2="${x}" y2="300"/>`;
  s+=`</g>`;

  /* nervadura central y nervios laterales */
  let nervios='';
  for(let k=1;k<=8;k++){
    const t=k/9.5;
    const ym=yEn(t), xm=xEn(t);
    const w=ancho(t)*maxW*0.9;
    nervios+=`<path class="mk-herbario__nervio" d="M${xm.toFixed(0)} ${ym.toFixed(0)} C ${(xm+w*0.5).toFixed(0)} ${(ym+8).toFixed(0)} ${(xm+w*0.85).toFixed(0)} ${(ym+16).toFixed(0)} ${(xm+w).toFixed(0)} ${(ym+22).toFixed(0)}"/>`;
    nervios+=`<path class="mk-herbario__nervio" d="M${xm.toFixed(0)} ${ym.toFixed(0)} C ${(xm-w*0.5).toFixed(0)} ${(ym+8).toFixed(0)} ${(xm-w*0.85).toFixed(0)} ${(ym+16).toFixed(0)} ${(xm-w).toFixed(0)} ${(ym+22).toFixed(0)}"/>`;
  }
  s+=`<g class="mk-herbario__nervadura" clip-path="url(#mk-hoja-clip)">`;
  s+=`<path class="mk-herbario__nervio mk-herbario__nervio--grueso" d="M160 46 C 157 120 163 195 160 254"/>`;
  s+=nervios+`</g>`;

  /* contorno de la hoja encima de las tramas */
  s+=`<path class="mk-herbario__borde" d="${hoja}"/>`;

  /* pecíolo, zarcillo y racimo */
  s+=`<g class="mk-herbario__partes">`;
  s+=`<path class="mk-herbario__tallo" d="M160 254 C 156 296 148 326 134 356"/>`;
  s+=`<path class="mk-herbario__zarcillo" d="M196 330 C 214 322 226 330 224 344 C 222 358 208 362 202 352 C 197 344 204 334 212 336"/>`;
  s+=`<path class="mk-herbario__tallo" d="M146 322 C 172 314 196 320 210 334"/>`;
  const racimo=[[214,344,7],[228,352,6],[206,356,6],[220,364,5],[232,342,5],[212,370,4],[226,374,4]];
  racimo.forEach(([gx,gy,gr])=>{ s+=`<circle class="mk-herbario__uva" cx="${gx}" cy="${gy}" r="${gr}"/>`; });
  s+=`</g>`;

  /* rótulos con líneas de referencia */
  s+=`<g class="mk-herbario__rotulos">`;
  const rot=[
    ['limbo','292','146','250','156'],
    ['nervadura','298','206','232','200'],
    ['pecíolo','92','312','136','322'],
    ['zarcillo','300','318','222','342'],
    ['racimo','290','368','240','362']
  ];
  rot.forEach(([txt,tx,ty,lx,ly])=>{
    s+=`<line class="mk-herbario__líder" x1="${lx}" y1="${ly}" x2="${tx}" y2="${ty}"/>`;
    s+=`<text class="mk-herbario__lbl" x="${tx}" y="${ty}">${txt}</text>`;
  });
  s+=`<text class="mk-herbario__lám" x="24" y="34">LÁM. 0412</text>`;
  s+=`</g>`;
  s+=`</svg>`;
  return s;
}

/* 7 · Espectro de controles calibrado (Espectro de lote) */
function espectroControles(){
  const W=640,H=300,base=238,top=46;
  const xs=[92,206,320,434,548];
  const niveles=[2,1,2,2,null]; /* altura = nivel de verificación declarado */
  const nombres=['ORIGEN','ELABOR.','CIERRE','ANCLAJE','EXPOR.'];
  const yNivel=l=>base-(l*40+18); /* nivel 1..4 -> altura */
  let s=`<svg class="mk-svg mk-espectro__svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Esquema de la secuencia de controles del lote: líneas espectrales con marcadores de nivel de verificación" xmlns="http://www.w3.org/2000/svg">`;
  /* rejilla y eje de niveles */
  for(let l=1;l<=4;l++){
    const y=yNivel(l);
    s+=`<line class="mk-espectro__rejilla" x1="64" y1="${y}" x2="612" y2="${y}"/>`;
    s+=`<text class="mk-espectro__tick" x="56" y="${y+3}" text-anchor="end">${l}</text>`;
  }
  s+=`<text class="mk-espectro__eje-y" x="16" y="140" transform="rotate(-90 16 140)" text-anchor="middle">NIVEL DE VERIF.</text>`;
  /* líneas espectrales */
  xs.forEach((x,i)=>{
    const pend=niveles[i]===null;
    s+=`<line class="mk-espectro__linea ${pend?'mk-espectro__linea--pendiente':''}" x1="${x}" y1="${top}" x2="${x}" y2="${base}"/>`;
  });
  /* paso que une los controles registrados */
  const pts=niveles.map((l,i)=>l===null?null:[xs[i],yNivel(l)]).filter(Boolean);
  s+=`<polyline class="mk-espectro__paso" points="${pts.map(p=>p.join(',')).join(' ')}"/>`;
  /* marcadores */
  niveles.forEach((l,i)=>{
    const x=xs[i];
    if(l===null){
      s+=`<circle class="mk-espectro__marca mk-espectro__marca--pendiente" cx="${x}" cy="${yNivel(1)-14}" r="6"/>`;
    }else{
      s+=`<rect class="mk-espectro__marca" x="${x-5}" y="${yNivel(l)-5}" width="10" height="10"/>`;
    }
  });
  /* eje x */
  s+=`<line class="mk-espectro__eje" x1="64" y1="${base}" x2="612" y2="${base}"/>`;
  xs.forEach((x,i)=>{
    s+=`<line class="mk-espectro__tick-x" x1="${x}" y1="${base}" x2="${x}" y2="${base+6}"/>`;
    s+=`<text class="mk-espectro__nombre" x="${x}" y="${base+22}" text-anchor="middle">${nombres[i]}</text>`;
  });
  s+=`<text class="mk-espectro__eje-x" x="338" y="${H-8}" text-anchor="middle">ORDEN DE LOS CONTROLES DEL LOTE →</text>`;
  s+=`</svg>`;
  return s;
}

/* 8 · Código de acceso pseudo-QR (decorativo, determinista) */
function codigoLote(semilla){
  const n=21,r=rng(hashSeed(semilla+'|vt-qr-v1'));
  const finder=(fx,fy)=>{
    let c='';
    for(let j=0;j<7;j++)for(let i=0;i<7;i++){
      const borde=(i===0||i===6||j===0||j===6), nucleo=(i>=2&&i<=4&&j>=2&&j<=4);
      if(borde||nucleo) c+=`M${fx+i} ${fy+j}h1v1h-1z`;
    }
    return c;
  };
  let d='';
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const enFinder=(i<8&&j<8)||(i>=n-8&&j<8)||(i<8&&j>=n-8);
    const timing=(i===6||j===6)&&!enFinder;
    if(enFinder||timing) continue;
    if(r()<0.46) d+=`M${i} ${j}h1v1h-1z`;
  }
  d+=finder(0,0)+finder(n-7,0)+finder(0,n-7);
  for(let i=8;i<n-8;i++) if(i%2===0) d+=`M${i} 6h1v1h-1zM6 ${i}h1v1h-1z`;
  return `<svg class="mk-svg mk-codigo" viewBox="0 0 21 21" shape-rendering="crispEdges" aria-hidden="true" xmlns="http://www.w3.org/2000/svg"><path d="${d}"/></svg>`;
}

/* ============================================================
   Piezas compartidas del fixture
   ============================================================ */
function etiquetaCore(){
  const f=(dt,dd)=>`<div class="mk-etq__fila"><dt>${dt}</dt><dd>${dd}</dd></div>`;
  return `<dl class="mk-etq__lista">
   ${f('Producto','Malbec 2026')}
   ${f('Cepa y vendimia','Malbec · 2026')}
   ${f('Productor',LOTE.bodega)}
   ${f('Región',`${LOTE.region}, ${LOTE.pais}`)}
   ${f('Lote',LOTE.lote)}
   ${f('Formato','Botella de 750 ml')}
   ${f('Unidades',LOTE.unidades)}
   ${f('Alcohol',LOTE.alcohol)}
   ${f('Ingredientes','Uvas')}
   ${f('Conservante','dióxido de azufre')}
   ${f('Declaración','Contiene sulfitos')}
  </dl>`;
}
function nutricion(){
  const f=(dt,dd)=>`<div class="mk-etq__fila"><dt>${dt}</dt><dd>${dd}</dd></div>`;
  return `<details class="mk-det mk-etq__mas">
   <summary>Datos nutricionales y declaración completa <span class="mk-etq__sim">valores simulados</span></summary>
   <div class="mk-det__cuerpo">
    <p class="mk-etq__nota">Por cada 100 ml.</p>
    <dl class="mk-etq__lista">
     ${f('Energía','330 kJ / 79 kcal')}
     ${f('Grasas','0 g (saturadas 0 g)')}
     ${f('Hidratos de carbono','2,2 g (azúcares 0,5 g)')}
     ${f('Proteínas','0,1 g')}
     ${f('Sal','0,01 g')}
    </dl>
    <p class="mk-etq__nota">Conservar en lugar fresco y oscuro. Venta prohibida a menores de 18 años.</p>
   </div>
  </details>`;
}
function bloqueEvidencia(){
  return `<details class="mk-det mk-ev">
   <summary>Ver evidencia del anclaje</summary>
   <div class="mk-det__cuerpo mk-ev__cuerpo">
    <p class="mk-ev__aviso"><strong>Anclaje simulado.</strong> Demostración local del circuito: no hay transacción real en Stellar ni certificación de terceros.</p>
    <dl class="mk-ev__datos">
     <div><dt>Huella de datos</dt><dd><code>${LOTE.hashDatos}</code></dd></div>
     <div><dt>ID de lote</dt><dd><code>${LOTE.idLoteCadena}</code></dd></div>
     <div><dt>Fecha</dt><dd>18 nov 2026 · 18:42</dd></div>
     <div><dt>Red</dt><dd>Simulación local — sin testnet ni mainnet</dd></div>
    </dl>
    <h3 class="mk-ev__sub">Nivel de verificación por dato</h3>
    <ul class="mk-ev__niveles">
     <li><span>Origen y parcela</span><b>Nivel 2 · documentado</b></li>
     <li><span>Composición y e-label</span><b>Nivel 1 · autodeclarado</b></li>
     <li><span>Cierre y anclaje</span><b>Acta de la bodega · sin aval externo</b></li>
     <li><span>Certificado de laboratorio</span><b>Pendiente · sin certificar</b></li>
    </ul>
   </div>
  </details>`;
}
function pruebaPublica(textoExtra){
  return `<div class="mk-prueba">
   <p class="mk-prueba__estado"><span class="mk-prueba__chip">Anclaje simulado</span><span class="mk-prueba__txt">${textoExtra||'Demostración local · sin red real'}</span></p>
   ${bloqueEvidencia()}
  </div>`;
}
function siguientesLista(){
  return `<ul class="mk-sig">
   ${SIGUIENTE.map(s=>`<li><strong>${s.que}</strong><span class="mk-sig__meta">${s.quien} · ${s.cuando}</span></li>`).join('')}
  </ul>`;
}
function historialLista(){
  return `<ul class="mk-hist">
   ${HISTORIAL.map(h=>`<li><time>${h.f}</time><span class="mk-hist__a">${h.a}</span><span class="mk-hist__d">${h.d}</span></li>`).join('')}
   <li class="mk-hist__pendiente"><time>pendiente</time><span class="mk-hist__a">Exportación</span><span class="mk-hist__d">Dossier UE · dirección técnica</span></li>
  </ul>`;
}
function chipEstado(){ return `<span class="mk-chip-estado">${LOTE.estado}</span>`; }

/* ============================================================
   1 · Atlas de surcos
   ============================================================ */
function fichaSurco(){
  return `<article class="mk mk-surco mk-ficha" aria-labelledby="t-surco-qr">
  <div class="mk-surco__papel">
   <header class="mk-surco__mast">
    <div>
     <p class="mk-surco__doc">Ficha de lote · documento público</p>
     <h2 class="mk-surco__producto" id="t-surco-qr">${LOTE.producto}</h2>
    </div>
    <dl class="mk-surco__mast-dr">
     <div><dt>Bodega</dt><dd>${LOTE.bodega}</dd></div>
     <div><dt>Región</dt><dd>${LOTE.region}</dd></div>
     <div><dt>Nº de ficha</dt><dd>0412</dd></div>
     <div><dt>Fecha</dt><dd>18 nov 2026</dd></div>
    </dl>
   </header>
   <div class="mk-surco__cuerpo">
    <figure class="mk-surco__mapa">
     ${mapaSurco(false)}
     <figcaption>${LOTE.parcela} · curvas de nivel cada 10 m · esquema, no plano oficial</figcaption>
    </figure>
    <aside class="mk-surco__datos">
     <dl class="mk-surco__lista">
      <div><dt>Lote</dt><dd>${LOTE.lote}</dd></div>
      <div><dt>Formato</dt><dd>${LOTE.formato}</dd></div>
      <div><dt>Unidades</dt><dd>${LOTE.unidades}</dd></div>
      <div><dt>Embotellado</dt><dd>${LOTE.embotellado}</dd></div>
      <div><dt>Estado</dt><dd>${LOTE.estado}</dd></div>
     </dl>
     <p class="mk-surco__codigo">${codigoLote('surco')}<span class="mk-surco__codigo-txt">QR ilustrativo · no escaneable</span></p>
    </aside>
   </div>
   <section class="mk-surco__etiqueta mk-etq" aria-labelledby="etq-surco">
    <h3 class="mk-etq__titulo" id="etq-surco">Etiqueta del producto · información obligatoria</h3>
    ${etiquetaCore()}
    ${nutricion()}
   </section>
   ${pruebaPublica()}
  </div>
 </article>`;
}
function panelSurco(){
  return `<article class="mk mk-surco mk-panel" aria-labelledby="t-surco-panel">
  <header class="mk-surco__phead">
   <div>
    <p class="mk-surco__doc">Panel de bodega · índice del lote</p>
    <h2 class="mk-surco__producto" id="t-surco-panel">${LOTE.producto} · ${LOTE.lote}</h2>
   </div>
   ${chipEstado()}
  </header>
  <div class="mk-surco__split">
   <figure class="mk-surco__mapa mk-surco__mapa--panel">
    ${mapaSurco(true)}
    <figcaption>Las cinco etapas del lote, marcadas sobre el plano de la parcela</figcaption>
   </figure>
   <ol class="mk-surco__indice">
    ${ETAPAS.map((e,i)=>{
      const cls=i<ETAPA_ACTUAL?'hecho':(i===ETAPA_ACTUAL?'actual':(i===ETAPA_ACTUAL+1?'siguiente':''));
      return `<li class="mk-surco__etapa ${cls}">
       <span class="mk-surco__etapa-n" aria-hidden="true">${e.n}</span>
       <span class="mk-surco__etapa-cuerpo"><strong>${e.nombre}</strong><small>${e.detalle}</small></span>
       <span class="mk-surco__etapa-marca" aria-hidden="true"></span>
       <span class="sr-only">${i<ETAPA_ACTUAL?'completada':(i===ETAPA_ACTUAL?'etapa actual':'pendiente')}</span>
      </li>`;
    }).join('')}
   </ol>
  </div>
  <section class="mk-surco__quien">
   <h3 class="mk-surco__sub">Quién sigue</h3>
   ${siguientesLista()}
  </section>
  <details class="mk-det mk-surco__hist">
   <summary>Historial del lote</summary>
   <div class="mk-det__cuerpo">${historialLista()}</div>
  </details>
 </article>`;
}

/* ============================================================
   2 · Acta de bodega
   ============================================================ */
function fichaActa(){
  const partidas=[
    ['001','Producto','Malbec 2026'],
    ['002','Cepa y vendimia','Malbec · 2026'],
    ['003','Productor',LOTE.bodega],
    ['004','Región',`${LOTE.region}, ${LOTE.pais}`],
    ['005','Lote',LOTE.lote],
    ['006','Formato','Botella de 750 ml'],
    ['007','Unidades',LOTE.unidades],
    ['008','Estado',LOTE.estado],
    ['009','Embotellado',LOTE.embotellado]
  ];
  return `<article class="mk mk-acta mk-ficha" aria-labelledby="t-acta-qr">
  <div class="mk-acta__papel">
   <div class="mk-acta__guillache" aria-hidden="true">${guillocheRoseta()}</div>
   <header class="mk-acta__mast">
    <p class="mk-acta__doc">Acta de lote · ficha pública de verificación</p>
    <h2 class="mk-acta__producto" id="t-acta-qr">${LOTE.producto}</h2>
    <p class="mk-acta__sub">${LOTE.bodega} · ${LOTE.region} · ${LOTE.lote}</p>
   </header>
   <div class="mk-acta__cuerpo">
    <dl class="mk-acta__partidas">
     ${partidas.map(([n,c,v])=>`<div class="mk-acta__partida"><span class="mk-acta__folio">${n}</span><dt class="mk-acta__concepto">${c}</dt><dd class="mk-acta__valor">${v}</dd></div>`).join('')}
    </dl>
   </div>
   <div class="mk-acta__sello" aria-hidden="true">${selloRedondo()}</div>
   <section class="mk-acta__anexo mk-etq" aria-labelledby="etq-acta">
    <h3 class="mk-etq__titulo" id="etq-acta">Anexo I · etiqueta del producto</h3>
    ${etiquetaCore()}
    ${nutricion()}
   </section>
   ${pruebaPublica('Constancia firmada por la bodega · sin red real')}
   <p class="mk-acta__codigo">${codigoLote('acta')}<span class="mk-acta__codigo-txt">QR ilustrativo · no escaneable</span></p>
  </div>
 </article>`;
}
function panelActa(){
  return `<article class="mk mk-acta mk-panel" aria-labelledby="t-acta-panel">
  <header class="mk-acta__phead">
   <div>
    <p class="mk-acta__doc">Panel de bodega · registro del lote</p>
    <h2 class="mk-acta__producto" id="t-acta-panel">${LOTE.producto} · ${LOTE.lote}</h2>
   </div>
   <span class="mk-acta__sello-chip">${LOTE.estado}</span>
  </header>
  <section class="mk-acta__tramites">
   <h3 class="mk-acta__sub2">Trámite del lote</h3>
   <ol class="mk-acta__sellos">
    ${ETAPAS.map((e,i)=>{
      const cls=i<ETAPA_ACTUAL?'hecho':(i===ETAPA_ACTUAL?'actual':'pendiente');
      return `<li class="mk-acta__sello-item ${cls}"><span class="mk-acta__sello-circulo" aria-hidden="true">${e.n}</span><span class="mk-acta__sello-nombre">${e.nombre}</span><span class="sr-only">${i<ETAPA_ACTUAL?'completada':(i===ETAPA_ACTUAL?'etapa actual':'pendiente')}</span></li>`;
    }).join('')}
   </ol>
  </section>
  <div class="mk-acta__tabla-wrap">
   <table class="mk-acta__registro">
    <thead><tr><th scope="col">Fecha</th><th scope="col">Asiento</th><th scope="col">Folio</th><th scope="col">Firmado por</th><th scope="col">Estado</th></tr></thead>
    <tbody>
     ${HISTORIAL.map((h,i)=>`<tr><td>${h.f}</td><td>${h.a}</td><td class="mk-acta__mono">F-${String(i+1).padStart(3,'0')}</td><td>${['Sistema','Maestro de bodega','Dirección técnica','Sistema (simulado)'][i]}</td><td>${['registrado','registrado','firmado','anclado · simulado'][i]}</td></tr>`).join('')}
     <tr class="mk-acta__fila-pendiente"><td>—</td><td>Siguiente asiento: dossier de exportación UE</td><td class="mk-acta__mono">—</td><td>${firmaTrazo()}</td><td>en espera</td></tr>
    </tbody>
   </table>
  </div>
  <section class="mk-acta__quien">
   <h3 class="mk-acta__sub2">Quién sigue</h3>
   ${siguientesLista()}
  </section>
  <details class="mk-det mk-acta__anexos">
   <summary>Anexos del registro</summary>
   <div class="mk-det__cuerpo">
    <ul class="mk-acta__anexos-lista">
     <li>Acta de cierre del lote (documento simulado, folio F-003)</li>
     <li>Vector de interoperabilidad <code>vector-lote-v1.json</code> (fixture sintética)</li>
     <li>Certificado de laboratorio nivel 4 — solicitado, pendiente</li>
    </ul>
   </div>
  </details>
 </article>`;
}

/* ============================================================
   3 · Turno de embotellado
   ============================================================ */
function fichaTurno(){
  const ops=[
    ['Operación','Ficha pública de lote'],
    ['Producto',LOTE.producto],
    ['Lote',LOTE.lote],
    ['Cantidad',`${LOTE.unidades} de ${LOTE.formato}`],
    ['Región',`${LOTE.region}, ${LOTE.pais}`],
    ['Estado',LOTE.estado],
    ['Embotellado',LOTE.embotellado]
  ];
  return `<article class="mk mk-turno mk-ficha" aria-labelledby="t-turno-qr">
  <div class="mk-turno__pagina">
   <header class="mk-turno__head">
    <p class="mk-turno__empresa">${LOTE.bodega} · bodega — ${LOTE.region}</p>
    <h2 class="mk-turno__producto" id="t-turno-qr">${LOTE.producto}</h2>
    <p class="mk-turno__turno">Ticket de turno · noche · línea 2 · 18 nov 2026</p>
   </header>
   <div class="mk-turno__ticket">
    <div class="mk-turno__perf" aria-hidden="true">${perfTicket()}</div>
    <div class="mk-turno__ticket-cuerpo">
     <figure class="mk-turno__cinta-fig">
      ${cintaBotellas()}
      <figcaption class="sr-only">Dibujo técnico de la cinta de embotellado</figcaption>
     </figure>
     <p class="mk-turno__stencil" aria-hidden="true">LOTE ${LOTE.lote}</p>
     <dl class="mk-turno__ops">
      ${ops.map(([k,v])=>`<div class="mk-turno__op"><dt>${k}</dt><dd>${v}</dd></div>`).join('')}
     </dl>
     <p class="mk-turno__nota-ticket">Conservar como comprobante del turno. Documento simulado.</p>
    </div>
   </div>
   <section class="mk-turno__etiqueta mk-etq" aria-labelledby="etq-turno">
    <h3 class="mk-etq__titulo" id="etq-turno">Anexo · etiqueta del producto (información obligatoria)</h3>
    ${etiquetaCore()}
    ${nutricion()}
   </section>
   ${pruebaPublica('Sello de turno · sin red real')}
   <p class="mk-turno__codigo">${codigoLote('turno')}<span class="mk-turno__codigo-txt">QR ilustrativo · no escaneable</span></p>
  </div>
 </article>`;
}
function panelTurno(){
  const cola=[
    {p:'01',t:'Firma del enólogo en el acta de cierre',l:LOTE.lote,r:'Enólogo jefe',e:'PENDIENTE'},
    {p:'02',t:'Dossier de exportación UE',l:LOTE.lote,r:'Dirección técnica',e:'EN ESPERA'},
    {p:'03',t:'Certificado de laboratorio (nivel 4)',l:LOTE.lote,r:'Laboratorio externo',e:'SOLICITADO'},
    {p:'04',t:'Revisión de línea 2 al cambio de turno',l:'—',r:'Operario de turno',e:'PROGRAMADO'},
    {p:'05',t:'Inventario de botellas vacías',l:'—',r:'Depósito',e:'CONTINUO'}
  ];
  return `<article class="mk mk-turno mk-panel" aria-labelledby="t-turno-panel">
  <header class="mk-turno__phead">
   <div>
    <p class="mk-turno__empresa">Panel de bodega · turno de noche · línea 2</p>
    <h2 class="mk-turno__producto" id="t-turno-panel">${LOTE.producto} · ${LOTE.lote}</h2>
   </div>
   <span class="mk-turno__chip">${LOTE.estado}</span>
  </header>
  <div class="mk-turno__etapa-grande">
   <span class="mk-turno__etapa-rot">Etapa actual · 04/05</span>
   <strong class="mk-turno__etapa-nombre">Anclado</strong>
   <span class="mk-turno__etapa-sub">Siguiente: exportado</span>
  </div>
  <ol class="mk-turno__pasos" aria-label="Etapas del lote">
   ${ETAPAS.map((e,i)=>`<li class="mk-turno__paso ${i<ETAPA_ACTUAL?'hecho':(i===ETAPA_ACTUAL?'actual':'pendiente')}"><span aria-hidden="true"></span><b>${e.n}</b><span class="sr-only">${e.nombre} — ${i<ETAPA_ACTUAL?'completada':(i===ETAPA_ACTUAL?'etapa actual':'pendiente')}</span></li>`).join('')}
  </ol>
  <section class="mk-turno__cola-sec">
   <h3 class="mk-turno__cola-titulo">Cola prioritaria del turno</h3>
   <ol class="mk-turno__cola">
    ${cola.map(c=>`<li class="mk-turno__tarea">
      <span class="mk-turno__prio" aria-hidden="true">${c.p}</span>
      <span class="mk-turno__tarea-cuerpo"><strong>${c.t}</strong><small>Lote ${c.l} · ${c.r}</small></span>
      <span class="mk-turno__estado ${c.e==='PENDIENTE'?'mk-turno__estado--pendiente':''}">${c.e}</span>
    </li>`).join('')}
   </ol>
  </section>
  <details class="mk-det mk-turno__bitacora">
   <summary>Bitácora del turno</summary>
   <div class="mk-det__cuerpo">${historialLista()}</div>
  </details>
 </article>`;
}

/* ============================================================
   4 · Herbario de cepas
   ============================================================ */
function fichaHerbario(){
  return `<article class="mk mk-herbario mk-ficha" aria-labelledby="t-herbario-qr">
  <div class="mk-herbario__pliego">
   <header class="mk-herbario__mast">
    <p class="mk-herbario__doc">Herbario del valle · ficha de planta · lámina 0412</p>
    <h2 class="mk-herbario__producto" id="t-herbario-qr">${LOTE.producto}</h2>
    <p class="mk-herbario__sub">Vitis vinifera L. — cv. Malbec · ${LOTE.bodega}, ${LOTE.region}</p>
   </header>
   <figure class="mk-herbario__lamina">
    <span class="mk-herbario__cinta mk-herbario__cinta--tl" aria-hidden="true"></span>
    <span class="mk-herbario__cinta mk-herbario__cinta--br" aria-hidden="true"></span>
    ${laminaParra()}
    <figcaption>${LOTE.cepa} · ${LOTE.vendimia} · colección ${LOTE.lote}</figcaption>
   </figure>
   <aside class="mk-herbario__etiqueta">
    <dl>
     <div><dt>Lote</dt><dd>${LOTE.lote}</dd></div>
     <div><dt>Formato</dt><dd>${LOTE.formato}</dd></div>
     <div><dt>Unidades</dt><dd>${LOTE.unidades}</dd></div>
     <div><dt>Estado</dt><dd>${LOTE.estado}</dd></div>
    </dl>
    ${codigoLote('herbario')}
   </aside>
   <section class="mk-herbario__etq mk-etq" aria-labelledby="etq-herbario">
    <h3 class="mk-etq__titulo" id="etq-herbario">Etiqueta electrónica · anexo de la lámina</h3>
    ${etiquetaCore()}
    ${nutricion()}
   </section>
   ${pruebaPublica('Nota de procedencia · sin red real')}
  </div>
 </article>`;
}
function panelHerbario(){
  return `<article class="mk mk-herbario mk-panel" aria-labelledby="t-herbario-panel">
  <div class="mk-herbario__libro">
   <section class="mk-herbario__pagina mk-herbario__pagina--ficha" aria-labelledby="t-herbario-panel">
    <h2 id="t-herbario-panel">Ficha de catálogo · Nº 0412</h2>
    <p class="mk-herbario__sub">${LOTE.producto} · ${LOTE.lote}</p>
    <dl class="mk-herbario__catalogo">
     <div><dt>Familia</dt><dd>Vitaceae</dd></div>
     <div><dt>Género</dt><dd>Vitis</dd></div>
     <div><dt>Especie</dt><dd>V. vinifera L.</dd></div>
     <div><dt>Cultivar</dt><dd>Malbec</dd></div>
     <div><dt>Origen</dt><dd>${LOTE.bodega} · ${LOTE.region}, ${LOTE.pais}</dd></div>
     <div><dt>Cosecha</dt><dd>${LOTE.vendimia}</dd></div>
     <div><dt>Presentación</dt><dd>${LOTE.unidades} de ${LOTE.formato}</dd></div>
     <div><dt>Estado</dt><dd>${LOTE.estado}</dd></div>
     <div><dt>Embotellado</dt><dd>${LOTE.embotellado}</dd></div>
    </dl>
    <p class="mk-herbario__pie-pag">Determinación del equipo técnico (simulada). Lote en espera de firma del enólogo y dossier de exportación.</p>
   </section>
   <section class="mk-herbario__pagina mk-herbario__pagina--accesos" aria-label="Registro de accesos y estado del lote">
    <h2>Registro de accesos</h2>
    <ol class="mk-herbario__accesos">
     ${ETAPAS.map((e,i)=>{
       const cls=i<ETAPA_ACTUAL?'hecho':(i===ETAPA_ACTUAL?'actual':'pendiente');
       return `<li class="mk-herbario__acceso ${cls}">
        <span class="mk-herbario__acceso-n">ACC-0412-${e.n}</span>
        <span class="mk-herbario__acceso-cuerpo"><strong>${e.nombre}</strong><small>${e.detalle} · ${e.fecha}</small></span>
        <span class="mk-herbario__acceso-marca" aria-hidden="true"></span>
        <span class="sr-only">${i<ETAPA_ACTUAL?'completada':(i===ETAPA_ACTUAL?'etapa actual':'pendiente')}</span>
       </li>`;
     }).join('')}
    </ol>
    <h3 class="mk-herbario__sub2">Próxima revisión de colección</h3>
    ${siguientesLista()}
    <details class="mk-det mk-herbario__notas">
     <summary>Anotaciones de campo</summary>
     <div class="mk-det__cuerpo">${historialLista()}</div>
    </details>
   </section>
  </div>
 </article>`;
}

/* ============================================================
   5 · Espectro de lote
   ============================================================ */
function fichaEspectro(){
  return `<article class="mk mk-espectro mk-ficha" aria-labelledby="t-espectro-qr">
  <div class="mk-espectro__papel">
   <header class="mk-espectro__head">
    <div>
     <p class="mk-espectro__doc">Ficha espectral de lote</p>
     <h2 class="mk-espectro__producto" id="t-espectro-qr">${LOTE.producto} · ${LOTE.lote}</h2>
     <p class="mk-espectro__sub">${LOTE.bodega} · ${LOTE.region}</p>
    </div>
    <dl class="mk-espectro__readout">
     <div class="mk-espectro__stat"><dt>Estado</dt><dd>ANCLADO·SIM</dd></div>
     <div class="mk-espectro__stat"><dt>Controles</dt><dd>4/5</dd></div>
     <div class="mk-espectro__stat"><dt>Huella</dt><dd>${LOTE.hashDatos}</dd></div>
    </dl>
   </header>
   <figure class="mk-espectro__fig">
    ${espectroControles()}
    <figcaption>Los marcadores ilustran la evidencia disponible en este ejemplo; no equivalen a una certificación ni a una medición de laboratorio.</figcaption>
   </figure>
   <section class="mk-espectro__etq mk-etq" aria-labelledby="etq-espectro">
    <h3 class="mk-etq__titulo" id="etq-espectro">Ficha técnica · etiqueta del producto</h3>
    ${etiquetaCore()}
    ${nutricion()}
   </section>
   ${pruebaPublica('Registro de demostración · sin red real')}
   <p class="mk-espectro__codigo">${codigoLote('espectro')}<span class="mk-espectro__codigo-txt">QR ilustrativo · no escaneable</span></p>
  </div>
 </article>`;
}
function panelEspectro(){
  return `<article class="mk mk-espectro mk-panel" aria-labelledby="t-espectro-panel">
  <header class="mk-espectro__phead">
   <div>
    <p class="mk-espectro__doc">Panel de bodega · lectura de evidencia por pasos</p>
    <h2 class="mk-espectro__producto" id="t-espectro-panel">${LOTE.producto} · ${LOTE.lote}</h2>
   </div>
   <dl class="mk-espectro__readout mk-espectro__readout--panel">
    <div class="mk-espectro__stat"><dt>Estado</dt><dd>ANCLADO·SIM</dd></div>
    <div class="mk-espectro__stat"><dt>Siguiente</dt><dd>EXPORTACIÓN</dd></div>
   </dl>
  </header>
  <ol class="mk-espectro__canales">
   ${ETAPAS.map((e,i)=>{
     const cls=i<ETAPA_ACTUAL?'hecho':(i===ETAPA_ACTUAL?'actual':(i===ETAPA_ACTUAL+1?'siguiente':''));
     return `<li class="mk-espectro__canal ${cls}">
      <span class="mk-espectro__led" aria-hidden="true"></span>
      <span class="mk-espectro__canal-n">CH-${e.n}</span>
      <span class="mk-espectro__canal-cuerpo"><strong>${e.nombre}</strong><small>${e.detalle}</small></span>
      <span class="mk-espectro__canal-fecha">${e.fecha}</span>
      <span class="mk-espectro__canal-quien">${e.quien}</span>
      <span class="mk-espectro__canal-estado">${e.estado}</span>
     </li>`;
   }).join('')}
  </ol>
  <section class="mk-espectro__quien">
   <h3 class="mk-espectro__sub2">Quién sigue</h3>
   ${siguientesLista()}
  </section>
  <details class="mk-det mk-espectro__volcado">
   <summary>Volcado completo de eventos</summary>
   <div class="mk-det__cuerpo">${historialLista()}</div>
  </details>
 </article>`;
}

/* ============================================================
   Router de estado: #<concepto>-<vista>
   ============================================================ */
const SUPERFICIES = {
 surco:{qr:fichaSurco, panel:panelSurco},
 acta:{qr:fichaActa, panel:panelActa},
 turno:{qr:fichaTurno, panel:panelTurno},
 herbario:{qr:fichaHerbario, panel:panelHerbario},
 espectro:{qr:fichaEspectro, panel:panelEspectro}
};
const VISTAS = [['qr','Ficha QR'],['panel','Panel de bodega']];

function estadoActual(){
  const h=(location.hash||'').replace(/^#/,'');
  const partes=h.split('-');
  let id=h, vista='qr';
  if(partes.length===2 && (partes[1]==='qr'||partes[1]==='panel')){ id=partes[0]; vista=partes[1]; }
  if(!concepts.some(c=>c.id===id)){ id=concepts[0].id; vista='qr'; }
  return {id:id, vista:vista};
}

let grupoConceptos, grupoVistas, notaConcepto, lienzo;

function construirControles(){
  grupoConceptos=document.getElementById('grupoConceptos');
  grupoVistas=document.getElementById('grupoVistas');
  notaConcepto=document.getElementById('notaConcepto');
  lienzo=document.getElementById('lienzo');

  concepts.forEach((c,i)=>{
    const b=document.createElement('button');
    b.type='button';
    b.className='mesa__boton mesa__boton--concepto';
    b.dataset.concepto=c.id;
    b.setAttribute('aria-pressed','false');
    b.innerHTML=`<span class="mesa__num" aria-hidden="true">${i+1}</span><span class="mesa__boton-txt">${c.name}</span>`;
    b.addEventListener('click',()=>{ location.hash=c.id+'-'+estadoActual().vista; });
    grupoConceptos.appendChild(b);
  });
  VISTAS.forEach(([v,t])=>{
    const b=document.createElement('button');
    b.type='button';
    b.className='mesa__boton mesa__boton--vista';
    b.dataset.vista=v;
    b.setAttribute('aria-pressed','false');
    b.textContent=t;
    b.addEventListener('click',()=>{ location.hash=estadoActual().id+'-'+v; });
    grupoVistas.appendChild(b);
  });
  document.querySelector('.salto').addEventListener('click', event => { event.preventDefault(); lienzo.focus(); });
}

function render(){
  const {id,vista}=estadoActual();
  grupoConceptos.querySelectorAll('button').forEach(b=>{
    b.setAttribute('aria-pressed', String(b.dataset.concepto===id));
  });
  grupoVistas.querySelectorAll('button').forEach(b=>{
    b.setAttribute('aria-pressed', String(b.dataset.vista===vista));
  });
  document.body.dataset.concepto=id;
  document.body.dataset.vista=vista;
  const c=concepts.find(x=>x.id===id);
  notaConcepto.innerHTML=`<strong>${c.name}.</strong> ${c.note} <span class="mesa__nota-cmp">${COMPARATIVA[id]}</span>`;
  lienzo.innerHTML=SUPERFICIES[id][vista]();
  const canon='#'+id+'-'+vista;
  if(location.hash!==canon){
    try{ history.replaceState(null,'',canon); }
    catch(e){ location.hash=id+'-'+vista; }
  }
}

function init(){
  construirControles();
  render();
  window.addEventListener('hashchange',render);
}
init();
