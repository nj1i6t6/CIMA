buildNav('timeline');

const REGION_H=84, LEVELS=3, DEEP_H=118, AXIS_H=34, EPOCH_H=18, PAD_TOP=AXIS_H+EPOCH_H;
const SEAM_YEAR=-10000, MIN_YEAR=-7000000, MAX_YEAR=2026;
const DEEP_FRAC=0.30; // deep segment share of base width
// 非線性歷史軸：越近代、每年分到的寬度越多，但早期段也給足空間避免擠壓
const HIST_ANCHORS=[[-10000,0],[-6000,.07],[-4000,.13],[-3000,.17],[-2000,.23],[-1000,.29],
  [-500,.34],[0,.39],[250,.44],[500,.49],[750,.53],[1000,.58],[1250,.63],[1500,.70],
  [1650,.76],[1800,.84],[1900,.91],[2026,1]];
function histFrac(y){
  const A=HIST_ANCHORS;
  if(y<=A[0][0]) return 0; if(y>=A[A.length-1][0]) return 1;
  for(let i=0;i<A.length-1;i++){ if(y<=A[i+1][0]){
    const [y0,f0]=A[i],[y1,f1]=A[i+1]; return f0+(f1-f0)*(y-y0)/(y1-y0); } }
  return 1;
}
function yearOfHistFrac(f){
  const A=HIST_ANCHORS;
  if(f<=0) return A[0][0]; if(f>=1) return A[A.length-1][0];
  for(let i=0;i<A.length-1;i++){ if(f<=A[i+1][1]){
    const [y0,f0]=A[i],[y1,f1]=A[i+1]; return y0+(y1-y0)*(f-f0)/(f1-f0); } }
  return A[A.length-1][0];
}
const state={zoom:1, offset:0, baseW:1600, viewW:1000, ov:{events:true,markers:true,deeptime:true,epochs:true}};
let CIV=null, laneOrder=[];

/* piecewise time -> u in [0,1] */
function u_of_year(y){
  if(y<=SEAM_YEAR){
    const A0=Math.abs(MIN_YEAR), A1=Math.abs(SEAM_YEAR);
    const a=Math.max(A1,Math.abs(y));
    const f=(Math.log10(A0)-Math.log10(a))/(Math.log10(A0)-Math.log10(A1));
    return f*DEEP_FRAC;
  }
  return DEEP_FRAC + (1-DEEP_FRAC)*histFrac(y);
}
function year_of_u(u){
  if(u<=DEEP_FRAC){
    const A0=Math.abs(MIN_YEAR), A1=Math.abs(SEAM_YEAR);
    const f=u/DEEP_FRAC;
    const loga=Math.log10(A0)-f*(Math.log10(A0)-Math.log10(A1));
    return -Math.pow(10,loga);
  }
  return yearOfHistFrac((u-DEEP_FRAC)/(1-DEEP_FRAC));
}
const Wc=()=>state.baseW*state.zoom;
const x_of_year=y=>u_of_year(y)*Wc();
const year_of_x=x=>year_of_u(x/Wc());

function clampOffset(){
  const max=Math.max(0,Wc()-state.viewW);
  state.offset=clamp(state.offset,0,max);
}

/* ------- build static structures ------- */
function stageHeight(){ return PAD_TOP + DEEP_H + laneOrder.length*REGION_H + 20; }

function render(){
  clampOffset();
  const stage=document.getElementById('tlStage');
  stage.style.transform='translateX('+(-state.offset)+'px)';
  stage.style.width=Wc()+'px';
  stage.style.height=stageHeight()+'px';
  document.getElementById('tlScroll').style.height=stageHeight()+'px';
  layoutAxis();
  layoutSeam();
  layoutEpochs();
  layoutDeep();
  layoutMarkers();
  layoutEvents();
  positionBars();
  updateReadout();
}

