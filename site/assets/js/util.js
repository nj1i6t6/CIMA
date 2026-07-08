/* 共用工具 */
const PAGES = [
  {id:'index',     href:'index.html',     zh:'總覽', en:'ATLAS'},
  {id:'timeline',  href:'timeline.html',  zh:'文明時間線', en:'TIMELINE'},
  {id:'mythology', href:'mythology.html', zh:'神話時間線', en:'MYTH'},
  {id:'map',       href:'map.html',       zh:'歷史地圖', en:'MAP'},
];

function el(tag, props={}, ...kids){
  const n=document.createElement(tag);
  for(const [k,v] of Object.entries(props||{})){
    if(k==='class') n.className=v;
    else if(k==='html') n.innerHTML=v;
    else if(k==='text') n.textContent=v;
    else if(k.startsWith('on')&&typeof v==='function') n.addEventListener(k.slice(2),v);
    else if(k==='style'&&typeof v==='object') Object.assign(n.style,v);
    else if(v!==null&&v!==undefined) n.setAttribute(k,v);
  }
  for(const kid of kids.flat()){
    if(kid==null||kid===false) continue;
    n.append(kid.nodeType?kid:document.createTextNode(kid));
  }
  return n;
}

async function loadJSON(path){
  const r=await fetch(path);
  if(!r.ok) throw new Error('load fail '+path+' '+r.status);
  return r.json();
}



function escapeHTML(value){
  return String(value==null?'':value).replace(/[&<>'"]/g, ch=>({
    '&':'&amp;', '<':'&lt;', '>':'&gt;', "'":'&#39;', '"':'&quot;'
  })[ch]);
}

function normalizeWikiEntry(entry){
  if(!entry) return null;
  if(typeof entry==='string'){
    const title=entry.trim();
    return title?{lang:'zh',title}:null;
  }
  if(typeof entry!=='object') return null;
  const lang=String(entry.lang||entry.l||'').trim();
  const title=String(entry.title||entry.t||'').trim();
  let out=null;
  if(lang && title) out={lang,title};
  else{
    // Backward compatibility: older map entries used {zh,en}.
    const zh=String(entry.zh||'').trim();
    if(zh) out={lang:'zh',title:zh};
    else{
      const en=String(entry.en||'').trim();
      if(en) out={lang:'en',title:en};
    }
  }
  if(!out) return null;
  const fb=normalizeWikiEntry(entry.fallback||entry.fb);
  if(fb) out.fallback=fb;
  return out;
}

function wikiURL(entry){
  const w=normalizeWikiEntry(entry);
  if(!w) return null;
  const lang=w.lang||'zh';
  const title=String(w.title||'').trim();
  if(!title) return null;
  return 'https://'+encodeURIComponent(lang)+'.wikipedia.org/wiki/'+encodeURIComponent(title.replace(/ /g,'_'));
}

const __wikiStatusCache=new Map();
function wikiCacheKey(entry){
  const w=normalizeWikiEntry(entry);
  return w?(w.lang+'|'+w.title):'';
}
async function wikiPageStatus(entry){
  const w=normalizeWikiEntry(entry);
  if(!w) return {ok:false,reason:'empty'};
  const key=wikiCacheKey(w);
  if(__wikiStatusCache.has(key)) return __wikiStatusCache.get(key);
  const p=(async()=>{
    try{
      const api='https://'+encodeURIComponent(w.lang)+'.wikipedia.org/w/api.php?origin=*'
        +'&action=query&format=json&redirects=1&prop=info|pageprops&titles='
        +encodeURIComponent(w.title);
      const r=await fetch(api,{cache:'force-cache'});
      if(!r.ok) return {ok:false,reason:'http_'+r.status};
      const data=await r.json();
      const pages=data&&data.query&&data.query.pages?Object.values(data.query.pages):[];
      const page=pages[0];
      if(!page || page.missing!==undefined || Number(page.pageid)<0) return {ok:false,reason:'missing'};
      if(page.invalid!==undefined) return {ok:false,reason:'invalid'};
      const disambig=!!(page.pageprops&&page.pageprops.disambiguation!==undefined);
      return {ok:!disambig,disambig,reason:disambig?'disambiguation':'ok',entry:w,title:page.title||w.title,url:wikiURL({lang:w.lang,title:page.title||w.title})};
    }catch(err){
      return {ok:false,reason:'fetch_error'};
    }
  })();
  __wikiStatusCache.set(key,p);
  return p;
}
async function resolveWikiEntry(entry){
  const w=normalizeWikiEntry(entry);
  if(!w) return null;
  const primary=await wikiPageStatus(w);
  if(primary.ok) return primary;
  if(w.fallback){
    const fallback=await wikiPageStatus(w.fallback);
    if(fallback.ok) return {...fallback,fellBackFrom:w,primaryReason:primary.reason};
  }
  return null;
}

