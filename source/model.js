const groups = ['Ductería', 'Equipos', 'Soporte del filtro', 'Accesos'];
const names = {DU:'Ducto recto', RE:'Reducción', CU:'Curva rectangular', PE:'Pieza especial'};
const pieces = [];
const sections = ['Red exterior', 'Conexión filtro–ventilador', 'Soporte del filtro', 'Accesos'];
const padded = n => String(n).padStart(2, '0');
function add(mark, name, group, plan, dims, qty = 1, kg = null) {
  return Array.from({length: qty}, (_, index) => {
    const item = {id:qty === 1 ? mark : mark + '/' + padded(index + 1), mark, name, group, plan, dims, kg, qty, zone:'', solids:[]};
    pieces.push(item);
    return item;
  });
}
let kind;
const table = {};
for (const line of DUCT_ROWS.trim().split('\n')) {
  const [code, a, b, ...rest] = line.trim().split(/\s+/);
  if (!a) {kind = code; continue;}
  const [u,v,w,t,q,p] = rest.map(Number);
  const mark = kind + '-' + code;
  const dims = {'Sección A × B':a+' × '+b+' mm'};
  if (kind === 'RE') dims['Sección A′ × B′'] = u+' × '+v+' mm';
  if (kind === 'CU') {dims.Radio = u+' mm'; dims.Ángulo = v+'°';}
  else dims.Largo = (kind === 'RE' ? w : u)+' mm';
  dims.Espesor = (kind === 'RE' ? t : kind === 'CU' ? w : v)+' mm';
  const qty = kind === 'RE' ? q : kind === 'CU' ? t : w;
  const weight = kind === 'RE' ? p : kind === 'CU' ? q : t;
  table[mark] = {a:+a/1000, b:+b/1000, endA:kind === 'RE' ? u/1000 : +a/1000,
    endB:kind === 'RE' ? v/1000 : +b/1000, length:(kind === 'RE' ? w : kind === 'CU' ? u*1.2 : u)/1000,
    items:add(mark,names[kind],0,'00300',dims,qty,weight || null)};
}
const plus = (a,b) => a.map((v,i) => v+b[i]);
const sub = (a,b) => a.map((v,i) => v-b[i]);
const mul = (a,n) => a.map(v => v*n);
const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm = a => mul(a,1/Math.hypot(...a));
function prism(item, a, b, aw, ah, bw=aw, bh=ah) {
  const axis = norm(sub(b,a));
  const ref = Math.abs(axis[2]) > .97 ? [0,1,0] : [0,0,1];
  const side = norm(cross(ref,axis));
  const up = cross(axis,side);
  const ring = (c,w,h) => [[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j]) => plus(plus(c,mul(side,i*w/2)),mul(up,j*h/2)));
  const points = [...ring(a,aw,ah),...ring(b,bw,bh)];
  item.solids.push({points, faces:[[0,3,2,1],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]]});
}
function sweptDuct(item, a, control, b, w, h, sideHint) {
  const rings=Array.from({length:13},(_,i)=>{
    const t=i/12, u=1-t;
    const c=plus(plus(mul(a,u*u),mul(control,2*u*t)),mul(b,t*t));
    const axis=norm(plus(mul(sub(control,a),u),mul(sub(b,control),t)));
    const side=norm(sub(sideHint,mul(axis,sideHint.reduce((sum,v,j)=>sum+v*axis[j],0))));
    const up=cross(axis,side);
    return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,y])=>plus(plus(c,mul(side,x*w/2)),mul(up,y*h/2)));
  });
  const faces=[[0,3,2,1],[48,49,50,51]];
  for(let i=0;i<12;i++) for(let j=0;j<4;j++)
    faces.push([i*4+j,i*4+(j+1)%4,(i+1)*4+(j+1)%4,(i+1)*4+j]);
  item.solids.push({points:rings.flat(),faces,smooth:true});
}
function detail(item, color) {item.solids.at(-1).color=color;}
function ductFlanges(item,a,b,w,h,ew=w,eh=h) {
  const v=norm(sub(b,a)), t=Math.min(.032,Math.hypot(...sub(b,a))*.24);
  prism(item,a,plus(a,mul(v,t)),w+.08,h+.08);
  detail(item,'#687986');
  prism(item,sub(b,mul(v,t)),b,ew+.08,eh+.08);
  detail(item,'#687986');
}
function box(item,x,y,z,w,d,h) { prism(item,[x-w/2,y,z],[x+w/2,y,z],d,h); }
function cylinder(item,a,b,radius,sides=20) {
  const axis=norm(sub(b,a)), side=norm(cross(Math.abs(axis[2])>.97?[0,1,0]:[0,0,1],axis)), up=cross(axis,side);
  const points=[a,b].flatMap(c=>Array.from({length:sides},(_,i)=>{
    const angle=i*2*Math.PI/sides;
    return plus(plus(c,mul(side,radius*Math.cos(angle))),mul(up,radius*Math.sin(angle)));
  }));
  const ring=Array.from({length:sides},(_,i)=>i);
  item.solids.push({points,faces:[ring.slice().reverse(),ring.map(i=>i+sides),...ring.map(i=>[i,(i+1)%sides,(i+1)%sides+sides,i+sides])]});
}
function chain(marks, start, dir, zone) {
  let point = start;
  for (const mark of marks) {
    const entry = table[mark];
    const item = entry.items.find(p=> !p.solids.length);
    if (!item) throw new Error('Exceso de instancias para '+mark);
    const next = plus(point,mul(dir,entry.length));
    prism(item,point,next,entry.b,entry.a,entry.endB,entry.endA);
    ductFlanges(item,point,next,entry.b,entry.a,entry.endB,entry.endA);
    item.zone = zone;
    point = next;
  }
  return point;
}
const repeat = (mark,count) => Array(count).fill(mark);
const pipe = (code,zone,maker) => {
  const item=table[code].items.find(p=>!p.solids.length);
  item.zone=zone;
  maker(item);
};
const auxRun = ['DU-54','DU-55',...Array.from({length:17},(_,i)=>['RE-'+padded(14+i),'DU-'+padded(56+i)]).flat()];
const lowRun = ['PE-07','DU-36','DU-35','RE-04','DU-37','RE-05','DU-38','DU-38','RE-06','DU-39','DU-39',
  'RE-07','DU-40','DU-40','RE-08','DU-41'];