/* axis ticks: adaptive nice steps based on visible span */
function niceTicks(y0,y1){
  const span=y1-y0;
  const steps=[10,20,50,100,200,500,1000,2000,5000,10000,20000,50000,100000,200000,500000,1000000,2000000];
  let step=steps[steps.length-1];
  for(const s of steps){ if(span/s<=14){ step=s; break; } }
  const ticks=[]; let t=Math.ceil(y0/step)*step;
  for(;t<=y1;t+=step) ticks.push(t);
  return ticks;
}
function layoutAxis(){
  const stage=document.getElementById('tlStage');
  let ax=stage.querySelector('.tl-axis');
  if(!ax){ ax=el('div',{class:'tl-axis'}); ax.style.width='100%'; stage.appendChild(ax); }
  const y0=year_of_x(state.offset), y1=year_of_x(state.offset+state.viewW);
  ax.innerHTML='';
  const MINPX=(innerWidth<=640?66:52);   // minimum gap between axis labels
  // collect candidate ticks (history + deep) with screen x, then thin by spacing
  const cand=[];
  niceTicks(Math.max(y0,SEAM_YEAR), Math.min(y1,MAX_YEAR)).forEach(y=>cand.push({y,lab:fmtYear(Math.round(y))}));
  [-7000000,-3000000,-1000000,-300000,-100000,-30000,-12000].forEach(y=>{
    if(y>=y0&&y<=y1){ cand.push({y,lab:Math.abs(y)>=10000?(Math.abs(y)/10000)+'萬年前':fmtYear(y)}); }
  });
  cand.forEach(c=>c.sx=x_of_year(c.y)-state.offset);   // screen x
  cand.sort((a,b)=>a.sx-b.sx);
  let lastX=-1e9;
  cand.forEach(c=>{
    const t=el('div',{class:'t'}); t.style.left=x_of_year(c.y)+'px';
    if(c.sx-lastX>=MINPX){ t.append(el('i'), el('span',{text:c.lab})); lastX=c.sx; }
    else { t.append(el('i')); }   // keep the tick line, drop the crowded label
    ax.appendChild(t);
  });
}
function layoutSeam(){
  const stage=document.getElementById('tlStage');
  let s=stage.querySelector('.tl-seam');
  if(!s){ s=el('div',{class:'tl-seam'},el('span',{},'← 深時間（對數）｜歷史（線性）→')); stage.appendChild(s); }
  s.style.left=x_of_year(SEAM_YEAR)+'px';
  s.style.height=stageHeight()+'px';
}
function layoutEpochs(){
  const stage=document.getElementById('tlStage');
  let box=stage.querySelector('.epbox');
  if(!box){ box=el('div',{class:'epbox'}); stage.appendChild(box); }
  box.innerHTML=''; box.style.display=state.ov.epochs?'block':'none';
  if(!state.ov.epochs) return;
  CIV.epochs.forEach(e=>{
    const x0=x_of_year(e.start), x1=x_of_year(e.end);
    const d=el('div',{class:'tl-epoch'},el('span',{text:e.name}));
    d.style.left=x0+'px'; d.style.width=(x1-x0)+'px';
    box.appendChild(d);
  });
}
function layoutDeep(){
  const stage=document.getElementById('tlStage');
  let box=stage.querySelector('.deepbox');
  if(!box){ box=el('div',{class:'deepbox'}); box.style.position='absolute';
    box.style.top=PAD_TOP+'px'; box.style.left='0'; box.style.height=DEEP_H+'px'; stage.appendChild(box); }
  box.innerHTML=''; box.style.display=state.ov.deeptime?'block':'none';
  if(!state.ov.deeptime) return;
  const rows=[6,42,78], LBLW=88, GAP=6;
  const rowRight=[-1e9,-1e9,-1e9];
  // compute x and sort left→right
  const arr=CIV.deeptime.map(d=>({d,x:x_of_year(2000-d.ya)})).sort((a,b)=>a.x-b.x);
  arr.forEach(({d,x})=>{
    const ev=el('div',{class:'dtev'});
    ev.style.left=x+'px';
    // choose a row whose last label ends before x (avoid overlap); else hide label
    let r=-1;
    for(let i=0;i<rows.length;i++){ if(x-rowRight[i]>=GAP){ r=i; break; } }
    const dot=el('div',{class:'dot'}); dot.style.top=(DEEP_H-4)+'px';
    ev.appendChild(dot);
    if(r>=0){
      rowRight[r]=x+LBLW;
      const top=rows[r];
      const stem=el('div',{class:'stem'});
      stem.style.top=(top+14)+'px'; stem.style.height=(DEEP_H-(top+14))+'px';
      const lab=el('div',{class:'lab'}); lab.style.top=top+'px';
      lab.append(el('span',{text:d.t}), el('span',{class:'yr',text:fmtYa(d.ya).replace('距今約 ','')}));
      ev.append(stem,lab);
    } else {
      const stem=el('div',{class:'stem'}); stem.style.top='96px'; stem.style.height=(DEEP_H-96)+'px'; ev.appendChild(stem);
    }
    ev.addEventListener('click',e=>{e.stopPropagation();openPop({kick:'深時間 · '+deepKind(d.k),name:d.t,yr:fmtYa(d.ya),body:d.d,tags:[],wiki:false},e);});
    box.appendChild(ev);
  });
}
function deepKind(k){return ({split:'譜系分化',hominin:'人族',tech:'技術',sapiens:'智人',culture:'文化',migration:'遷徙',climate:'氣候'})[k]||k;}

