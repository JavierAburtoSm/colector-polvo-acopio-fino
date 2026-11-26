const $ = id => document.getElementById(id);
const statusNames = {unknown:'Sin verificar',missing:'Faltante',working:'En montaje',done:'Montado'};
const statusColors = {missing:'#ed6769',working:'#e9c168',done:'#67caa1'};
const disciplineColors = ['#a9b3bb','#6599a9','#8498aa','#92a6b6'];
const logisticsNames={open:'Por gestionar',warehouse:'Solicitado a bodega',expeditor:'En búsqueda con expedición',located:'Ubicado',delivered:'Entregado'};
const byId = new Map(pieces.map(item=>[item.id,item]));
const storeKey='acopio-fino-colector-piloto-v1';
const live=location.protocol!=='file:' && window.COLECTOR_PUBLICADO===true;
let workspace='terrain', bridge=null, member=null, liveRequests={}, pending=0;
let records={};
if(!live) try {records=JSON.parse(localStorage.getItem(storeKey))||{};} catch {}
const record = item => records[item.id] || {state:'unknown',note:'',author:'',photo:'',history:[]};
const logistics=item=> (live ? liveRequests[item.id] : record(item).logistics)||{stage:'open',contact:'',ticket:'',location:'',memo:''};
const stateOf = item => record(item).state;
let mode='mechanical', previousMode='mechanical', selected=null;
const groupActive = item => mode==='all' || (mode==='mechanical' ? item.group<2 : item.group>=2);
const canvas=$('scene'), ctx=canvas.getContext('2d');
const directions={iso:[.46,.55],top:[0,Math.PI/2],front:[0,0],side:[Math.PI/2,0]};
let view='iso', yaw=directions.iso[0], pitch=directions.iso[1], zoom=1, center=null;
let screenFaces=[], dragStart, moved=false;
const pointers=new Map();
let width=0,height=0;
const meshes = [...pieces,staircase].filter(item=>item.solids.length);
const normalize = str => str.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]/g,'');
const searchKey = p => normalize([p.id,p.name,p.plan,p.zone,p.mark==='3-CL'?'3-CL1 3-CL2 3-CL3 3-CL4 3-CL5 3-CL6 3-CL7 3-CL8 3-CL9 3-CL10':''].join(' '));
const searchKeys=new Map(pieces.map(p=>[p.id,searchKey(p)]));
function matches(p) {
  return (!$('group').value || p.group===Number($('group').value)) &&
    (!$('filter').value || stateOf(p)===$('filter').value) &&
    (workspace!=='office'||!$('logisticsFilter').value||logistics(p).stage===$('logisticsFilter').value);
}
function visibleMeshes() {
  return meshes.filter(p=>groupActive(p) && (p.id ? matches(p) : !$('filter').value && (!$('group').value || Number($('group').value)===3)));
}
function showFeedback(text) {$('feedback').textContent=text;}
const dot = (a,b) => a.reduce((s,n,i)=>s+n*b[i],0);
function cameraBasis() {
  const right=[Math.cos(yaw),Math.sin(yaw),0];
  const away=[-Math.sin(yaw),Math.cos(yaw),0];
  return {right, up:plus(mul(away,Math.sin(pitch)),[0,0,Math.cos(pitch)]),
    eye:plus(mul(away,-Math.cos(pitch)),[0,0,Math.sin(pitch)])};
}
function faceColor(hex,light) {
  const n=Number.parseInt(hex.slice(1),16);
  return 'rgb('+[16,8,0].map(s=>Math.round(((n>>s)&255)*light)).join(',')+')';
}
function path(points) {
  ctx.beginPath();
  points.forEach(([x,y],i)=> i?ctx.lineTo(x,y):ctx.moveTo(x,y));
  ctx.closePath();
}
function draw() {
  if (!width || !height) return;
  const gradient=ctx.createLinearGradient(0,0,0,height);
  gradient.addColorStop(0,'#151f2d'); gradient.addColorStop(1,'#0b111b');
  ctx.fillStyle=gradient; ctx.fillRect(0,0,width,height);
  screenFaces=[];
  const visible=visibleMeshes();
  if (!visible.length) {
    ctx.fillStyle='#b9cadf';ctx.font='14px system-ui';ctx.textAlign='center';
    ctx.fillText('Sin geometría para esta vista y filtro',width/2,height/2);
    return;
  }
  const basis=cameraBasis();
  const raw=p=>[dot(p,basis.right),dot(p,basis.up),dot(p,basis.eye)];
  const coordinates=visible.flatMap(p=>p.solids.flatMap(shape=>shape.points.map(raw)));
  const bounds=(index)=>coordinates.reduce(([min,max],v)=>[Math.min(min,v[index]),Math.max(max,v[index])],[Infinity,-Infinity]);
  const [xl,xh]=bounds(0),[yl,yh]=bounds(1);
  const [cx,cy]=center?raw(center):[(xl+xh)/2,(yl+yh)/2];
  const scale=Math.min((width-48)/Math.max(1,xh-xl),(height-78)/Math.max(1,yh-yl))*zoom;
  const project=p=>{
    const [x,y,d]=raw(p);
    return [width/2+(x-cx)*scale,height/2+13-(y-cy)*scale,d];
  };
  ctx.save();
  ctx.strokeStyle='#36506a5e';ctx.lineWidth=1;
  const extent=mode==='structure'?12:115;
  const step=mode==='structure'?1:5;
  for(let n=-extent;n<=extent;n+=step) {
    const a=project([n,-extent,0]), b=project([n,extent/2,0]);
    const c=project([-extent,n,0]), d=project([extent/3,n,0]);
    ctx.beginPath();ctx.moveTo(...a.slice(0,2));ctx.lineTo(...b.slice(0,2));
    ctx.moveTo(...c.slice(0,2));ctx.lineTo(...d.slice(0,2));ctx.stroke();
  }
  const light=norm([-.4,-.7,1]);
  for(const item of visible) for(const solid of item.solids) {
    const projected=solid.points.map(project);
    for(const face of solid.faces) {
      const [a,b,c]=face.map(i=>solid.points[i]);
      const normal=norm(cross(sub(b,a),sub(c,a)));
      if(dot(normal,basis.eye)<.001) continue;
      const points=face.map(i=>projected[i]);
      screenFaces.push({item,points,depth:points.reduce((sum,p)=>sum+p[2],0)/points.length,
        shade:solid.color,smooth:solid.smooth,light:.61+Math.max(0,dot(light,normal))*.45});
    }
  }
  screenFaces.sort((a,b)=>a.depth-b.depth);
  for(const f of screenFaces) {
    const active=f.item===selected;
    const color=active?'#83fbf0':statusColors[stateOf(f.item)]||f.shade||disciplineColors[f.item.group];
    path(f.points);
    ctx.fillStyle=faceColor(color,f.light);ctx.fill();
    if(!f.smooth || active){
      ctx.strokeStyle=active?'#ccfff9':'#172131a5';ctx.lineWidth=active?1.15:.64;ctx.stroke();
    }
  }
  ctx.restore();
  if (selected?.solids.length && visible.includes(selected)) {
    const [x,y]=project(midpoint(selected));
    if(x>0&&x<width&&y>0&&y<height){
      ctx.font='600 13px system-ui';ctx.textAlign='center';
      const text=selected.id, tw=ctx.measureText(text).width+18;
      const lx=Math.min(width-tw/2-5,Math.max(tw/2+5,x));
      const ly=Math.max(68,y-18);
      ctx.fillStyle='#152b34'; ctx.fillRect(lx-tw/2,ly-17,tw,22);
      ctx.fillStyle='#c6fff8';ctx.fillText(text,lx,ly-2);
    }
  }
}
function midpoint(p) {
  const points=p.solids.flatMap(s=>s.points);
  return [0,1,2].map(i=>points.reduce((sum,v)=>sum+v[i],0)/points.length);
}
function changeView(next) {
  view=next;[yaw,pitch]=directions[next];zoom=1;center=null;
  markView();draw();
}
function markView() {
  document.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.view===view));
}
function setMode(next, update=true) {
  mode=next;
  if(next!=='all') previousMode=next;
  $('all').setAttribute('aria-pressed',next==='all');
  $('sceneLabel').textContent={all:'Conjunto completo',structure:'Solo estructura',mechanical:'Equipos + ductería'}[next];
  $('mode').textContent=previousMode==='structure'?'Ver equipos + ductería':'Ver solo estructura';
  $('near').hidden=next==='structure';
  if(selected&&!groupActive(selected)) {selected=null;renderCard();}
  if ($('group').value && !groupActive({group:Number($('group').value)})) $('group').value='';
  zoom=1;center=null;
  if(update) render();
}
function renderStats() {
  const base=pieces.filter(p=>groupActive(p) && (!$('group').value || p.group===Number($('group').value)));
  const counts={unknown:0,missing:0,working:0,done:0};
  base.forEach(p=>counts[stateOf(p)]++);
  const rate=base.length?Math.round(100*counts.done/base.length):0;
  $('stats').innerHTML=[[`${counts.done}/${base.length} <small>${rate}%</small>`,'Montado'],[counts.missing,'Faltantes'],[counts.working,'En montaje'],[counts.unknown,'Sin verificar']]
    .map(([n,label])=>`<div class="stat"><b>${n}</b>${label}</div>`).join('');
  $('stats').title='Avance por cantidad del inventario piloto en la vista y disciplina activas.';
  const weighted=base.filter(p=>p.group===0 && p.kg>0);
  const total=weighted.reduce((sum,p)=>sum+p.kg,0);
  const installed=weighted.reduce((sum,p)=>sum+(stateOf(p)==='done'?p.kg:0),0);
  $('weight').hidden=!total;
  $('weight').textContent=total?`Ductería con peso informado · ${Math.round(installed).toLocaleString('es-CL')} / ${Math.round(total).toLocaleString('es-CL')} kg montados (${Math.round(installed*100/total)}%) · ${weighted.length}/${base.filter(p=>p.group===0).length} piezas con peso.`:'';
}
function listMatches() {
  const tokens=$('query').value.trim().split(/\s+/).map(normalize).filter(Boolean);
  return pieces.filter(p=>matches(p) && (tokens.length ? tokens.every(t=>searchKeys.get(p.id).includes(t)) : groupActive(p)));
}
function renderList() {
  const items=listMatches();
  $('count').textContent=items.length+` elemento${items.length===1?'':'s'}`;
  $('list').replaceChildren();
  if(!items.length) {
    const p=document.createElement('p');p.className='muted';p.textContent='Sin coincidencias para estos filtros.';
    $('list').append(p);
  }
  const frag=document.createDocumentFragment();
  for(const p of items) {
    const b=document.createElement('button');
    b.type='button';b.setAttribute('aria-pressed',p===selected);
    b.dataset.item=p.id;
    const detail=workspace==='office'&&stateOf(p)==='missing'?' · '+logisticsNames[logistics(p).stage]:'';
    b.innerHTML=`<span>${p.id}<small>${p.name} · ${p.zone||'Ubicación por validar'}${detail}</small></span><span class="dot" title="${statusNames[stateOf(p)]}" style="background:${statusColors[stateOf(p)]||disciplineColors[p.group]}"></span>`;
    frag.append(b);
  }
  $('list').append(frag);
}
function render() {renderStats();renderList();draw();}
function setWorkspace(next) {
  workspace=next;
  $('terrain').setAttribute('aria-pressed',next==='terrain');
  $('office').setAttribute('aria-pressed',next==='office');
  $('controlTitle').textContent=next==='office'?'Gestión de faltantes':'Registro de terreno';
  $('logisticsLabel').hidden=next!=='office';
  $('logisticsFilter').value='';
  $('group').value='';
  $('filter').value=next==='office'?'missing':'';
  selected=null;renderCard();setMode(next==='office'?'all':'mechanical');
}
const cloudHistory=new Map();
function select(p,focus=false) {
  if(!groupActive(p)) setMode(p.group>=2?'structure':'mechanical',false);
  selected=p;
  if(focus && p.solids.length) {
    center=midpoint(p);
    const length=Math.max(...p.solids.flatMap(s=>s.points).map(v=>Math.hypot(...sub(v,center))))*2;
    zoom=mode==='structure'?Math.max(1.45,Math.min(6,9/Math.max(.75,length))):Math.max(1.5,Math.min(13,42/Math.max(.9,length)));
  } else if (focus) {center=null;zoom=1;}
  renderCard();render();
  if(live&&member) loadHistory(p);
}
function drawHistory(p) {
  const list=$('card').querySelector('.hist');
  if(!list||selected!==p) return;
  const events=live?cloudHistory.get(p.id)||[]:record(p).history.slice().reverse();
  list.replaceChildren();
  list.parentElement.querySelector('summary').textContent='Historial de montaje · '+events.length;
  for(const event of events){
    const li=document.createElement('li');
    li.textContent=`${new Date(event.at).toLocaleString('es-CL')} · ${statusNames[event.state]} · ${event.author||'Sin nombre'}${event.note?' · '+event.note:''}`;
    list.append(li);
  }
}
async function loadHistory(p) {
  try {cloudHistory.set(p.id,await bridge.history(p.id));drawHistory(p);}
  catch {if(selected===p) showFeedback('Historial en línea temporalmente no disponible.');}
}
async function photoData(file) {
  if(!file) return null;
  const img=new Image(), url=URL.createObjectURL(file);
  try {
    await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=reject;img.src=url;});
    const scale=Math.min(1,750/Math.max(img.width,img.height)), target=document.createElement('canvas');
    target.width=Math.max(1,Math.round(img.width*scale));target.height=Math.max(1,Math.round(img.height*scale));
    target.getContext('2d').drawImage(img,0,0,target.width,target.height);
    let photo=target.toDataURL('image/jpeg',.66);
    if(photo.length>180000) photo=target.toDataURL('image/jpeg',.40);
    if(photo.length>180000) throw new Error('La foto supera el tamaño permitido.');
    return photo;
  } finally {URL.revokeObjectURL(url);}
}
function renderCard() {
  const card=$('card'), p=selected;
  card.replaceChildren();card.hidden=!p;
  if(!p) return;
  const source=PLANS.find(plan=>plan.id===p.plan);
  const rec=record(p);
  const mgmt=logistics(p);
  const fieldEdit=workspace==='terrain'&&(!live||['terrain','owner'].includes(member?.role));
  const officeEdit=workspace==='office'&&stateOf(p)==='missing'&&(!live||['office','owner'].includes(member?.role));
  const doc=`<a href="planos/${encodeURIComponent(source.file)}" target="_blank" rel="noopener">${source.code} · Rev. ${source.rev}</a>`;
  card.innerHTML=`<h3>${p.id} · ${p.name}</h3>
    <p class="muted">${groups[p.group]} · ${p.solids.length ? p.zone+' (posición esquemática)' : 'Registro de inventario con posición por validar'}</p>
    <dl><dt>Marca</dt><dd>${p.mark}</dd><dt>Cantidad de la marca</dt><dd>${p.qty}</dd>
    ${Object.entries(p.dims).map(([k,v])=>`<dt>${k}</dt><dd>${v}</dd>`).join('')}
    <dt>Peso de plano</dt><dd>${p.kg===null?'Sin valor utilizable':p.kg.toLocaleString('es-CL')+' kg'+(p.group===1&&p.plan==='00038'?' (estimado)':'')}</dd>
    <dt>Fuente</dt><dd>${doc}</dd>
    <dt>Estado en terreno</dt><dd>${statusNames[rec.state]}</dd></dl>
    <p class="muted" id="fieldNote"></p>
    ${fieldEdit?`<form id="update" class="card">
      <div class="quick"><button type="button" class="done" data-state="done" aria-pressed="${rec.state==='done'}">Marcar montado</button><button type="button" class="missing" data-state="missing" aria-pressed="${rec.state==='missing'}">Marcar faltante</button></div>
      <label>Estado en terreno<select name="state">${Object.entries(statusNames).map(([k,v])=>`<option value="${k}" ${k===rec.state?'selected':''}>${v}</option>`).join('')}</select></label>
      <label ${live?'hidden':''}>Nombre o iniciales<input name="author" maxlength="60" autocomplete="off"></label>
      <label>Observación<textarea name="note" maxlength="500"></textarea></label>
      <label>Foto de terreno<input name="photo" type="file" accept="image/*"></label>
      <button class="primary" type="submit">Guardar registro</button>
    </form>`:''}
    ${officeEdit?`<form class="office-card" id="manage">
      <h3>Gestión del faltante</h3>
      <label class="field">Estado de gestión<select name="stage">${Object.entries(logisticsNames).map(([id,label])=>`<option value="${id}">${label}</option>`).join('')}</select></label>
      <label class="field">Responsable o contacto<input name="contact" maxlength="110" placeholder="Bodega o expeditor"></label>
      <label class="field">Folio de solicitud<input name="ticket" maxlength="80"></label>
      <label class="field">Ubicación informada<input name="location" maxlength="160"></label>
      <label class="field">Seguimiento<textarea name="memo" maxlength="500"></textarea></label>
      <button class="primary">Guardar gestión</button>
      <button type="button" id="copyRequest">Copiar solicitud</button>
    </form>`:''}
    <details><summary>Historial · ${rec.history.length}</summary><ol class="hist"></ol></details>`;
  const form=$('update');
  if(form){
    form.elements.author.value=rec.author;
    form.elements.note.value=rec.note;
    form.addEventListener('input',()=>form.dataset.dirty='true');
    form.querySelectorAll('[data-state]').forEach(b=>b.addEventListener('click',()=>{
      form.elements.state.value=b.dataset.state;
      form.requestSubmit();
    }));
  }
  $('fieldNote').textContent=rec.note?(rec.author?rec.author+' · ':'')+rec.note:'';
  if(rec.photo){
    const photo=document.createElement('img');
    photo.className='capture';photo.src=rec.photo;photo.alt='Foto registrada de '+p.id;
    $('fieldNote').after(photo);
    if(form){
      const remove=document.createElement('button');remove.type='button';remove.textContent='Quitar foto al guardar';
      remove.addEventListener('click',()=>{form.dataset.dirty='true';form.dataset.remove='true';photo.remove();remove.remove();});
      photo.after(remove);
    }
  }
  drawHistory(p);
  form?.addEventListener('submit',async e=>{
    e.preventDefault();
    if(form.dataset.saving) return;
    form.dataset.saving='true';
    const controls=[...form.querySelectorAll('button')];controls.forEach(b=>b.disabled=true);
    const author=live?member.email:form.elements.author.value.trim(), note=form.elements.note.value.trim(), state=form.elements.state.value;
    try{
      const photo=(await photoData(form.elements.photo.files[0]))??(form.dataset.remove?'':rec.photo);
      const at=new Date().toISOString();
      const next={...rec,state,author,note,photo,history:[...rec.history,{state,author,note,at}].slice(-50)};
      if(live){
        pending++;showFeedback('Enviando registro · '+p.id);
        try{next.revision=await bridge.saveField(p.id,{state,note,photo},rec.revision||0);}
        finally{pending--;}
        records={...records,[p.id]:next};
      }else{
        const changed={...records,[p.id]:next};
        localStorage.setItem(storeKey,JSON.stringify(changed));records=changed;
      }
      if(selected===p) renderCard();
      if(live) loadHistory(p);
      showFeedback((live?'Confirmado por el servidor':'Guardado en este navegador')+' · '+p.id);
      render();
    }catch(error){
      showFeedback('Registro sin guardar. '+(error.message||'Revisa la conexión.'));
    }finally{delete form.dataset.saving;controls.forEach(b=>b.disabled=false);}
  });
  const management=$('manage');
  if(management){
    for(const k of ['stage','contact','ticket','location','memo']) management.elements[k].value=mgmt[k];
    management.addEventListener('input',()=>management.dataset.dirty='true');
    $('copyRequest').addEventListener('click',async ()=>{
      const m=management.elements;
      const details=Object.entries(p.dims).map(([label,value])=>label+': '+value).join(' · ');
      const text=[
        'Solicitud de ubicación de pieza · Colector de Polvo Acopio Fino',
        'Marca '+p.mark+' · Instancia '+p.id+' · '+p.name,
        'Plano '+source.code+' · Rev. '+source.rev,details,
        p.zone?'Ubicación esquemática: '+p.zone:'',
        rec.note?'Observación de terreno: '+rec.note:'',
        m.location.value?'Ubicación informada: '+m.location.value:'',
        m.ticket.value?'Folio: '+m.ticket.value:'',
        'Favor confirmar disponibilidad y ubicación para coordinar el montaje.'
      ].filter(Boolean).join('\n');
      try{
        await navigator.clipboard.writeText(text);
        showFeedback('Solicitud copiada · '+p.id);
      } catch {
        const copy=document.createElement('textarea');
        copy.readOnly=true;copy.value=text;
        management.append(copy);copy.select();
      }
    });
    management.addEventListener('submit',async e=>{
      e.preventDefault();
      const button=management.querySelector('button');button.disabled=true;
      const values=Object.fromEntries([...new FormData(management)].map(([k,v])=>[k,v.trim()]));
      try{
        if(live) {
          pending++;showFeedback('Enviando gestión · '+p.id);
          try{values.revision=await bridge.saveRequest(p.id,values,mgmt.revision||0);}
          finally{pending--;}
          liveRequests={...liveRequests,[p.id]:values};
        } else {
          const changed={...records,[p.id]:{...record(p),logistics:values}};
          localStorage.setItem(storeKey,JSON.stringify(changed));records=changed;
        }
        if(selected===p) renderCard();
        render();showFeedback((live?'Gestión confirmada por el servidor':'Gestión guardada en este navegador')+' · '+p.id);
      }catch(error){showFeedback('Gestión sin guardar. '+error.message);}
      finally{button.disabled=false;}
    });
  }
}
function exportMissing() {
  const missing=pieces.filter(p=>groupActive(p) && (!$('group').value||p.group===Number($('group').value)) && stateOf(p)==='missing' &&
    (workspace!=='office'||!$('logisticsFilter').value||logistics(p).stage===$('logisticsFilter').value));
  if(!missing.length){showFeedback('No hay faltantes en esta vista para exportar.');return;}
  const rows=[['Instancia','Marca','Descripción','Disciplina','Ubicación esquemática','Plano','Revisión','Peso kg','Observación','Registrado por','Gestión','Responsable','Folio','Ubicación informada','Seguimiento']];
  for(const p of missing){
    const doc=PLANS.find(d=>d.id===p.plan), r=record(p);
    const l=logistics(p);
    rows.push([p.id,p.mark,p.name,groups[p.group],p.zone,doc.code,doc.rev,p.kg??'',r.note,r.author,logisticsNames[l.stage],l.contact,l.ticket,l.location,l.memo]);
  }
  const cell=value=>{
    let s=String(value);
    if(/^\s*[=+\-@]/.test(s)) s="'"+s;
    return '"'+s.replaceAll('"','""')+'"';
  };
  const url=URL.createObjectURL(new Blob(['\ufeff'+rows.map(row=>row.map(cell).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download='faltantes-colector-acopio-fino.csv';a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1500);
  showFeedback('CSV exportado · '+missing.length+' faltantes');
}
function zoomBy(factor) {zoom=Math.min(22,Math.max(.55,zoom*factor));draw();}
function screenPoint(event) {
  const r=canvas.getBoundingClientRect();
  return [event.clientX-r.left,event.clientY-r.top];
}
function resize() {
  const r=canvas.getBoundingClientRect();
  width=r.width;height=r.height;
  const ratio=Math.min(2,devicePixelRatio);
  canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);
  ctx.setTransform(canvas.width/width,0,0,canvas.height/height,0,0);
  draw();
}
const pinchDistance=()=>{const [a,b]=[...pointers.values()];return Math.hypot(a[0]-b[0],a[1]-b[1]);};
canvas.addEventListener('pointerdown',e=>{
  const point=screenPoint(e);
  if(!pointers.size){dragStart=point;moved=false;}
  pointers.set(e.pointerId,point);canvas.setPointerCapture(e.pointerId);
  if(pointers.size>1) moved=true;
});
canvas.addEventListener('pointermove',e=>{
  if(!pointers.has(e.pointerId)) return;
  const point=screenPoint(e), last=pointers.get(e.pointerId);
  const oldDistance=pointers.size===2?pinchDistance():0;
  pointers.set(e.pointerId,point);
  if(oldDistance>0){zoomBy(pinchDistance()/oldDistance);return;}
  if(pointers.size!==1 || (!moved&&Math.hypot(...sub(point,dragStart))<5))return;
  moved=true;
  const [dx,dy]=sub(point,last);
  yaw-=dx*.008;pitch=Math.max(.05,Math.min(1.56,pitch+dy*.008));
  view='';markView();draw();
});
canvas.addEventListener('pointerup',e=>{
  if(pointers.size===1&&!moved){
    const point=screenPoint(e);
    const r=canvas.getBoundingClientRect();
    const px=[point[0]*canvas.width/r.width,point[1]*canvas.height/r.height];
    const face=screenFaces.slice().reverse().find(f=>{
      path(f.points);
      return ctx.isPointInPath(...px);
    });
    if(face?.item.id)select(face.item);
  }
  pointers.delete(e.pointerId);
});
canvas.addEventListener('pointercancel',e=>pointers.delete(e.pointerId));
canvas.addEventListener('wheel',e=>{e.preventDefault();zoomBy(Math.exp(-e.deltaY*.002));},{passive:false});
$('list').addEventListener('click',e=>{const b=e.target.closest('[data-item]');if(b) select(byId.get(b.dataset.item),true);});
$('query').addEventListener('input',renderList);
$('query').addEventListener('keydown',e=>{if(e.key==='Enter'){const first=listMatches()[0];if(first)select(first,true);}});
for(const id of ['group','filter','logisticsFilter']) $(id).addEventListener('change',()=>{zoom=1;center=null;render();});
$('terrain').addEventListener('click',()=>setWorkspace('terrain'));
$('office').addEventListener('click',()=>setWorkspace('office'));
$('mode').addEventListener('click',()=>setMode(previousMode==='structure'?'mechanical':'structure'));
$('all').addEventListener('click',()=>setMode(mode==='all'?previousMode:'all'));
document.querySelectorAll('[data-view]').forEach(b=>b.addEventListener('click',()=>changeView(b.dataset.view)));
$('in').addEventListener('click',()=>zoomBy(1.28));
$('out').addEventListener('click',()=>zoomBy(1/1.28));
$('fit').addEventListener('click',()=>{zoom=1;center=null;draw();});
$('near').addEventListener('click',()=>{
  if(workspace==='terrain') {$('filter').value='';$('group').value='';}
  const targets=meshes.filter(p=>groupActive(p)&&(p.group===1||p.group>=2||p.zone.startsWith('Conexión')));
  const points=targets.flatMap(p=>p.solids.flatMap(s=>s.points));
  const {right,up}=cameraBasis();
  const span=(vertices,axis)=>{
    const values=vertices.map(v=>dot(v,axis));
    return Math.max(...values)-Math.min(...values);
  };
  const scene=visibleMeshes().flatMap(p=>p.solids.flatMap(s=>s.points));
  if(!scene.length){showFeedback('No hay piezas visibles con los filtros activos.');return;}
  const fitFor=vertices=>Math.min(
    (width-58)/Math.max(1,span(vertices,right)),
    (height-98)/Math.max(1,span(vertices,up))
  );
  center=[0,1,2].map(i=>{
    const axis=points.map(p=>p[i]);
    return (Math.max(...axis)+Math.min(...axis))/2;
  });
  zoom=Math.max(1,.92*fitFor(points)/fitFor(scene));
  render();
});
$('find').addEventListener('click',()=>$('query').focus());
$('viewDrawing').addEventListener('click',()=>$('drawing').showModal());
$('csv').addEventListener('click',exportMissing);
for(const [i,name] of groups.entries()) $('group').add(new Option(name,i));
for(const plan of PLANS){
  const a=document.createElement('a');
  a.href='planos/'+encodeURIComponent(plan.file);a.target='_blank';a.rel='noopener';a.textContent=plan.id+' · '+plan.name+' · Rev. '+plan.rev;
  $('plans').append(a);
}
const reference=PLANS.find(p=>p.id==='00038');
$('isoLink').href='planos/'+encodeURIComponent(reference.file);
$('isoPreview').src='planos/isometrica-00038.jpg';
async function connectLive() {
  $('recordLocation').textContent='Los registros de terreno y oficina se guardan en el servidor.';
  $('connection').textContent='Iniciando conexión…';
  function signedOut(message) {
    member=null;records={};liveRequests={};cloudHistory.clear();
    $('logout').hidden=true;$('signInButton').hidden=false;$('office').hidden=true;
    setWorkspace('terrain');$('connection').textContent=message;
  }
  if(!window.COLECTOR_FIREBASE?.projectId){
    signedOut('Servidor pendiente de configurar');$('signInButton').hidden=true;
    return;
  }
  try{
    const {connect}=await import('./firestore-client.mjs?v=2');
    bridge=await connect(window.COLECTOR_FIREBASE,{
      member: current=>{
        if(!current){signedOut('Ingresa para consultar y registrar el avance');return;}
        member=current;
        $('login').close();$('signInButton').hidden=true;$('logout').hidden=false;
        $('office').hidden=current.role==='terrain';
        $('terrain').hidden=current.role==='office';
        setWorkspace(current.role==='terrain'?'terrain':'office');
        $('connection').textContent='Conectando con el registro compartido…';
      },
      data:(type,rows,online)=>{
        if(!member) return;
        const previous=selected?record(selected):null, previousLogistics=selected?logistics(selected):null;
        if(type==='field') records=rows;else liveRequests=rows;
        $('connection').textContent=(online?'Sincronizado en vivo':'Conexión interrumpida · datos en caché')+' · '+member.email;
        if(selected&&!pending&&!$('card').querySelector('form[data-dirty]')&&
          (previous?.revision!==record(selected).revision||previousLogistics?.revision!==logistics(selected).revision)){
          renderCard();loadHistory(selected);
        }
        render();
      },
      denied:message=>{
        signedOut(message);
        $('terrain').hidden=false;
      }
    });
    $('signInButton').addEventListener('click',()=>$('login').showModal());
    $('logout').addEventListener('click',()=>bridge.logout());
    $('resetPassword').addEventListener('click',async ()=>{
      const email=$('signIn').elements.email;
      if(!email.reportValidity()) return;
      try{
        await bridge.reset(email.value.trim());
        $('loginError').textContent='Si el correo está habilitado, recibirás un enlace para definir tu contraseña.';
      }catch{$('loginError').textContent='No se pudo iniciar el proceso. Intenta de nuevo más tarde.';}
    });
    $('signIn').addEventListener('submit',async e=>{
      e.preventDefault();const form=e.currentTarget;
      const button=form.querySelector('button');button.disabled=true;
      $('loginError').textContent='';
      try {await bridge.login(form.elements.email.value.trim(),form.elements.password.value);form.reset();}
      catch { $('loginError').textContent='No fue posible ingresar. Comprueba el correo y la contraseña.'; }
      finally{button.disabled=false;}
    });
  }catch{
    signedOut('Sin conexión al servidor de montaje');$('signInButton').hidden=true;
  }
}
new ResizeObserver(resize).observe(canvas);
setMode('mechanical');
if(live) connectLive();