const endRun = ['DU-42',...Array.from({length:5},(_,i)=>['RE-'+padded(9+i),'DU-'+padded(43+i)]).flat()];
chain(['DU-78','RE-01','DU-13','DU-09','DU-09','DU-08','DU-09','DU-09','DU-14','DU-18','DU-19','DU-20'],[6,-3.2,4.2],[0,-1,0],'Troncal exterior');
pipe('DU-01','Conexión al filtro',p=>prism(p,[4,-2.1,6.7],[4,-2.3,6.7],1.096,1.458));
pipe('RE-31','Conexión al filtro',p=>prism(p,[4,-2.3,6.7],[4,-2.568,6.7],1.096,1.458,1.09,1.45));
pipe('DU-02','Conexión al filtro',p=>{
  prism(p,[4,-2.65,3.2],[4,-2.65,6.2],1.09,1.45);
  ductFlanges(p,[4,-2.65,3.2],[4,-2.65,6.2],1.09,1.45);
});
pipe('CU-01','Conexión al filtro',p=>{
  sweptDuct(p,[4,-2.65,3.2],[4,-2.65,2.6],[5.15,-2.65,2.6],1.09,1.45,[0,1,0]);
});
pipe('CU-02','Conexión al filtro',p=>{
  sweptDuct(p,[5.15,-2.65,2.6],[5.93,-2.83,2.6],[6,-3.2,4.2],1.09,1.45,[0,1,0]);
});
for (const [i,y,turn] of [[0,-14,'CU-03'],[1,-33,'CU-04']]) {
  const name = i ? 'Ramal B' : 'Ramal A';
  pipe(turn,name,p=>{
    const r=table[turn].length/1.2;
    sweptDuct(p,[6,y+r,4.2],[6,y,4.2],[6-r-0.45,y,4.2],.9,1.1,[0,0,1]);
  });
  const [x] = chain(['DU-48','DU-32',...repeat('DU-21',23),'DU-49'],[4.6,y,4.2],[-1,0,0],name);
  chain(['RE-02','DU-33','CU-05','DU-34','RE-03','DU-52','DU-53','RE-32','CU-11','CU-07',...auxRun],[x,y,4.2],[0,-1,0],name+' · derivación alta');
  const [endX] = chain(['CU-10','DU-77','PE-05','CU-06',...lowRun],[x,y+.5,3.05],[-1,0,0],name+' · derivación baja');
  chain(['CU-08',...endRun],[endX,y+.5,3.05],[0,1,0],name+' · terminal');
}
function equipment(mark,name,plan,dims,kg,maker,group=1) {
  const [item]=add(mark,name,group,plan,dims,1,kg);
  item.zone=group===0?'Conexión filtro–ventilador':'Conjunto del colector';
  maker(item);
}
equipment('1251-FL-1339','Filtro de cartuchos','00038',{'Largo en planta':'9375 mm','Ancho en planta':'3075 mm','Altura del cuerpo':'2517 mm','Modelo':'FC-V-426/325-1700-80'},16000,p=>{
  for(let j=0;j<4;j++){
    const x=-3.4+j*2.266;
    box(p,x,0,5.83,2.25,3.075,2.517);
    for(const side of [-1,1]) for(let rib=0;rib<5;rib++){
      box(p,x-1.05+rib*.525,side*1.556,5.82,.042,.048,2.49);
      detail(p,'#7194a1');
    }
    prism(p,[x,0,4.57],[x,0,2.77],2.65,2.10,.52,.55);
    for(let t=0;t<2;t++){
      const xx=x+(t-.5)*1.1;
      box(p,xx,0,7.14,1.02,2.73,.11);detail(p,'#688998');
      box(p,xx,0,7.199,.22,.045,.045);detail(p,'#a5b7bf');
    }
    cylinder(p,[x-1.05,1.43,7.22],[x+1.05,1.43,7.22],.15,12);
    cylinder(p,[x,0,2.66],[x,0,2.84],.19,16);detail(p,'#607d89');
    for(const side of [-1,1]){
      for(const z of [7.62,8.06]) prism(p,[x-1.125,side*1.48,z],[x+1.125,side*1.48,z],.041,.041);
      prism(p,[x,side*1.48,7.15],[x,side*1.48,8.06],.044,.044);detail(p,'#83a4ae');
    }
  }
});
equipment('1251-FN-1339','Ventilador BCS-542 con conjunto motriz','00038',{'Potencia del motor':'250 HP','Velocidad de giro':'1450 rpm','Largo en planta del conjunto':'5898 mm'},10000,p=>{
  box(p,6.12,-4.99,.26,2.47,5.898,.52);
  cylinder(p,[6.12,-2.25,1.48],[6.12,-3.36,1.48],1.2);
  box(p,6.12,-2.8,2.38,1.63,1.12,1.03);
  cylinder(p,[6.12,-3.5,1.44],[6.12,-4.75,1.44],.12,12);
  cylinder(p,[6.12,-4.75,1.44],[6.12,-6.35,1.44],.56);
  for(let i=0;i<11;i++){
    const y=-4.8-i*.14;
    cylinder(p,[6.12,y,1.44],[6.12,y-.025,1.44],.586,16);
    detail(p,'#548696');
  }
  cylinder(p,[6.12,-6.32,1.44],[6.12,-6.41,1.44],.53);detail(p,'#31535e');
  box(p,6.41,-5.28,1.99,.45,.54,.23);detail(p,'#6e929e');
  box(p,6.12,-5.55,.72,1.63,2,.45);
});
equipment('1251-SC-1339','Tornillo transportador con motor y reductor','00446',{
  'Cota de largo en planta':'9316 mm','Largo del cuerpo en perfil':'9000 mm','Altura vista frontal':'676 mm',
  'Motor':'WEG W21 · 5,5 kW · IP65 · 1765 rpm','Reductor':'FAZ-87-45.28-5.5KW-M1-0'},1293,p=>{
  box(p,0,0,2.48,9.316,.345,.338);
  for(let j=0;j<4;j++) box(p,-3.8+j*2.309,0,2.74,.3,.3,.25);
  cylinder(p,[-4.65,0,2.48],[-5.28,0,2.48],.185,14);
});
equipment('DB-01','Transición de conexión al ventilador','00038',{'Largo en planta':'3920 mm'},null,
  p=>prism(p,[-1.9,-2.27,6.72],[2.02,-2.27,6.2],1.428,.64,1.428,1.94),0);
