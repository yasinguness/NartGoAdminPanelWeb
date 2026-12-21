/* eslint-disable */
// @ts-nocheck: Desk motorunun birebir kopyası; tipleri eklemek kopyayı Desk'ten uzaklaştırır.
/**
 * NartGo Editorial DS 1.0 kart motoru. Desk'in (public/desk/index.html, Berk'in uygulaması) "SLAYT MOTORU" bölümünün
 * birebir kopyası; yalnız Desk'e bağlı iki satır değişti (logo görseli ve olgu kütüğü). Desk'te tasarım değişirse
 * bu dosya da aynı bölümden yeniden kopyalanır. Kart 1080×1350, Montserrat.
 */
const pad = (n) => String(n).padStart(2, '0');
let fontLink = null;
/** Montserrat yazı tipi sayfasını bir kez ekler ve yüklenmesini bekler (yoksa kartlar yedek yazı tipiyle çizilir). */
function ensureFontLink() {
  if (fontLink) return fontLink;
  fontLink = new Promise((resolve) => {
    const l = document.createElement('link');
    l.rel = 'stylesheet';
    l.href = 'https://fonts.googleapis.com/css2?family=Montserrat:ital,wght@0,400;0,500;0,600;0,700;0,800;1,500&display=swap';
    l.onload = () => resolve(true);
    l.onerror = () => resolve(false);
    document.head.appendChild(l);
  });
  return fontLink;
}

// ---------- SLAYT MOTORU · NartGo Editorial DS 1.0 ----------
// Kaynak: "NartGo Design System/nartgo-editorial" (src/styles.css, src/components). Canvas çizimi CSS'in birebir ölçüleriyle yapılır.
// Kart 1080×1350 · yan 80, üst 66, alt 74 · şerit 8 · boşluk 18/22/34/44 · ölçü 880 · portre 450
// Ölçek: kapak 88 · başlık 60 · rakam 130 (etiket 54) · liste adı 30 · gövde 28 · alıntı 30 · kicker 17 · etiket/sayaç 15 · kaynak 17 · footer 16 · altyazı 16
const NG = {
  ink:'#141210', cream:'#f3ede3', g1:'#4fb26e', g2:'#1c7a39', wash:'rgba(79,178,110,0.10)', band:'#1c7a39', bandText:'#f7f3ec', logo:'#269440',
  ink_t:'#f7f3ec', ink_b:'#ded7cc', ink_s:'#a9a196', ink_rule:'rgba(243,237,227,0.15)',
  cr_t:'#2c2822', cr_b:'#2c2822', cr_s:'#6a6357', cr_f:'#8a8175', cr_rule:'rgba(20,18,16,0.16)',
  font:'Montserrat'
};
const DS = { padX:80, padTop:66, padBot:74, strip:8, xs:18, sm:22, md:34, lg:44, measure:880, portrait:450, bleed:420, cov:58,
  cover:88, title:60, numeral:130, numLabel:54, rowname:30, body:28, quote:30, kicker:17, tag:15, number:15, source:17, footer:16, caption:16 };
const LHN = 1.219, ASC = 0.968; // Montserrat: line-height "normal" ve yükselen oranı
const SIZES = { '4:5':[1080,1350], '9:16':[1080,1920], '1:1':[1080,1080] };
const SLIDE_TYPES = [['cover','Kapak'],['word','Tek kelime'],['title','Başlık + metin'],['numeral','Rakam'],['quote','Alıntı'],['list','Liste'],['closing','Kapanış']];
const PHOTO_MODES = [['backdrop','Zemin (PhotoBackdrop)'],['bleed','Şerit (BleedPhoto)'],['split','Portre (SplitPhoto)']];
const IMG_CACHE = new Map();
function loadImg(url){
  if (!url) return Promise.resolve(null);
  if (IMG_CACHE.has(url)) return IMG_CACHE.get(url);
  const p = new Promise(res=>{
    const tryLoad=(cors)=>{ const im=new Image(); if(cors) im.crossOrigin='anonymous'; im.onload=()=>res(im); im.onerror=()=>cors?tryLoad(false):res(null); im.src=url; };
    tryLoad(!url.startsWith('data:'));
  });
  IMG_CACHE.set(url,p); return p;
}
function palette(bg){ return bg==='cream'
  ? {bg:NG.cream,t:NG.cr_t,b:NG.cr_b,s:NG.cr_s,f:NG.cr_f,a:NG.g2,rule:NG.cr_rule,rgb:'243,237,227',sc:[1,.90,.38,.10,.92,1]}
  : {bg:NG.ink,t:NG.ink_t,b:NG.ink_b,s:NG.ink_s,f:NG.ink_s,a:NG.g1,rule:NG.ink_rule,rgb:'20,18,16',sc:[1,.88,.30,.06,.92,1]}; }