function wikiAnchor(entry,label,props){
  const w=normalizeWikiEntry(entry);
  if(!w) return null;
  const a=el('a',Object.assign({href:'#',target:'_blank',rel:'noopener noreferrer'},props||{}),label||'維基百科 ↗');
  a.classList.add('wiki-pending');
  a.setAttribute('aria-disabled','true');
  a.title='正在確認維基百科條目是否存在…';
  a.addEventListener('click',ev=>{
    if(a.getAttribute('aria-disabled')==='true') ev.preventDefault();
  });
  resolveWikiEntry(w).then(res=>{
    if(!res){
      a.remove();
      return;
    }
    a.href=res.url;
    a.classList.remove('wiki-pending');
    a.removeAttribute('aria-disabled');
    a.title=(res.fellBackFrom?'已改用可用條目：':'開啟維基百科：')+(res.title||w.title);
  });
  return a;
}

/* 年代格式：負=西元前 */
const nf=new Intl.NumberFormat('zh-Hant');
function fmtYear(y){
  if(y===0) return '西元前後';
  if(y<0)   return '前'+nf.format(-y);
  return '西元'+nf.format(y);
}
function fmtYearLong(y){
  if(y===0) return '西元前後';
  if(y<0)   return '西元前 '+nf.format(-y);
  return '西元 '+nf.format(y);
}
function fmtRange(a,b){ return fmtYearLong(a)+' – '+fmtYearLong(b); }

/* 距今年數 → 中文 */
function fmtYa(ya){
  if(ya>=10000){
    const wan=ya/10000;
    const s=wan>=100?nf.format(Math.round(wan)):(Math.round(wan*10)/10);
    return '距今約 '+s+' 萬年';
  }
  return '距今約 '+nf.format(Math.round(ya/100)*100)+' 年';
}

function buildNav(active){
  const links=PAGES.map(p=>el('a',{
    href:p.href, class:p.id===active?'active':'',
  }, p.zh, el('span',{class:'en',text:p.en})));
  const nav=el('nav',{class:'nav'},
    el('div',{class:'nav-in'},
      el('a',{class:'brand',href:'index.html','aria-label':'CIMA 首頁'},
        el('span',{class:'glyph'}),
        el('span',{class:'brand-text'},
          el('strong',{text:'CIMA'}),
          el('small',{text:'Civilization & Myth Atlas'})
        )
      ),
      el('div',{class:'nav-links'}, links)
    )
  );
  document.body.prepend(nav);
}