equipment('DB-02','Tramo de conexión al ventilador','00038',{'Largo en planta':'2804 mm'},null,
  p=>box(p,3.422,-2.27,6.2,2.804,1.428,1.94),0);
equipment('DB-03','Curva y bajada de conexión al ventilador','00038',{'Cota en planta':'2135 mm','Cota vertical en corte A–A':'7217 mm'},null,p=>{
  sweptDuct(p,[4.824,-2.27,6.2],[6.05,-2.27,6.2],[6.05,-2.27,4.83],1.428,1.94,[0,1,0]);
  prism(p,[6.05,-2.27,4.83],[6.05,-2.27,2.20],1.428,1.94);
},0);
const xs=[-4.5325,-2.266,0,2.266,4.5325], ys=[-1.449,1.449];
const shapeGroup = (mark,name,group,plan,dims,locations,qty=locations.length) => add(mark,name,group,plan,dims,qty)
  .forEach((p,i)=>{p.zone=locations[i]?.[0]||''; if(locations[i]) locations[i][1](p);});
const beam = (zone,a,b,w,h=w) => [zone,p=>prism(p,a,b,w,h)];
shapeGroup('3-CL','Columnas de soporte (familia 3-CL1 a 3-CL10)',2,'00369',{'Altura del conjunto en perfil':'4110 mm','Entre ejes longitudinal':'9065 mm','Entre ejes transversal':'2898 mm'},
  ys.flatMap((y,row)=>xs.map((x,i)=>['Fila '+(row+1)+' · eje esquemático '+(i+1),p=>{
    prism(p,[x,y,0],[x,y,4.11],.16,.16);
    box(p,x,y,.08,.36,.34,.10);
  }])));