const F = (w,px,it)=>`${it?'italic ':''}${w} ${px}px ${NG.font}, system-ui, sans-serif`;
const HAS_LS = (()=>{ try{ return 'letterSpacing' in document.createElement('canvas').getContext('2d'); }catch(e){ return false; } })();
function spaced(ctx,txt,x,y,sp,align='left'){
  txt=String(txt||''); let w=0; const ws=[...txt].map(c=>{const m=ctx.measureText(c).width; w+=m+sp; return m;}); w-=sp;
  let cx = align==='right'? x-w : align==='center'? x-w/2 : x;
  [...txt].forEach((c,i)=>{ ctx.fillText(c,cx,y); cx+=ws[i]+sp; }); return w;
}
/** harf aralıklı tek satır: ls piksel; align left|right|center */
function lsText(ctx,txt,x,y,ls,align='left'){
  txt=String(txt||'');
  if(HAS_LS){ ctx.letterSpacing=ls+'px'; const w=ctx.measureText(txt).width-ls; const cx=align==='right'?x-w:align==='center'?x-w/2:x; ctx.fillText(txt,cx,y); ctx.letterSpacing='0px'; return w; }
  return spaced(ctx,txt,x,y,ls,align);
}
function lsWidth(ctx,txt,ls){ txt=String(txt||''); if(HAS_LS){ ctx.letterSpacing=ls+'px'; const w=ctx.measureText(txt).width-ls; ctx.letterSpacing='0px'; return w; } return [...txt].reduce((a,c)=>a+ctx.measureText(c).width+ls,0)-ls; }
const upTR = s => String(s||'').toLocaleUpperCase('tr');
// *vurgu* işaretli metni kelime kelime sarar
function tokens(text){
  const out=[]; const parts=String(text||'').split(/(\*[^*]+\*)/g); let endSpace=true;
  for(const p of parts){ if(!p) continue; const mark=/^\*[^*]+\*$/.test(p); const body=mark?p.slice(1,-1):p;
    const startsSpace=/^\s/.test(body);
    body.split(/(\n)/).forEach((seg,si)=>{ if(seg==='\n'){ out.push({br:true}); return; }
      seg.split(/ +/).forEach((w,i)=>{ if(!w) return; const prev=out[out.length-1];
        const glue = i===0 && si===0 && prev && !prev.br && !endSpace && !startsSpace;
        out.push({w,mark,glue}); }); });
    endSpace=/\s$/.test(body); }
  return out;
}
/** st: {fs, w (ağırlık), mw (vurgu ağırlığı), ls (px), it} */
function layoutRich(ctx,text,maxW,st){
  const fnt=F(st.w,st.fs,st.it), fntM=F(st.mw||st.w,st.fs,st.it), ls=st.ls||0;
  if(HAS_LS) ctx.letterSpacing=ls+'px';
  ctx.font=fnt; const sp=ctx.measureText(' ').width; const lines=[[]]; let lw=0;
  for(const t of tokens(text)){
    if(t.br){ lines.push([]); lw=0; continue; }
    ctx.font=t.mark?fntM:fnt; const w=ctx.measureText(t.w).width; t.width=w; const cur=lines[lines.length-1];
    if(t.glue && cur.length){ cur.push(t); lw+=w; continue; }
    if(cur.length && lw+sp+w>maxW+0.5){ lines.push([t]); lw=w; } else { cur.push(t); lw+= (cur.length>1?sp:0)+w; }
  }
  if(HAS_LS) ctx.letterSpacing='0px';
  const L={lines:lines.filter((l,i)=>l.length||i<lines.length-1),sp,fnt,fntM,ls};
  L.widths=L.lines.map(line=>line.reduce((a,t,k)=>a+t.width+(k&&!t.glue?sp:0),0));
  L.maxLine=Math.max(0,...L.widths);
  return L;
}
/** text-wrap: pretty — son satırda tek kelime kalmasın */
function layoutPretty(ctx,text,maxW,st){
  const L=layoutRich(ctx,text,maxW,st); const n=L.lines.length; if(n<2||L.lines[n-1].length>1) return L;
  for(let w=Math.floor(L.maxLine)-4; w>maxW*0.6; w-=4){ const T=layoutRich(ctx,text,w,st); if(T.lines.length>n) break; if(T.lines[n-1].length>1) return T; }
  return L;
}
/** text-wrap: balance — aynı satır sayısında satır uzunluklarını en dengeli yapan genişliği seçer */
function layoutBalanced(ctx,text,maxW,st){
  const L=layoutRich(ctx,text,maxW,st); const n=L.lines.length; if(n<2||n>6) return L;
  const rag=T=>{ const mx=T.maxLine; return T.widths.reduce((a,w)=>a+(mx-w)*(mx-w),0)+mx*0.5; };
  let best=L, bs=rag(L);
  for(let w=Math.floor(L.maxLine)-6; w>maxW*0.4; w-=6){ const T=layoutRich(ctx,text,w,st); if(T.lines.length>n) break; const r=rag(T); if(r<bs){ best=T; bs=r; } }
  return best;
}
function drawRich(ctx,L,x,y0,lh,fs,col,markCol,align='left',boxW=0){
  // y0: satır kutusunun üstü. Taban çizgisi CSS yarım-aralık modeline göre.
  const base=(lh-fs*LHN)/2+fs*ASC;
  if(HAS_LS) ctx.letterSpacing=(L.ls||0)+'px';
  L.lines.forEach((line,i)=>{
    const total=L.widths[i];
    let cx= align==='center'? x+(boxW-total)/2 : align==='right'? x+boxW-total : x;
    line.forEach((t,k)=>{ if(k&&!t.glue) cx+=L.sp; ctx.font=t.mark?L.fntM:L.fnt; ctx.fillStyle=t.mark?markCol:col; ctx.fillText(t.w,cx,y0+i*lh+base); cx+=t.width; });
  });
  if(HAS_LS) ctx.letterSpacing='0px';
  return L.lines.length*lh;
}
function ellipsize(ctx,txt,maxW){ txt=String(txt||''); if(ctx.measureText(txt).width<=maxW) return txt; while(txt.length>1 && ctx.measureText(txt+'…').width>maxW) txt=txt.slice(0,-1); return txt.trimEnd()+'…'; }
/** kaynak künyesinden kısa ad: "Крупнов, Е. И. (1960). …" → "Крупнов (1960)" */
function srcShort(s){
  s=String(s||'').split(/ · Nart Foundry| \| |\s+—\s+https?:|\s+https?:\/\//)[0].replace(/^\[\w+\]\s*/,'').trim();
  if(!s||/^Nart Foundry/.test(s)) return '';
  const m=s.match(/^([^,(;]{2,48}?)[,.]?\s[^()]{0,80}?\((\d{4}(?:\s?[–-]\s?\d{2,4})?)[^)]*\)/); if(m) return `${m[1].trim()} (${m[2]})`;
  const m2=s.match(/^([^,(;]{2,48}?)\s*\((\d{4})/); if(m2) return `${m2[1].trim()} (${m2[2]})`;
  return s.split(/[,(;]/)[0].trim().slice(0,48);
}
function factSrc(id){ return ''; } // panelde Desk olgu kütüğü yok; kaynak satırı slide.source ile verilir
function sourceLine(ids){ const xs=[...new Set((ids||[]).map(factSrc).filter(Boolean))]; return xs.length? 'Kaynak: '+xs.slice(0,3).join('; ') : ''; }
function refsOf(design){ const ids=[...new Set((design?.slides||[]).flatMap(s=>s.facts||[]))]; const xs=[...new Set(ids.map(factSrc).filter(Boolean))]; return xs.length? 'Kaynaklar: '+xs.slice(0,5).join(' · ') : ''; }
function factKunye(ids){ return sourceLine(ids); }
function fontText(design){
  const s=JSON.stringify(design.slides||[]); return s.replace(/[\x00-\x7f]/g,'').slice(0,4000)+'AaÇçĞğİıÖöŞşÜüÂâ0123456789№→—';
}
async function ensureFonts(design){
  if(!document.fonts?.load) return;
  const t=fontText(design);
  try{ await Promise.all([...['400','500','600','700','800'].map(w=>document.fonts.load(F(w,40),t)),document.fonts.load(F('500',40,true),t)]); }catch(e){}
}
function photoMode(ph,type){ if(type==='cover') return 'backdrop'; const m=ph?.mode; return m==='bleed'||m==='split'?m:'backdrop'; }
function photoCov(ph){ if(ph?.cov) return Math.max(30,Math.min(100,+ph.cov)); return ph?.mode==='full'?100:DS.cov; }
function drawCover(ctx,im,x,y,w,h,ph){
  const s=Math.max(w/im.width,h/im.height); const iw=im.width*s, ih=im.height*s;
  const fx=ph.fx??0.5, fy=ph.fy??0.4;
  ctx.save(); ctx.beginPath(); ctx.rect(x,y,w,h); ctx.clip();
  if(ph.gray) ctx.filter='grayscale(1)';
  ctx.drawImage(im,x+(w-iw)*fx,y+(h-ih)*fy,iw,ih); ctx.filter='none'; ctx.restore();
}
/** Bir slaytı verilen canvas'a çizer. info: {i, n, cat, no, size, refs} */
async function drawSlide(canvas,slide,info){
  const [W,H]=SIZES[info.size||'4:5']; canvas.width=W; canvas.height=H;
  const ctx=canvas.getContext('2d'); ctx.textBaseline='alphabetic'; ctx.textAlign='left';
  const story = H>1500;
  const M=DS.padX, TOP=story?190:DS.padTop, BOT=story?250:DS.padBot, CW=W-2*M;
  const P=palette(slide.bg||'ink');
  const type=slide.type||'title';
  const last=info.i>=info.n-1;
  ctx.fillStyle=P.bg; ctx.fillRect(0,0,W,H);
  // ---- fotoğraf ----
  const ph=slide.photo?.url?slide.photo:null;
  const im=ph? await loadImg(ph.url) : null;
  const mode=im? photoMode(ph,type) : null;
  const backdrop = mode==='backdrop';
  if(backdrop){
    const hgt=Math.round(H*photoCov(ph)/100);
    drawCover(ctx,im,0,0,W,hgt,ph);
    const g=ctx.createLinearGradient(0,0,0,hgt); const st=[0,.07,.16,.34,.84,1];
    st.forEach((o,k)=>g.addColorStop(o,`rgba(${P.rgb},${P.sc[k]})`)); ctx.fillStyle=g; ctx.fillRect(0,0,W,hgt);
  }
  const isCover = type==='cover' && backdrop;
  // 8 px vurgu şeridi: kapak ve fotoğraf zeminli kartta yok
  if(!backdrop){ ctx.fillStyle=P.a; ctx.fillRect(0,0,W,DS.strip); }
  // ---- ortak parçalar ----
  const footLabel = upTR(`NartGo / ${info.cat||'NartGo'}`)+(info.no?`  № ${pad(info.no)}`:'');
  const footCta = !last? 'KAYDIR →' : '#NARTGO';
  const footH = 1+DS.sm+DS.footer*LHN;
  const drawFoot=(yTop)=>{ ctx.fillStyle=P.rule; ctx.fillRect(M,yTop,CW,1);
    const by=yTop+1+DS.sm+DS.footer*ASC;
    ctx.font=F(600,DS.footer); ctx.fillStyle=P.s; lsText(ctx,footLabel,M,by,DS.footer*0.20);
    ctx.fillStyle=P.a; lsText(ctx,footCta,W-M,by,DS.footer*0.20,'right'); };
  const blocks=[]; const add=b=>{ if(b) blocks.push(b); return b; };
  const mkText=(text,st,col,opt={})=>{ if(!String(text||'').trim()) return null; const maxW=opt.maxW||CW;
    return {kind:opt.kind||'text',top:opt.top||0,measure(w){ this.L=(opt.balance?layoutBalanced:opt.pretty===false?layoutRich:layoutPretty)(ctx,text,Math.min(maxW,w),st); this.lh=st.fs*(st.lh||LHN); this.h=this.L.lines.length*this.lh; return this.h; },
      draw(x,y,w){ drawRich(ctx,this.L,x,y,this.lh,st.fs,col,P.a,opt.align||'left',w); }}; };
  const T_TITLE=(fs=DS.title,cover=false)=>({fs,w:800,mw:800,ls:-(cover?0.035:0.03)*fs,lh:cover?1.02:1.06});
  const T_BODY={fs:DS.body,w:400,mw:600,ls:0,lh:1.46};
  const mkCaption=(text)=>{ if(!String(text||'').trim()) return null; return {kind:'caption',top:14,measure(){ this.h=DS.caption*LHN; return this.h; }, draw(x,y,w){ ctx.font=F(600,DS.caption); ctx.fillStyle=P.s; lsText(ctx,ellipsize(ctx,upTR(text),w),x,y+DS.caption*ASC,DS.caption*0.16); }}; };
  const mkKicker=(text)=>{ if(!String(text||'').trim()) return null; return {kind:'kicker',measure(){ this.h=DS.kicker*LHN; return this.h; }, draw(x,y,w){ ctx.font=F(700,DS.kicker); ctx.fillStyle=P.a; lsText(ctx,ellipsize(ctx,upTR(text),w),x,y+DS.kicker*ASC,DS.kicker*0.26); }}; };
  // ---- içerik blokları ----
  const title=slide.title||'', body=slide.body||'';
  if(mode==='bleed'){ add({kind:'bleed',measure(){ this.h=DS.bleed; return this.h; },draw(x,y){ drawCover(ctx,im,0,y,W,DS.bleed,ph); }}); add(mkCaption(ph.caption)); }
  if(type==='closing'){
    add({kind:'logo',measure(){ this.h=34*LHN; return this.h; },draw(x,y,w){ ctx.font=F(800,34); ctx.fillStyle=P.t; lsText(ctx,'NartGo',x+w/2,y+34*ASC,-0.68,'center'); }});
    add(mkText(title,T_TITLE(),P.t,{align:'center',balance:true}));
    add(mkText(body,T_BODY,P.b,{align:'center',maxW:DS.measure}));
    const cta=upTR(slide.cta||'Takip et → #NartGo');
    add({kind:'band',top:DS.xs,measure(){ ctx.font=F(700,24); this.tw=Math.min(lsWidth(ctx,cta,24*0.06),CW-104); this.h=26*2+24*LHN; return this.h; },
      draw(x,y,w){ const bw=this.tw+104; const bx=x+(w-bw)/2; ctx.fillStyle=NG.band; ctx.fillRect(bx,y,bw,this.h); ctx.font=F(700,24); ctx.fillStyle=NG.bandText; lsText(ctx,ellipsize(ctx,cta,CW-104),bx+52,y+26+24*ASC,24*0.06); }});
    const rb=add(mkText(slide.source||info.refs||'',{fs:DS.source,w:500,mw:500,ls:0,lh:1.5,it:true},P.s,{align:'center',maxW:760,top:DS.source})); if(rb) rb.bottom=DS.source;
  } else if(type==='cover'){
    if(isCover) add(mkKicker(slide.label||info.cat));
    add(mkText(title,T_TITLE(DS.cover,true),P.t,{balance:true}));
    add(mkText(body,T_BODY,P.b,{maxW:DS.measure}));
  } else if(type==='word'){
    const wd=slide.word||{};
    const kir=wd.kiril||title||'—';
    let fs=DS.cover; ctx.font=F(800,fs); while(fs>DS.title && lsWidth(ctx,kir,-0.035*fs)>CW){ fs-=4; ctx.font=F(800,fs); }
    add(mkText(kir,{fs,w:800,mw:800,ls:-0.035*fs,lh:1.02},P.t));
    add(mkText([wd.latin?`*${wd.latin.replace(/\*/g,'')}*`:'',wd.anlam].filter(Boolean).join(' — '),T_BODY,P.b,{maxW:DS.measure}));
    add(mkText(body,T_BODY,P.b,{maxW:DS.measure}));
    add(mkCaption(wd.lehce));
  } else if(type==='numeral'){
    const fig=String(slide.num||'').trim(), lab=title;
    add({kind:'numeral',measure(w){ ctx.font=F(800,DS.numeral); this.fw=lsWidth(ctx,fig,-0.05*DS.numeral); const rest=w-this.fw-DS.md; this.stack=!!lab&&rest<300;
        this.L=lab?layoutBalanced(ctx,lab,this.stack?w:rest,{fs:DS.numLabel,w:800,mw:800,ls:-0.03*DS.numLabel}):null; this.lh=DS.numLabel*1.08; this.fh=DS.numeral*0.82;
        this.fb=(this.fh-DS.numeral*LHN)/2+DS.numeral*ASC; this.lb=(this.lh-DS.numLabel*LHN)/2+DS.numLabel*ASC;
        const lh=this.L?this.L.lines.length*this.lh:0; this.h=!lab? this.fh : this.stack? this.fh+DS.md+lh : Math.max(this.fh,this.fb-this.lb+lh); return this.h; },
      draw(x,y,w){ ctx.font=F(800,DS.numeral); ctx.fillStyle=P.a; lsText(ctx,fig,x,y+this.fb,-0.05*DS.numeral);
        if(!this.L) return;
        if(this.stack) drawRich(ctx,this.L,x,y+this.fh+DS.md,this.lh,DS.numLabel,P.t,P.a);
        else drawRich(ctx,this.L,x+this.fw+DS.md,y+this.fb-this.lb,this.lh,DS.numLabel,P.t,P.a); }});
    add(mkText(body,T_BODY,P.b,{maxW:DS.measure}));
  } else if(type==='quote'){
    add(mkText(slide.quote?title:'',T_TITLE(),P.t,{balance:true}));
    const q=slide.quote||title, cite=slide.cite||'';
    add({kind:'quote',measure(w){ const iw=w-4-DS.lg-DS.md; this.L=layoutPretty(ctx,q,iw,{fs:DS.quote,w:600,mw:600,ls:-0.01*DS.quote}); this.lh=DS.quote*1.38;
        this.A=cite?layoutRich(ctx,cite,iw,{fs:DS.source,w:500,mw:500,ls:0,it:true}):null;
        this.h=DS.md*2+this.L.lines.length*this.lh+(this.A?DS.xs+this.A.lines.length*DS.source*LHN:0); return this.h; },
      draw(x,y,w){ ctx.fillStyle=NG.wash; ctx.fillRect(x,y,w,this.h); ctx.fillStyle=P.a; ctx.fillRect(x,y,4,this.h);
        const tx=x+4+DS.lg; drawRich(ctx,this.L,tx,y+DS.md,this.lh,DS.quote,P.t,P.a);
        if(this.A) drawRich(ctx,this.A,tx,y+DS.md+this.L.lines.length*this.lh+DS.xs,DS.source*LHN,DS.source,P.s,P.s); }});
  } else if(type==='list'){
    add(mkText(title,T_TITLE(),P.t,{balance:true}));
    const items=(slide.items||[]).map(x=>String(x).trim()).filter(Boolean).map(x=>{ const m=x.split(/\s+\|\s+/); return {name:m[0],tag:m[1]||''}; });
    if(items.length) add({kind:'list',measure(w){ this.rows=items.map((it,k)=>{ ctx.font=F(700,DS.tag); const tw=it.tag?lsWidth(ctx,upTR(it.tag),DS.tag*0.18):0;
          const nw=w-46-DS.sm-(tw?tw+DS.sm:0); const L=layoutRich(ctx,it.name,nw,{fs:DS.rowname,w:700,mw:700,ls:-0.02*DS.rowname}); const lh=DS.rowname*LHN;
          return {it,k,tw,L,lh,h:DS.xs*2+L.lines.length*lh+(k<items.length-1?1:0)}; });
        this.h=this.rows.reduce((a,r)=>a+r.h,0); return this.h; },
      draw(x,y,w){ let cy=y; for(const r of this.rows){ const base=cy+DS.xs+DS.rowname*ASC;
          ctx.font=F(700,DS.number); ctx.fillStyle=P.a; lsText(ctx,pad(r.k+1),x,base,DS.number*0.19);
          drawRich(ctx,r.L,x+46+DS.sm,cy+DS.xs,r.lh,DS.rowname,P.t,P.a);
          if(r.it.tag){ ctx.font=F(700,DS.tag); ctx.fillStyle=P.s; lsText(ctx,upTR(r.it.tag),x+w,base,DS.tag*0.18,'right'); }
          if(r.k<this.rows.length-1){ ctx.fillStyle=P.rule; ctx.fillRect(x,cy+r.h-1,w,1); }
          cy+=r.h; } }});
  } else {
    add(mkText(title,T_TITLE(),P.t,{balance:true}));
    add(mkText(body,T_BODY,P.b,{maxW:DS.measure}));
  }
  // ---- yerleşim ----
  const gapOf=(b,k)=> k? DS.md+(b.top||0) : 0;
  let overflow=false;
  if(isCover){
    // Cover: içerik alt uçta; kicker → başlık → alt başlık → footer
    let hsum=0; blocks.forEach((b,k)=>{ hsum+=b.measure(CW)+gapOf(b,k); });
    const total=hsum+DS.md+footH; let y=H-BOT-total;
    if(y<TOP){ overflow=true; }
    blocks.forEach((b,k)=>{ y+=gapOf(b,k); b.draw(M,y,CW); y+=b.h; });
    drawFoot(y+DS.md);
  } else if(type==='closing'){
    let hsum=0; blocks.forEach((b,k)=>{ hsum+=b.measure(CW)+gapOf(b,k)+(b.bottom||0); });
    const top=TOP, bottom=H-BOT; let y=top+Math.max(0,(bottom-top-hsum)/2); if(hsum>bottom-top) overflow=true;
    blocks.forEach((b,k)=>{ y+=gapOf(b,k); b.draw(M,y,CW); y+=b.h; });
  } else {
    // CardHeader
    const kick=slide.label||info.cat||'NartGo';
    const hb=TOP+DS.kicker*ASC;
    ctx.font=F(700,DS.kicker); ctx.fillStyle=P.a; lsText(ctx,ellipsize(ctx,upTR(kick),CW-180),M,hb,DS.kicker*0.26);
    if(info.n>1){ ctx.font=F(700,DS.number); ctx.fillStyle=P.s; lsText(ctx,`${pad(info.i+1)} — ${pad(info.n)}`,W-M,hb,DS.number*0.19,'right'); }
    // CardFooter + CardSource
    const footTop=H-BOT-footH; drawFoot(footTop);
    let srcTxt=slide.source||sourceLine(slide.facts);
    if(ph&&ph.credit&&mode!=='bleed') srcTxt=[srcTxt,`Görsel: ${ph.credit}${ph.temsili?' (temsilî)':''}`].filter(Boolean).join(' · ');
    if(ph&&ph.credit&&mode==='bleed'&&!ph.caption) srcTxt=[srcTxt,`Görsel: ${ph.credit}`].filter(Boolean).join(' · ');
    let mainBottom=footTop;
    if(srcTxt){ ctx.font=F(500,DS.source,true); const sb=footTop-DS.sm-DS.source*LHN+DS.source*ASC; ctx.fillStyle=P.s; ctx.fillText(ellipsize(ctx,srcTxt,CW),M,sb); mainBottom=footTop-DS.sm-DS.source*LHN; }
    // CardMain
    const mTop=TOP+DS.kicker*LHN+DS.lg, mBot=mainBottom-DS.lg;
    if(mode==='split'){
      const pw=DS.portrait, tx=M+pw+DS.lg, tw=CW-pw-DS.lg;
      drawCover(ctx,im,M,mTop,pw,mBot-mTop,ph);
      let hsum=0; blocks.forEach((b,k)=>{ hsum+=b.measure(tw)+gapOf(b,k); });
      let y=mTop+Math.max(0,(mBot-mTop-hsum)/2); if(hsum>mBot-mTop) overflow=true;
      blocks.forEach((b,k)=>{ y+=gapOf(b,k); b.draw(tx,y,tw); y+=b.h; });
    } else {
      let hsum=0; blocks.forEach((b,k)=>{ hsum+=b.measure(CW)+gapOf(b,k); });
      const avail=mBot-mTop; if(hsum>avail+1) overflow=true;
      let y= backdrop? mBot-hsum : mTop+Math.max(0,(avail-hsum)/2);
      if(y<mTop) y=mTop;
      blocks.forEach((b,k)=>{ y+=gapOf(b,k); b.draw(M,y,CW); y+=b.h; });
    }
  }
  canvas.overflow=overflow;
  return canvas;
}
async function renderDesign(design,meta){
  await ensureFonts(design);
  const n=(design.slides||[]).length; const out=[];
  const refs=refsOf(design); for(let i=0;i<n;i++){ const c=document.createElement('canvas'); await drawSlide(c,design.slides[i],{i,n,cat:meta.cat,no:meta.no,size:design.size,refs}); out.push(c); }
  return out;
}
const THUMB_CACHE=new Map();
async function coverThumb(design,meta,w=270){
  if(!design?.slides?.length) return null;
  const key=JSON.stringify([design.slides[0],design.size,meta.cat,w,(design.slides||[]).length]);
  if(THUMB_CACHE.has(key)) return THUMB_CACHE.get(key);
  const p=(async()=>{ await ensureFonts({slides:[design.slides[0]]}); const c=document.createElement('canvas'); await drawSlide(c,design.slides[0],{i:0,n:design.slides.length,cat:meta.cat,no:meta.no,size:design.size,refs:refsOf(design)});
    const t=document.createElement('canvas'); t.width=w; t.height=Math.round(w*c.height/c.width); t.getContext('2d').drawImage(c,0,0,t.width,t.height); return t.toDataURL('image/jpeg',0.82); })();
  THUMB_CACHE.set(key,p); return p;
}
function sizeFor(format){ return format==='Story'||format==='Reel'?'9:16':'4:5'; }
function defaultBg(cat){ return ['Tarih','Nartlar','Topluluk'].includes(cat)?'ink':'cream'; }


export { NG, DS, SIZES, SLIDE_TYPES, drawSlide, ensureFonts, defaultBg, sizeFor };
export async function renderSlides(design, meta) {
  await ensureFontLink();
  return renderDesign(design, meta);
}