function layoutMarkers(){
  const stage=document.getElementById('tlStage');
  let box=stage.querySelector('.mkbox');
  if(!box){ box=el('div',{class:'mkbox'}); box.style.position='absolute'; box.style.inset='0'; box.style.zIndex=9; stage.appendChild(box); }
  box.innerHTML=''; box.style.display=state.ov.markers?'block':'none';
  if(!state.ov.markers) return;
  const H=stageHeight();
  // Marker labels are placed inside the deep-time band instead of the first history lane,
  // so climate / turning-point labels no longer collide with West Asia–Mesopotamia bars.
  const rows=[7,25,43,61,79,97], LBLW=112, GAP=8;
  const rowRight=new Array(rows.length).fill(-1e9);
  CIV.markers.slice().sort((a,b)=>x_of_year(a.y)-x_of_year(b.y)).forEach((m,i)=>{
    const x=x_of_year(m.y);
    const cls=({climate:'clim',tech:'tech',idea:'idea',collapse:'',migration:''})[m.k]||'';
    const d=el('div',{class:'dmark '+cls});
    d.style.left=x+'px'; d.style.top=(PAD_TOP)+'px'; d.style.height=(H-PAD_TOP)+'px';
    let r=0;
    while(r<rows.length-1 && x-rowRight[r]<GAP) r++;
    rowRight[r]=x+LBLW;
    const bt=rows[r];
    const line=el('i'); line.style.height=(H-PAD_TOP)+'px';
    const label=el('b',{text:m.t}); label.style.top=bt+'px';
    d.append(line,label);
    d.style.pointerEvents='auto'; d.style.cursor='pointer';
    label.addEventListener('click',e=>{e.stopPropagation();openPop({kick:'轉折 · '+m.k,name:m.t,yr:fmtYearLong(m.y),body:m.d,tags:[],wiki:false},e);});
    box.appendChild(d);
  });
}