const bays=ys.flatMap((y,row)=>xs.slice(0,-1).map((x,i)=>({y,x,n:xs[i+1],label:'Fila '+(row+1)+' · vano '+(i+1)})));
shapeGroup('3-CV','Viga de unión HEB 160',2,'00372',{Largo:'2144 mm'},bays.map(({x,y,n,label})=>beam(label,[x,y,2.595],[n,y,2.595],.16)));
shapeGroup('3-VG1','Viga de amarre HEB 160',2,'00371',{Largo:'2714 mm'},[-4.5325,4.5325].map((x,i)=>beam('Extremo '+(i+1),[x,ys[0],2.312],[x,ys[1],2.312],.16)));
shapeGroup('3-VG2','Viga de amarre HEB 160',2,'00373',{Largo:'2714 mm'},[-4.5325,4.5325].map((x,i)=>beam('Extremo '+(i+1),[x,ys[0],.74],[x,ys[1],.74],.16)));
shapeGroup('3-VG3','Viga de amarre HEB 160',2,'00462',{Largo:'2714 mm','Placa':'160 × 280 × 12 mm'},xs.slice(1,-1).map((x,i)=>beam('Eje intermedio '+(i+1),[x,ys[0],4.11],[x,ys[1],4.11],.16)));
const brace = [
  ['3-1',2175,16,bays.map(({x,y,n,label})=>beam(label,[x+.1,y,3.99],[n-.1,y,2.68],.085))],
  ['3-2',2060,34,bays.flatMap(({x,y,n,label})=>[beam(label,[x+.1,y,.54],[(x+n)/2,y,2.48],.085),beam(label,[n-.1,y,.54],[(x+n)/2,y,2.48],.085)])],
  ['3-3',1930,8,[xs[0],xs.at(-1)].flatMap((x,i)=>ys.map(y=>beam('Extremo '+(i+1),[x,y,3.97],[x,0,2.38],.085)))],
  ['3-4',860,16,bays.map(({x,y,n,label})=>beam(label,[x+.15,y,2.71],[(x+n)/2-.12,y,3.31],.08))],
  ['3-5',1725,8,[xs[0],xs.at(-1)].flatMap((x,i)=>ys.map(y=>beam('Extremo '+(i+1),[x,y,.89],[x,0,2.23],.085)))],
  ['3-6',1000,16,bays.map(({x,y,n,label})=>beam(label,[n-.13,y,3.97],[(x+n)/2+.13,y,3.48],.08))]
];
for (const [mark,len,qty,geo] of brace) shapeGroup(mark,'Diagonal de soporte',2,'00369',{Perfil:'Ángulo 80 × 80 × 8 mm',Largo:len+' mm'},geo,qty);
for (const [mark,height,x] of [['3-CJ-1',7.091,-5.86],['3-CJ-2',4.599,-7.34]]) {
  shapeGroup(mark,'Marco de caja escala',3,'00343',{Altura:Math.round(height*1000)+' mm'},[-1.1,1.1].map((y,i)=>['Marco esquemático '+(i+1),p=>{
    for(const shift of [-.5875,.5875]) prism(p,[x+shift,y,0],[x+shift,y,height],.20,.20);
    prism(p,[x-.5875,y,0.25],[x+.5875,y,height-.22],.09,.09);
    prism(p,[x+.5875,y,.25],[x-.5875,y,height-.22],.09,.09);
  }]));
}
const staircase={group:3,solids:[],id:null};
for (const [x,y,z] of [[-7.34,0,4.56],[-5.86,0,7.09]]) {
  box(staircase,x,y,z,1.65,2.65,.16);
  for (const yy of [-1.25,1.25]) {
    prism(staircase,[x-.82,yy,z+.93],[x+.82,yy,z+.93],.06,.06);
    for(const dx of [-.81,0,.81]) prism(staircase,[x+dx,yy,z],[x+dx,yy,z+.93],.06,.06);
  }
}
for(let j=0;j<19;j++){
  box(staircase,-7.34,-4.5+j*.20,.23+j*.23,1.0,.25,.09);
  if(j<12) box(staircase,-5.86,-1.22+j*.205,4.58+j*.219,1.0,.24,.09);
}
