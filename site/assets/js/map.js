/* 歷史疆界地圖 — Leaflet, 無底圖, 快照交叉淡變 */
(function(){
'use strict';

let MI=null, OV=null;
let map, rendererA, rendererB, layerA=null, layerB=null, activePane='A';
const cache={};             // filename -> geojson
let snapIdx=8;              // current snapshot index
let snapLoadSeq=0;          // guard against out-of-order async snapshot loads
let pendingLoads=0;         // keep loading indicator stable during rapid switching
let playing=false, playTimer=null, speed=1000;
const overlays={migrations:false,trade:false,tech:false,climate:false};
let overlayGroup=null;

// muted earth palette for polity fill (categorical by name hash)
const PAL=['#b98a5e','#8f9e6a','#a9713f','#6f8f86','#b0913a','#9a6b6b','#7f8fa6','#c39a4a','#5f8a7d','#a87a5a','#8a7fa0','#7d9a68'];
function hash(s){let h=0;for(let i=0;i<s.length;i++){h=(h*31+s.charCodeAt(i))>>>0;}return h;}
function cleanName(v){
  if(v==null) return null;
  const s=String(v).trim();
  return s?s:null;
}
function fillFor(name){
  name=cleanName(name);
  if(!name) return '#3a4b47';           // unclaimed / uninhabited
  return PAL[hash(name)%PAL.length];
}
function zhName(name){
  name=cleanName(name);
  if(!name) return null;
  return (MI.nameZh[name])||name;
}

function styleFeat(f){
  const n=cleanName(f.properties&&f.properties.NAME);
  return {color:'#0e1b1a', weight:0.5, fillColor:fillFor(n), fillOpacity:n?0.82:0.35};
}

function relText(props){
  const name=cleanName(props&&props.NAME);
  const s=cleanName(props&&props.SUBJECTO), pf=cleanName(props&&props.PARTOF);
  const parts=[];
  if(s && s!==name) parts.push('宗主：'+(MI.nameZh[s]||s));
  if(pf && pf!==s && pf!==name) parts.push('所屬：'+(MI.nameZh[pf]||pf));
  return parts.join('　');
}
function polityInfo(name,props){
  name=cleanName(name);
  if(!name){
    return {zh:'未命名地帶',en:null,desc:relText(props)||'此範圍在本快照無明確政治歸屬（多為部族、無主或資料未標）。',muted:true};
  }
  const zh=MI.nameZh[name]||name;
  const en=(MI.nameZh[name]&&MI.nameZh[name]!==name)?name:null;
  const desc=(MI.polityInfo&&MI.polityInfo[name])||relText(props)||'';
  return {zh,en,desc,muted:false};
}

function bindFeat(feature, layer){
  const n=cleanName(feature.properties&&feature.properties.NAME);
  const props=feature.properties;
  const show=e=>showLabel(e,n,props);
  layer.on('mouseover',e=>{ show(e); layer.setStyle&&layer.setStyle({weight:1.6,color:'#f2f6ef'}); });
  layer.on('mousemove',show);               // re-assert while moving inside a feature (fixes intermittent label)
  layer.on('mouseout',()=>{ hideLabel(); layer.setStyle&&layer.setStyle({weight:0.5,color:'#0e1b1a'}); });
  layer.on('click',e=>openPolityPopup(e,n,props));   // tap / click → pinned card with wiki link
}

function wikiRuleMatches(rule, year, props){
  if(rule.from!==undefined && year<rule.from) return false;
  if(rule.to!==undefined && year>rule.to) return false;
  if(rule.subjecto){
    const s=cleanName(props&&props.SUBJECTO);
    if(s!==rule.subjecto) return false;
  }
  if(rule.partof){
    const p=cleanName(props&&props.PARTOF);
    if(p!==rule.partof) return false;
  }
  return true;
}
function wikiEntryFor(name,zh,props,muted){
  name=cleanName(name);
  if(!name||muted) return null;
  const year=MI.snapshots[snapIdx].year;
  const rules=MI.wikiRules&&MI.wikiRules[name];
  if(Array.isArray(rules)){
    for(const rule of rules){ if(wikiRuleMatches(rule,year,props)) return rule; }
  }
  const direct=MI.wikiLinks&&(MI.wikiLinks[name]||MI.wikiLinks[zh]);
  if(direct) return direct;
  // Backward compatibility for older curated Chinese title table.
  const legacy=MI.wikiTitle&&(MI.wikiTitle[zh]||MI.wikiTitle[name]);
  if(legacy) return {lang:'zh',title:String(legacy)};
  return null;
}
function mapWiki(name,zh,muted,props){
  return wikiURL(wikiEntryFor(name,zh,props,muted));
}
function openPolityPopup(e,name,props){
  const info=polityInfo(name,props);
  const wentry=wikiEntryFor(name,info.zh,props,info.muted);
  const content=el('div',{class:'mpop'},
    el('b',{text:info.zh}),
    info.en?el('span',{class:'en',text:info.en}):null,
    info.desc?el('p',{text:info.desc}):el('p',{class:'muted',text:'此範圍在本快照無明確政治歸屬。'}),
    wentry?wikiAnchor(wentry,'維基百科 ↗'):null
  );
  L.popup({className:'mpop-wrap',maxWidth:260,autoPan:true}).setLatLng(e.latlng).setContent(content).openOn(map);
}

/* floating label */
const mlabel=document.getElementById('mlabel');
let popupOpen=false;   // when the click card is open, suppress the dark hover label
function showLabel(e,name,props){
  if(popupOpen){ mlabel.classList.remove('on'); return; }
  const info=polityInfo(name,props);
  mlabel.replaceChildren(
    el('span',{class:'nm',text:info.zh}),
    info.en?el('span',{class:'en',text:info.en}):null,
    info.desc?el('span',{class:'desc',text:info.desc}):null
  );
  mlabel.classList.toggle('muted',info.muted);
  moveLabel(e); mlabel.classList.add('on');
}
function moveLabel(e){
  const pt=map.latLngToContainerPoint(e.latlng);
  const wrap=document.querySelector('.map-wrap').getBoundingClientRect();
  const mrect=document.getElementById('map').getBoundingClientRect();
  mlabel.style.left=(pt.x)+'px';
  mlabel.style.top=(pt.y + (mrect.top-wrap.top))+'px';
}
function hideLabel(){ mlabel.classList.remove('on'); }

/* ---- snapshot loading + crossfade ---- */
function setLoading(on){ document.getElementById('loading').classList.toggle('on',on); }

async function getSnap(file){
  if(cache[file]) return cache[file];
  pendingLoads++; setLoading(true);
  try{ const g=await loadJSON('assets/geojson/'+file); cache[file]=g; return g; }
  finally{ pendingLoads=Math.max(0,pendingLoads-1); if(!pendingLoads) setLoading(false); }
}

async function showSnapshot(i, animate){
  const seq=++snapLoadSeq;
  i=clamp(i,0,MI.snapshots.length-1);
  snapIdx=i;
  const snap=MI.snapshots[i];
  const gj=await getSnap(snap.file);
  if(seq!==snapLoadSeq) return;
  // render into the inactive pane
  const useB=(activePane==='A');
  const renderer=useB?rendererB:rendererA;
  const paneName=useB?'snapB':'snapA';
  const newLayer=L.geoJSON(gj,{renderer, pane:paneName, style:styleFeat, onEachFeature:bindFeat});
  newLayer.addTo(map);
  const newPaneEl=map.getPane(paneName);
  const oldPaneEl=map.getPane(useB?'snapA':'snapB');
  // crossfade
  newPaneEl.style.opacity = animate?0:1;
  if(animate){
    // force reflow then fade
    void newPaneEl.offsetWidth;
    newPaneEl.style.opacity=1;
    oldPaneEl.style.opacity=0;
  }
  const oldLayer=useB?layerA:layerB;
  const finalize=()=>{ if(oldLayer){ map.removeLayer(oldLayer); } };
  if(animate) setTimeout(finalize, 460); else finalize();
  if(useB){ layerB=newLayer; } else { layerA=newLayer; }
  activePane=useB?'B':'A';
  // keep the pane holding the live layer on top so canvas hit-testing (hover) lands on real content
  map.getPane('snapA').style.zIndex=(activePane==='A')?201:200;
  map.getPane('snapB').style.zIndex=(activePane==='B')?201:200;
  updateEra(snap, gj);
  updateOverlays();
  syncSlider();
}

function countNamed(gj){
  let c=0; gj.features.forEach(f=>{ if(cleanName(f.properties&&f.properties.NAME)) c++; }); return c;
}
function updateEra(snap, gj){
  document.getElementById('eraYr').textContent=fmtYearLong(snap.year);
  document.getElementById('eraLab').textContent=snap.label||'—';
  document.getElementById('eraNote').textContent=snap.note||'';
  document.getElementById('eraCnt').textContent='此快照約 '+countNamed(gj)+' 個具名政體 · 資料：historical-basemaps';
  document.getElementById('yearbig').textContent=(snap.year<0?'前':'')+nfAbs(snap.year);
}
const nfabs=new Intl.NumberFormat('zh-Hant');
function nfAbs(y){ return nfabs.format(Math.abs(y)); }

/* ---- overlays ---- */
function ll(path){ return path.map(p=>[p[1],p[0]]); }  // [lng,lat]->[lat,lng]
function activeAt(o, year){
  if(o.t0!==undefined) return year>=o.t0-1 && year<=o.t1+1;
  if(o.year!==undefined) return Math.abs(year-o.year) <= yearWindow(year);
  return true;
}
function yearWindow(year){ return 400; }

function updateOverlays(){
  if(overlayGroup){ map.removeLayer(overlayGroup); overlayGroup=null; }
  overlayGroup=L.layerGroup();
  const year=MI.snapshots[snapIdx].year;
  if(overlays.migrations) OV.migrations.forEach(m=>{
    if(!activeAt(m,year))return;
    L.polyline(ll(m.path),{color:m.color,weight:2.5,opacity:.8,dashArray:'2,6',lineCap:'round'})
      .bindTooltip(m.name+'（'+fmtYear(m.t0)+'–'+fmtYear(m.t1)+'）',{sticky:true,className:'ov-tip'}).addTo(overlayGroup);
    endDot(m.path[m.path.length-1],m.color).addTo(overlayGroup);
  });
  if(overlays.trade) OV.trade.forEach(t=>{
    if(!activeAt(t,year))return;
    L.polyline(ll(t.path),{color:t.color,weight:2.5,opacity:.85,lineCap:'round'})
      .bindTooltip(t.name,{sticky:true,className:'ov-tip'}).addTo(overlayGroup);
  });
  if(overlays.tech) OV.tech.forEach(t=>{
    if(year<t.year-1)return;
    L.circleMarker([t.from[1],t.from[0]],{radius:6,color:'#fff',weight:1,fillColor:t.color,fillOpacity:.9})
      .bindTooltip(t.name+'（'+fmtYear(t.year)+'起）',{className:'ov-tip'}).addTo(overlayGroup);
  });
  if(overlays.climate) OV.climate.forEach(c=>{
    if(Math.abs(year-c.year)>300)return;
    L.circleMarker([c.at[1],c.at[0]],{radius:8,color:c.color,weight:2,fillColor:c.color,fillOpacity:.28})
      .bindTooltip(c.name+'（'+fmtYear(c.year)+'）',{className:'ov-tip'}).addTo(overlayGroup);
  });
  overlayGroup.addTo(map);
}
function endDot(p,color){ return L.circleMarker([p[1],p[0]],{radius:4,color:'#fff',weight:1,fillColor:color,fillOpacity:1}); }

/* ---- slider / ticks ---- */
function syncSlider(){ document.getElementById('slider').value=snapIdx; }
function buildTicks(){
  const box=document.getElementById('ticks');
  const n=MI.snapshots.length;
  const majors=new Set([-3000,-1000,0,500,1000,1500,1800,2000]);
  MI.snapshots.forEach((s,i)=>{
    const tk=document.createElement('div');
    const major=majors.has(s.year)||i===0||i===n-1;
    tk.className='tk'+(major?' major':'');
    tk.style.left=(i/(n-1)*100)+'%';
    if(major){ const sp=document.createElement('span'); sp.textContent=fmtYear(s.year); tk.appendChild(sp); }
    box.appendChild(tk);
  });
}

/* ---- play ---- */
function togglePlay(){
  playing=!playing;
  document.getElementById('play').classList.toggle('on',playing);
  document.getElementById('play').textContent=playing?'❚❚':'▶';
  if(playing) step();
  else clearTimeout(playTimer);
}
function step(){
  if(!playing) return;
  let nx=snapIdx+1;
  if(nx>=MI.snapshots.length){ nx=0; }
  showSnapshot(nx,true).then(()=>{
    playTimer=setTimeout(step, speed);
  });
}

/* ---- init ---- */
function initMap(){
  map=L.map('map',{
    preferCanvas:true, worldCopyJump:false, zoomControl:true,
    minZoom:1, maxZoom:6, maxBoundsViscosity:.7, attributionControl:false,
  });
  map.setView([26,30],2);
  map.setMaxBounds([[-85,-200],[85,200]]);
  // create panes for crossfade
  ['snapA','snapB'].forEach((p,i)=>{
    map.createPane(p); const el=map.getPane(p);
    el.style.transition='opacity .45s ease'; el.style.zIndex=200+i; el.style.opacity=1;
  });
  rendererA=L.canvas({pane:'snapA',padding:.5});
  rendererB=L.canvas({pane:'snapB',padding:.5});
  map.on('popupopen',()=>{ popupOpen=true; hideLabel(); });
  map.on('popupclose',()=>{ popupOpen=false; });
}

function wireControls(){
  const slider=document.getElementById('slider');
  slider.max=MI.snapshots.length-1;
  slider.addEventListener('input',()=>{
    if(playing) togglePlay();
    showSnapshot(+slider.value,false);
  });
  document.getElementById('prev').onclick=()=>{ if(playing)togglePlay(); showSnapshot(snapIdx-1,true); };
  document.getElementById('next').onclick=()=>{ if(playing)togglePlay(); showSnapshot(snapIdx+1,true); };
  document.getElementById('play').onclick=togglePlay;
  document.getElementById('speed').onchange=e=>{ speed=+e.target.value; };
  document.querySelectorAll('.chip[data-l]').forEach(b=>{
    b.onclick=()=>{ const k=b.dataset.l; overlays[k]=!overlays[k]; b.classList.toggle('on',overlays[k]); updateOverlays(); };
  });
  // era-card collapse
  const card=document.getElementById('eraCard');
  document.getElementById('eraClp').onclick=()=>{
    const c=card.classList.toggle('collapsed');
    document.getElementById('eraClp').textContent=c?'▸':'▾';
  };
  if(window.innerWidth<=640){ card.classList.add('collapsed'); document.getElementById('eraClp').textContent='▸'; }
  document.getElementById('disc').textContent=MI.meta.note;
  window.addEventListener('keydown',e=>{
    if(e.key==='ArrowRight'){ if(playing)togglePlay(); showSnapshot(snapIdx+1,true); }
    if(e.key==='ArrowLeft'){ if(playing)togglePlay(); showSnapshot(snapIdx-1,true); }
    if(e.key===' '){ e.preventDefault(); togglePlay(); }
  });
}

Promise.all([loadJSON('data/map_index.json'),loadJSON('data/overlays.json')]).then(([mi,ov])=>{
  MI=mi; OV=ov;
  initMap(); buildTicks(); wireControls();
  // default snapshot: -1000 (鐵器初起) index
  const def=MI.snapshots.findIndex(s=>s.year===-1000);
  showSnapshot(def>=0?def:8,false);
}).catch(e=>{
  document.getElementById('map').replaceChildren(el('div',{style:{padding:'30px',color:'#f2f6ef',fontFamily:'var(--font-mono)',whiteSpace:'pre-line'},text:'地圖資料載入失敗：'+e.message+'\n\n請用本機伺服器開啟（例如 python3 -m http.server），直接雙擊 file:// 會因瀏覽器限制而無法讀取資料。'}));
});


})();