/* big events layer — diamonds at the bottom of each region lane */
function layoutEvents(){
  const stage=document.getElementById('tlStage');
  let box=stage.querySelector('.evbox');
  if(!box){ box=el('div',{class:'evbox'}); box.style.position='absolute';
    box.style.top=(PAD_TOP+DEEP_H)+'px'; box.style.left='0'; box.style.right='0'; stage.appendChild(box); }
  box.innerHTML=''; box.style.display=state.ov.events?'block':'none';
  if(!state.ov.events||!CIV.events) return;
  const laneIndex={}; laneOrder.forEach((r,i)=>laneIndex[r.id]=i);
  const y0=year_of_x(state.offset)-1, y1=year_of_x(state.offset+state.viewW)+1;
  const MINGAP=13, SUBROWS=4, SUB_DY=7, BASE=REGION_H-29;
  // group visible events by lane
  const byLane={};
  CIV.events.forEach(ev=>{
    const li=laneIndex[ev.r]; if(li==null) return;
    if(ev.y<y0||ev.y>y1) return;
    (byLane[li]=byLane[li]||[]).push(ev);
  });
  Object.keys(byLane).forEach(li=>{
    const evs=byLane[li].slice().sort((a,b)=>a.y-b.y);
    const rowLastX=new Array(SUBROWS).fill(-1e9);   // last placed x per sub-row
    evs.forEach(ev=>{
      const x=x_of_year(ev.y);
      let r=0; // pick first sub-row far enough from its last placed mark
      while(r<SUBROWS-1 && x-rowLastX[r]<MINGAP) r++;
      rowLastX[r]=x;
      const m=el('div',{class:'evmark k-'+ev.k});
      m.style.left=x+'px';
      m.style.top=(li*REGION_H + BASE + r*SUB_DY)+'px';
      m.addEventListener('mouseenter',e=>showEvTip(e,ev));
      m.addEventListener('mousemove',moveEvTip);
      m.addEventListener('mouseleave',hideEvTip);
      m.addEventListener('click', e=>{ e.stopPropagation(); openPop({
        kick:regionName(ev.r)+' · '+(CIV.eventKinds[ev.k]||ev.k),
        name:ev.t, yr:fmtYearLong(ev.y), body:ev.d, tags:[CIV.eventKinds[ev.k]||ev.k], wiki:(ev.w||ev.wiki||ev.t)},e);
      });
      box.appendChild(m);
    });
  });
}
let popOpen=false;   // when the click card is open, suppress the dark hover tip
const _evtip=()=>document.getElementById('evtip');
function showEvTip(e,ev){
  const t=_evtip();
  if(popOpen){ t.classList.remove('on'); return; }
  t.replaceChildren(el('b',{text:ev.t}), el('span',{class:'yr',text:fmtYearLong(ev.y)+' · '+regionName(ev.r)}));
  moveEvTip(e); t.classList.add('on');
}
function moveEvTip(e){ const t=_evtip(); if(popOpen){ t.classList.remove('on'); return; } let x=e.clientX+14,y=e.clientY+14;
  if(x+250>innerWidth)x=e.clientX-250; t.style.left=x+'px'; t.style.top=y+'px'; }
function hideEvTip(){ _evtip().classList.remove('on'); }
let BARS=[];
function buildLanes(){
  const stage=document.getElementById('tlStage');
  const laneWrap=el('div',{class:'lanewrap'}); laneWrap.style.position='absolute';
  laneWrap.style.top=(PAD_TOP+DEEP_H)+'px'; laneWrap.style.left='0'; laneWrap.style.right='0';
  laneOrder.forEach((r,idx)=>{
    const lane=el('div',{class:'tl-lane'+(idx%2?' alt':'')});
    lane.style.top=(idx*REGION_H)+'px'; lane.style.height=REGION_H+'px'; lane.style.width='100%';
    lane.dataset.r=r.id;
    laneWrap.appendChild(lane);
  });
  stage.appendChild(laneWrap);
  // bars
  const laneIndex={}; laneOrder.forEach((r,i)=>laneIndex[r.id]=i);
  CIV.polities.forEach(p=>{
    const li=laneIndex[p.r]; if(li==null) return;
    const bar=el('div',{class:'bar'}, el('span',{},p.t), el('span',{class:'fade'}));
    const col=(laneOrder.find(r=>r.id===p.r)||{}).color||'#888';
    bar.style.background=col;
    bar.title=p.t;
    bar.addEventListener('click',e=>{
      e.stopPropagation();
      document.querySelectorAll('.bar.open').forEach(b=>b.classList.remove('open'));
      bar.classList.add('open');
      openPop({kick:regionName(p.r),name:p.t,yr:fmtRange(p.s,p.e),body:p.d,
        tags:[evLabel(p.ev),'延續約 '+Math.abs(p.e-p.s)+' 年'], wiki:p.t},e);
    });
    laneWrap.appendChild(bar);
    BARS.push({el:bar,p,li});
  });
}
function regionName(id){const r=laneOrder.find(r=>r.id===id);return r?r.name:id;}
function evLabel(ev){return ({written:'文獻充分',partial:'部分文獻',archaeology:'考古為主',modern:'現代'})[ev]||ev;}