function buildFooter(){
  const iconGithub='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 .5a12 12 0 0 0-3.79 23.39c.6.11.82-.26.82-.58v-2.03c-3.34.73-4.04-1.61-4.04-1.61-.55-1.38-1.33-1.75-1.33-1.75-1.09-.74.08-.73.08-.73 1.2.09 1.84 1.24 1.84 1.24 1.07 1.83 2.8 1.3 3.48.99.11-.78.42-1.3.76-1.6-2.66-.3-5.47-1.33-5.47-5.93 0-1.31.47-2.38 1.24-3.22-.12-.3-.54-1.52.12-3.18 0 0 1.01-.32 3.3 1.23a11.4 11.4 0 0 1 6 0c2.29-1.55 3.3-1.23 3.3-1.23.66 1.66.24 2.88.12 3.18.77.84 1.23 1.91 1.23 3.22 0 4.61-2.81 5.63-5.49 5.92.43.37.81 1.1.81 2.22v3.29c0 .32.22.69.83.57A12 12 0 0 0 12 .5Z"/></svg>';
  const iconMail='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5h18a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Zm9 8.2L4.7 7H4v.8l8 6.8 8-6.8V7h-.7L12 13.2Z"/></svg>';
  const iconGlobe='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm6.93 6h-3.1a14.8 14.8 0 0 0-1.14-3.04A8.05 8.05 0 0 1 18.93 8ZM12 4.04c.7 1.01 1.31 2.37 1.69 3.96h-3.38C10.69 6.41 11.3 5.05 12 4.04ZM4.26 14a8.2 8.2 0 0 1 0-4h3.51A16.1 16.1 0 0 0 7.64 12c0 .68.04 1.35.13 2H4.26Zm.81 2h3.1c.3 1.12.68 2.15 1.14 3.04A8.05 8.05 0 0 1 5.07 16Zm3.1-8h-3.1a8.05 8.05 0 0 1 4.24-3.04A14.8 14.8 0 0 0 8.17 8ZM12 19.96c-.7-1.01-1.31-2.37-1.69-3.96h3.38c-.38 1.59-.99 2.95-1.69 3.96ZM14.11 14H9.89A14.2 14.2 0 0 1 9.73 12c0-.69.05-1.36.16-2h4.22c.11.64.16 1.31.16 2 0 .69-.05 1.36-.16 2Zm.58 5.04c.46-.89.84-1.92 1.14-3.04h3.1a8.05 8.05 0 0 1-4.24 3.04ZM16.23 14c.09-.65.13-1.32.13-2 0-.68-.04-1.35-.13-2h3.51a8.2 8.2 0 0 1 0 4h-3.51Z"/></svg>';
  const f=el('footer',{class:'foot'},
    el('div',{class:'wrap'},
      el('div',{class:'strata-d'}),
      el('div',{class:'cols'},
        el('div',{},
          el('div',{class:'brandline'},
            el('img',{src:'assets/img/cima-logo.svg',alt:'CIMA logo',loading:'lazy'}),
            el('div',{}, el('b',{text:'CIMA'}), el('span',{text:'Civilization & Myth Atlas'}))
          ),
          el('p',{},'一份把人類深時間、文明並行史、世界神話與歷史疆界整合在一起的互動圖鑑。'),
          el('div',{class:'social'},
            el('a',{href:'https://github.com/nj1i6t6/CIMA',target:'_blank',rel:'noopener noreferrer',html:iconGithub+'GitHub'}),
            el('a',{href:'mailto:simon@bochengsu.com',html:iconMail+'Mail'}),
            el('a',{href:'https://蘇柏誠.com/',target:'_blank',rel:'noopener noreferrer',html:iconGlobe+'蘇柏誠.com'})
          )
        ),
        el('div',{},
          el('h4',{},'資料與授權'),
          el('p',{},'疆界資料源自 historical-basemaps（CC-BY）；地圖互動使用 Leaflet。'),
          el('p',{},'年代、疆界與神話分期多為概略值，適合閱讀、比較與創作參考。')
        ),
        el('div',{},
          el('h4',{},'閱讀提醒'),
          el('p',{},'前現代疆界並非現代國界，地圖輪廓是概略近似。'),
          el('p',{},'維基百科連結會先檢查條目是否存在，無有效條目時不顯示。')
        )
      ),
      el('div',{class:'fineprint'},
        el('span',{},'© 2026 CIMA. Built by 蘇柏誠.'),
        el('span',{},'cima.nj1i6t6.com')
      )
    )
  );
  document.body.append(f);
}


/* 小工具：把數字年份夾在範圍內 */
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