function positionBars(){
  BARS.forEach(({el,p,li})=>{
    const x0=x_of_year(p.s), x1=x_of_year(p.e);
    let w=Math.max(3,x1-x0);
    el.style.left=x0+'px'; el.style.width=w+'px';
    el.style.top=(li*REGION_H + 7 + (p.l||0)*14)+'px';   // 依地域車道定位
    el.style.display=(x1<state.offset-40||x0>state.offset+state.viewW+40)?'none':'block';
    el.querySelector('span').style.opacity=w<28?0:1;
  });
}

/* labels column (fixed vertical) */
function buildLabels(){
  const box=document.getElementById('tlLabels');
  box.style.height=stageHeight()+'px';
  const deep=el('div',{class:'lab deep'},el('b',{},'深時間'),el('span',{style:{fontSize:'10px',color:'var(--muted)'}},'人族→農業'));
  deep.style.top=PAD_TOP+'px'; deep.style.height=DEEP_H+'px'; box.appendChild(deep);
  laneOrder.forEach((r,idx)=>{
    const l=el('div',{class:'lab'},
      el('span',{class:'dot',style:{background:r.color}}),
      el('b',{},r.name));
    l.style.top=(PAD_TOP+DEEP_H+idx*REGION_H)+'px'; l.style.height=REGION_H+'px';
    box.appendChild(l);
  });
}

function updateReadout(){
  const y0=Math.round(year_of_x(state.offset)), y1=Math.round(year_of_x(state.offset+state.viewW));
  document.getElementById('posread').textContent=fmtYear(y0)+' — '+fmtYear(y1);
}

/* ------- interaction ------- */
function setZoomAround(newZoom,px){
  newZoom=clamp(newZoom,1,140);
  const yearAt=year_of_x(state.offset+px);
  state.zoom=newZoom;
  state.offset=x_of_year(yearAt)-px;
  render();
}
function measure(){
  const sc=document.getElementById('tlScroll');
  state.viewW=sc.clientWidth;
}

function initInteract(){
  const sc=document.getElementById('tlScroll');
  let down=false,dragging=false,lastX=0,startX=0,pid=null;
  const TH=4; // px threshold before it counts as a drag
  sc.addEventListener('pointerdown',e=>{
    down=true;dragging=false;lastX=e.clientX;startX=e.clientX;pid=e.pointerId;
  });
  sc.addEventListener('pointermove',e=>{
    if(!down)return;
    if(!dragging){
      if(Math.abs(e.clientX-startX)<TH) return;   // not a drag yet — let clicks through
      dragging=true; sc.classList.add('drag'); closePop();
      try{sc.setPointerCapture(pid);}catch(_){}
    }
    const dx=e.clientX-lastX; lastX=e.clientX;
    state.offset=clamp(state.offset-dx,0,Math.max(0,Wc()-state.viewW));
    document.getElementById('tlStage').style.transform='translateX('+(-state.offset)+'px)';
    layoutAxis(); updateReadout(); positionBars();
  });
  const end=()=>{ if(dragging){ sc.classList.remove('drag'); render(); } down=false;dragging=false; };
  sc.addEventListener('pointerup',end); sc.addEventListener('pointercancel',end);
  sc.addEventListener('wheel',e=>{
    e.preventDefault();
    const rect=sc.getBoundingClientRect(); const px=e.clientX-rect.left;
    const factor=Math.exp(-e.deltaY*0.0016);
    setZoomAround(state.zoom*factor,px);
  },{passive:false});
}

/* jump presets — fit a year span into the viewport */
const JUMPS=[
  {t:'人類誕生',a:-7000000,b:-9000},
  {t:'農業與早期文明',a:-11000,b:-2500},
  {t:'青銅時代',a:-2200,b:-1100},
  {t:'古典帝國',a:-800,b:600},
  {t:'中世紀',a:600,b:1500},
  {t:'近代',a:1500,b:2026},
  {t:'全覽',a:-7000000,b:2026},
];
function fitYears(a,b,padFrac){
  padFrac=padFrac==null?0.06:padFrac;
  const ua=u_of_year(a), ub=u_of_year(b);
  let span=Math.abs(ub-ua); if(span<1e-5) span=1e-5;
  const pad=span*padFrac;
  const u0=Math.min(ua,ub)-pad, u1=Math.max(ua,ub)+pad;
  const need=(u1-u0); // fraction of full width to fit into viewW
  let zoom=1/(need)* (state.viewW/state.baseW);
  zoom=clamp(zoom,1,140);
  state.zoom=zoom;
  state.offset=u0*Wc();
  render();
}
function jumpTo(y,z){ state.zoom=clamp(z,1,140); state.offset=x_of_year(y)-state.viewW*0.35; render(); }

/* floating popover near the clicked item */
function openPop({kick,name,yr,body,tags,wiki},ev){
  popOpen=true;
  hideEvTip();
  const card=document.getElementById('popcard');
  const b=document.getElementById('popBody');
  b.replaceChildren();
  const wentry=wiki===false?null:(wiki||name);
  b.append(
    el('div',{class:'kick',text:kick}),
    el('h3',{text:name}),
    el('div',{class:'yr',text:yr}),
    el('div',{class:'body',text:body}),
    el('div',{class:'meta'},
      (tags&&tags.length? tags.filter(Boolean).map(t=>el('span',{class:'tag',text:t})):[]).concat(
        wentry? [wikiAnchor(wentry,'維基百科 ↗',{class:'wl'})] : [])
    )
  );
  card.classList.add('on');
  // position near pointer, flip to stay on-screen
  const cw=card.offsetWidth||300, ch=card.offsetHeight||160, pad=12;
  let x=(ev?ev.clientX:innerWidth/2)+14, y=(ev?ev.clientY:innerHeight/2)-ch/2;
  if(x+cw+pad>innerWidth) x=(ev?ev.clientX:innerWidth/2)-cw-14;
  if(x<pad) x=pad;
  y=clamp(y,pad,innerHeight-ch-pad);
  card.style.left=x+'px'; card.style.top=y+'px';
}
function closePop(){ popOpen=false; document.getElementById('popcard').classList.remove('on'); document.querySelectorAll('.bar.open').forEach(b=>b.classList.remove('open')); }

loadJSON('data/civilizations.json').then(civ=>{
  CIV=civ; laneOrder=civ.regions.slice();
  // base width so history segment is readable at zoom 1
  const sc=document.getElementById('tlScroll'); state.viewW=sc.clientWidth||1000;
  state.baseW=Math.max(1500,state.viewW*1.4);
  buildLabels(); buildLanes(); initInteract();
  // jump buttons
  const jb=document.getElementById('jumps');
  JUMPS.forEach(j=>jb.appendChild(el('button',{class:'chip',onclick:()=>fitYears(j.a,j.b)},j.t)));
  // toggles
  ['tgEvents|events','tgMark|markers','tgDeep|deeptime','tgEpoch|epochs'].forEach(pair=>{
    const [id,key]=pair.split('|');
    document.getElementById(id).addEventListener('click',e=>{
      state.ov[key]=!state.ov[key]; e.target.classList.toggle('on',state.ov[key]); render();
    });
  });
  document.getElementById('zoomIn').onclick=()=>setZoomAround(state.zoom*1.5,state.viewW/2);
  document.getElementById('zoomOut').onclick=()=>setZoomAround(state.zoom/1.5,state.viewW/2);
  document.getElementById('reset').onclick=()=>fitYears(-3500,2026);
  document.getElementById('popX').onclick=closePop;
  window.addEventListener('keydown',e=>{if(e.key==='Escape')closePop();});
  // click outside the popcard closes it (but not clicks on interactive marks, which stopPropagation)
  document.addEventListener('click',e=>{
    const card=document.getElementById('popcard');
    if(card.classList.contains('on') && !card.contains(e.target)) closePop();
  });
  window.addEventListener('resize',()=>{measure();render();});
  // start showing the full historical span
  measure();
  fitYears(-3500,2026);
}).catch(e=>{
  document.getElementById('tlInner').replaceChildren(el('p',{style:{padding:'24px',color:'var(--rust)'},text:'資料載入失敗：'+e.message}));
});

buildFooter();
