"use strict";
{
// Refuse to run inside another site's frame (clickjacking guard: static hosts can't send headers).
if(window.top!==window.self){document.documentElement.innerHTML='';throw new Error('This board cannot be embedded.')}

// ---------- fixed settings ----------
// The team is fixed: exactly these three people. Change names here only.
const NAMES={p1:'Momon',p2:'Arch',p3:'Baksas'};
const PIDS=['p1','p2','p3'];
const COLS=[['backlog','Backlog'],['doing','In progress'],['proof','Proof pending'],['done','Done']];
const XP={S:10,M:25,L:50};
const TLV=[[0,'Exploring'],[25,'Practicing'],[75,'Applying'],[150,'Proven']];
// Input limits in characters. sql/2-checks.sql enforces the same numbers on the server.
const LIM={title:100,proof:300,notes:500,retro:200,role:40,goal:300,tname:40,ltitle:40,url:300,cap:100,tnotes:300,pw:200,q:60};
const MAXLINKS=5,MAXCAPS=8,MAXTECH=20,MAXDOCS=3000;
const LENS=[7,14,21,28,42];
const SHARED=[['Foundations',[['net','Networking'],['linux','Linux'],['win','Windows'],['script','Scripting']]],['Core security',[['threats','Threats and attacks'],['arch','Security architecture'],['secops','Security operations'],['grc','Governance and risk']]]];
const BR={appsec:['AppSec',[['owasp','OWASP Top 10'],['cicd','CI/CD security'],['tm','Threat modeling'],['weblabs','Web labs']]],blue:['Blue team',[['harden','Hardening'],['logging','Logging'],['detect','Detection'],['ir','Incident response']]],red:['Red team',[['recon','Recon'],['exploit','Exploitation'],['ad','Active Directory'],['report','Pentest reporting']]]};
const NODES={};for(const [,ns] of SHARED)for(const [k,v] of ns)NODES[k]=v;for(const b of Object.values(BR))for(const [k,v] of b[1])NODES[k]=v;
const RK=[['demo','Demo: what I shipped','The proof you show the group at the end of the sprint'],['keep','Keep','What worked this sprint'],['change','Change','What got in the way'],['try','Try next sprint','One small experiment each']];

// ---------- helpers ----------
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=n=>String(n).padStart(2,'0');
const ymd=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const parse=s=>{const [y,m,d]=String(s).split('-').map(Number);return new Date(y,(m||1)-1,d||1)};
const fmt=d=>d.toLocaleDateString(undefined,{month:'short',day:'numeric'});
const uid=p=>p+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const str=v=>typeof v==='string'?v:'';
// Remove control characters and invisible text-direction tricks; keep line breaks only where allowed.
const BADCH=/[\u0000-\u0008\u000B-\u001F\u007F\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u2069\ufeff]/g;
function clean(s,multi){
  s=String(s??'').replace(/\r\n?/g,'\n').replace(/\t/g,' ').replace(BADCH,'');
  s=multi?s.replace(/[ \u00a0]+\n/g,'\n').replace(/\n{3,}/g,'\n\n'):s.replace(/\n+/g,' ');
  return s.trim();
}
const okUrl=u=>/^https?:\/\/[^\s<>"'`]{1,290}$/i.test(String(u||''));
const host=u=>{try{return new URL(u).host.replace(/^www\./,'')}catch(e){return 'link'}};
// Turn http(s) addresses inside plain text into safe links; everything else stays escaped text.
const linkify=s=>String(s).split(/(https?:\/\/[^\s<>"'`]*[^\s<>"'`.,;:!?)\]])/i).map((p,i)=>i%2&&okUrl(p)
  ?`<a href="${esc(p)}" target="_blank" rel="noopener noreferrer">${esc(p.length>50?p.slice(0,47)+'…':p)}</a>`:esc(p)).join('');
function opts(sel,arr,v){sel.innerHTML=arr.map(([k,l])=>`<option value="${esc(k)}">${esc(l)}</option>`).join('');if(v!=null)sel.value=v}
function showWarn(id,m){$(id).textContent=m||'';$(id).style.display=m?'block':'none'}
let noteT=0;
function note(msg,sticky){const b=$('banner');b.textContent=msg||'';b.hidden=!msg;clearTimeout(noteT);if(msg&&!sticky)noteT=setTimeout(()=>{b.hidden=true},7000)}

// ---------- state (always derived from the replica `store`, see storage below) ----------
let people={},cards=new Map(),retro=new Map(),tech=new Map();
let meta={num:1,start:ymd(new Date()),len:14};
let filter='all',query='',showArch=false,retroSprint=0,view='board',editing=null,tedit=null,pedit=null;
let me='';try{me=localStorage.getItem('opsMe')||''}catch(e){}
if(!PIDS.includes(me))me='';
const P=id=>PIDS.includes(id)?{role:'',track:'undecided',goal:'',...(people[id]||{}),name:NAMES[id]}:{name:'?',role:'',track:'undecided',goal:''};
const col=id=>'var(--'+(PIDS.includes(id)?id:'teal')+')';
const cleanMeta=m=>({num:Math.max(1,Math.min(9999,parseInt(m&&m.num,10)||1)),len:LENS.includes(+(m&&m.len))?+m.len:14,start:/^\d{4}-\d{2}-\d{2}$/.test(m&&m.start)?m.start:ymd(new Date())});
const hit=(...xs)=>!query||xs.some(x=>String(x||'').toLowerCase().includes(query));
const inLane=o=>filter==='all'||o===filter;

// ---------- compact storage format ----------
// The database keeps short keys and leaves out empty or default values. The page
// expands records and derives everything else (XP, levels, scores, skill trees).
// Paths: c/<id> card · t/<id> technology · r/<id> retro note · p/1..3 member · m sprint.
const KS={cards:'c',tech:'t',retro:'r',people:'p'};
const pathOf=(kind,id)=>kind==='meta'?'m':KS[kind]+'/'+(kind==='people'?id.slice(1):id);
const CI=Object.fromEntries(COLS.map(([k],i)=>[k,i])),RI=Object.fromEntries(RK.map(([k],i)=>[k,i]));
const pn=id=>PIDS.includes(id)?+id.slice(1):undefined;
const pid=n=>PIDS.includes('p'+n)?'p'+n:'';
const opt=v=>v||undefined;
const ENC={
  cards:c=>({t:c.title,p:opt(c.proof),n:opt(c.notes),o:pn(c.owner),c:opt(CI[c.col]),k:opt(c.node),s:c.size!=='S'?opt(c.size):undefined,x:opt(c.tech),
    sp:opt(c.sprint),q:opt(c.ord),v:c.col==='done'?pn(c.verifiedBy):undefined,d:c.col==='done'?opt(c.doneAt):undefined,a:c.archived?true:undefined}),
  tech:t=>({n:t.name,o:pn(t.owner),k:opt(t.node),l:t.links.length?t.links.map(l=>l.t?[l.u,l.t]:[l.u]):undefined,
    c:t.caps.length?t.caps.map(c=>c.t):undefined,d:opt(t.caps.reduce((m,c,i)=>c.done?m|1<<i:m,0)),m:opt(t.notes)}),
  retro:r=>({k:RI[r.kind]||0,t:r.text,w:pn(r.who),sp:opt(r.sprint),at:opt(r.at)}),
  people:p=>({r:opt(p.role),tr:BR[p.track]?p.track:undefined,g:opt(p.goal)}),
  meta:m=>({n:m.num,l:m.len,s:m.start})
};
const DEC={
  c:(id,d)=>({id,title:str(d.t),proof:str(d.p),notes:str(d.n),owner:pid(d.o),col:(COLS[d.c|0]||COLS[0])[0],node:str(d.k),size:XP[d.s]?d.s:'S',
    tech:str(d.x),sprint:+d.sp||1,ord:+d.q||0,verifiedBy:pid(d.v),doneAt:str(d.d),archived:d.a===true}),
  t:(id,d)=>({id,name:str(d.n),owner:pid(d.o),node:str(d.k),notes:str(d.m),
    links:(Array.isArray(d.l)?d.l:[]).filter(Array.isArray).map(([u,t])=>({u:str(u),t:str(t)})).filter(l=>okUrl(l.u)),
    caps:(Array.isArray(d.c)?d.c:[]).map((t,i)=>({t:str(t),done:!!((d.d|0)&(1<<i))}))}),
  r:(id,d)=>({id,kind:(RK[d.k|0]||RK[0])[0],text:str(d.t),who:pid(d.w),sprint:+d.sp||1,at:+d.at||0}),
  p:d=>({role:str(d.r),track:BR[d.tr]?d.tr:'undecided',goal:str(d.g)}),
  m:d=>cleanMeta({num:d.n,len:d.l,start:d.s})
};

// ---------- scoring (derived, never stored) ----------
function xpOf(pid){let x=0;for(const c of cards.values())if(c.owner===pid&&c.col==='done')x+=XP[c.size];return x}
function techScore(t){let s=0;for(const c of cards.values())if(c.tech===t.id&&c.col==='done')s+=XP[c.size];return s+5*t.caps.filter(x=>x.done).length}
function techLevel(s){let i=0;TLV.forEach(([min],j)=>{if(s>=min)i=j});const nx=TLV[i+1];return{n:i+1,name:TLV[i][1],next:nx?nx[0]:null,pct:nx?Math.round((s-TLV[i][0])/(nx[0]-TLV[i][0])*100):100}}

// ---------- rendering ----------
function renderSprint(){
  const s=parse(meta.start),len=meta.len,end=new Date(s);end.setDate(end.getDate()+len-1);
  const day=Math.floor((new Date().setHours(0,0,0,0)-s.getTime())/864e5)+1;
  $('sprintName').textContent='Sprint '+meta.num+(day>len?' (over)':'');
  $('sprintDates').textContent=fmt(s)+' to '+fmt(end)+' · day '+Math.max(1,Math.min(day,len))+' of '+len;
  $('sprintBar').style.width=Math.max(0,Math.min(100,day/len*100))+'%';
  $('sprintLen').value=String(len);
}

function renderOps(){
  $('ops').innerHTML=PIDS.map(id=>{const p=P(id),x=xpOf(id),lv=Math.floor(x/100)+1,tr=BR[p.track]?BR[p.track][0]:'Track not picked';
    const open=[...cards.values()].filter(c=>c.owner===id&&!c.archived&&c.col!=='done').length,nt=[...tech.values()].filter(t=>t.owner===id).length;
    return `<div class="op${filter===id?' on':''}" style="--c:${col(id)}" data-p="${id}" role="button" tabindex="0" aria-pressed="${filter===id}" aria-label="Show only ${esc(p.name)}">
      <div class="hd"><h3>${esc(p.name)}${me===id?' <span class="small">(you)</span>':''}</h3><span class="lvl">LV ${lv} · ${x} XP</span></div>
      <div class="small">${esc(p.role||'Day job not set')} · ${esc(tr)} · ${open} open · ${nt} in stack</div>
      <div class="track"><i style="width:${x%100}%;background:var(--c)"></i></div>
      <div class="goal">${p.goal?esc(p.goal):'No sprint goal yet. Write it at the session.'}</div>
      <button class="edit" data-ep="${id}">Edit</button></div>`}).join('');
  $('chips').innerHTML=[['all','Everyone'],...PIDS.map(id=>[id,NAMES[id]])].map(([k,v])=>`<button class="chip" aria-pressed="${filter===k}" data-f="${k}">${esc(v)}</button>`).join('');
  opts($('me'),[['','pick'],...PIDS.map(id=>[id,NAMES[id]])],me);
}

function cardHTML(c){
  const p=P(c.owner),i=CI[c.col],id=esc(c.id),t=tech.get(c.tech);
  let act='<span></span>';
  if(c.col==='proof'){const mine=me===c.owner;act=`<button class="ver" data-v="${id}"${mine?' disabled title="A teammate verifies your proof"':''}>${mine?'Waiting for a teammate':'Verify proof'}</button>`}
  else if(c.col==='done')act=`<span class="stamp">VERIFIED${c.verifiedBy?' · '+esc(P(c.verifiedBy).name):''}${c.doneAt?' · '+esc(fmt(parse(c.doneAt))):''}</span>`;
  return `<div class="card${c.col==='done'?' done':''}${c.archived?' arch':''}" draggable="${!c.archived}" tabindex="0" data-id="${id}" style="--c:${col(c.owner)}">
    <div class="t">${esc(c.title)}</div>
    <div class="pf">${c.proof?'<b>Proof:</b> '+linkify(c.proof):'Proof: not yet'}</div>
    <div class="meta"><span class="who">${esc(p.name)}</span>${t?`<span class="tag">${esc(t.name)}</span>`:''}${NODES[c.node]?`<span class="tag">${esc(NODES[c.node])}</span>`:''}<span class="tag xp">${XP[c.size]} XP</span>${c.archived?`<span class="tag">Sprint ${c.sprint}</span>`:''}</div>
    ${c.archived?'':`<div class="acts">${act}<span class="mv">${i>0?`<button data-mv="${id}" data-d="-1" aria-label="Move left">‹</button>`:''}${i<3?`<button data-mv="${id}" data-d="1" aria-label="Move right">›</button>`:''}</span></div>`}</div>`;
}

function renderBoard(){
  const list=[...cards.values()].filter(c=>(showArch||!c.archived)&&inLane(c.owner)&&hit(c.title,c.proof,c.notes)).sort((a,b)=>a.ord-b.ord);
  $('board').innerHTML=COLS.map(([k,l])=>{const cs=list.filter(c=>c.col===k);
    return `<div class="col" data-c="${k}"><h3>${l}<span>${cs.length}</span></h3>${cs.map(cardHTML).join('')||`<div class="empty">${query?'No matches.':k==='proof'?'Cards wait here until a teammate checks the proof.':'Drop cards here.'}</div>`}</div>`}).join('');
}

function renderTech(){
  const list=[...tech.values()].filter(t=>inLane(t.owner)&&hit(t.name,t.notes,...t.caps.map(c=>c.t),...t.links.map(l=>l.t))).sort((a,b)=>a.owner.localeCompare(b.owner)||a.name.localeCompare(b.name));
  $('techs').innerHTML=list.map(t=>{const s=techScore(t),lv=techLevel(s),id=esc(t.id);
    return `<article class="tb" style="--c:${col(t.owner)}">
      <div class="hd"><h3>${esc(t.name)}</h3><span class="lvl">L${lv.n} ${lv.name}</span></div>
      <div class="small"><span class="who">${esc(P(t.owner).name)}</span>${NODES[t.node]?' · '+esc(NODES[t.node]):''} · ${s} pts${lv.next!=null?' · '+(lv.next-s)+' to next level':''}</div>
      <div class="track"><i style="width:${lv.pct}%;background:var(--c)"></i></div>
      ${t.caps.length?`<div class="caps">${t.caps.map((c,i)=>`<label><input type="checkbox" data-cap="${id}" data-i="${i}"${c.done?' checked':''}> <span>${esc(c.t)}</span></label>`).join('')}</div>`:''}
      ${t.links.length?`<ul class="links">${t.links.map(l=>`<li><a href="${esc(l.u)}" target="_blank" rel="noopener noreferrer">${esc(l.t||host(l.u))}</a> <span class="small">${esc(host(l.u))}</span></li>`).join('')}</ul>`:''}
      ${t.notes?`<p class="small">${esc(t.notes)}</p>`:''}
      <button class="edit" data-et="${id}">Edit</button></article>`}).join('')||`<div class="empty">${query?'No matches.':'No technologies yet. Add what you are learning, where from, and what you can already do with it.'}</div>`;
}

function renderTrees(){
  const st={};for(const c of cards.values()){const k=c.owner+'|'+c.node;if(c.col==='done')st[k]='on';else if(!c.archived&&st[k]!=='on')st[k]='wip'}
  const hex=(id,k,v)=>`<div class="hex ${st[id+'|'+k]||''}" title="${esc(v)}">${esc(v)}</div>`;
  $('trees').innerHTML=PIDS.filter(inLane).map(id=>{const p=P(id);
    const tiers=SHARED.map(([l,ns])=>`<div class="tier"><div class="lb">${l}</div><div class="hexes">${ns.map(([k,v])=>hex(id,k,v)).join('')}</div></div>`).join('');
    const brs=BR[p.track]?[BR[p.track]]:Object.values(BR);
    const br=brs.map(([l,ns])=>`<div class="tier"><div class="lb">${l}${BR[p.track]?'':' (try before picking a track)'}</div><div class="hexes">${ns.map(([k,v])=>hex(id,k,v)).join('')}</div></div>`).join('');
    return `<div class="tree" style="--c:${col(id)}"><h3>${esc(p.name)}</h3><div class="small">${Object.keys(NODES).filter(k=>st[id+'|'+k]==='on').length} of ${Object.keys(NODES).length} nodes unlocked</div>${tiers}${br}</div>`}).join('');
}

function buildRetro(){
  $('retro').innerHTML=RK.map(([k,l,h])=>`<div class="rbox"><h3>${l}</h3><p class="hint">${h}</p><div id="rl-${k}" style="display:grid;gap:6px"></div>
    <form data-rk="${k}"><input name="t" maxlength="${LIM.retro}" placeholder="Add a note" aria-label="Add to ${l}" autocomplete="off"><button>Add</button></form></div>`).join('');
}
function renderRetro(){
  const cur=retroSprint||meta.num,sel=$('retroSel');
  $('retroTitle').textContent='Sprint '+cur+' demo and retro';
  if(sel.options.length!==meta.num)opts(sel,Array.from({length:meta.num},(_,i)=>[String(meta.num-i),'Sprint '+(meta.num-i)+(i?'':' (current)')]));
  sel.value=String(cur);
  const a=document.activeElement;if(a&&a.closest&&a.closest('.rbox form')&&a.value)return; // don't redraw under someone typing
  for(const [k] of RK){
    const items=[...retro.values()].filter(r=>r.kind===k&&r.sprint===cur&&(filter==='all'||r.who===filter)&&hit(r.text)).sort((a,b)=>a.at-b.at);
    $('rl-'+k).innerHTML=items.map(r=>`<div class="ritem" style="--c:${col(r.who)}"><span>${r.who?'<b>'+esc(NAMES[r.who])+':</b> ':''}${esc(r.text)}</span><button data-rd="${esc(r.id)}" aria-label="Remove note">×</button></div>`).join('')||'<div class="empty">Nothing yet.</div>';
  }
}

function renderAll(){renderSprint();renderOps();renderBoard();renderTech();renderTrees();renderRetro()}

const VIEWS=['board','learn','skills','retro'];
function setView(v,remember){
  view=VIEWS.includes(v)?v:'board';
  for(const s of document.querySelectorAll('[data-view]'))s.hidden=s.dataset.view!==view;
  for(const b of document.querySelectorAll('[data-tab]'))b.setAttribute('aria-selected',String(b.dataset.tab===view));
  if(remember)history.replaceState(null,'','#'+view);
}

// ---------- character counters ----------
function counter(el){
  let c=el.nextElementSibling;if(!c||!c.classList.contains('cnt')){c=document.createElement('span');c.className='cnt';el.after(c)}
  if(el.id==='tCaps'){const lines=el.value.split('\n').filter(s=>s.trim());const long=lines.some(s=>s.length>LIM.cap);
    c.textContent=lines.length+' of '+MAXCAPS+' lines'+(long?' · a line is over '+LIM.cap+' characters':'');c.classList.toggle('hot',lines.length>MAXCAPS||long);return}
  const n=el.value.length,m=el.maxLength;c.textContent=n+' / '+m;c.classList.toggle('hot',n>=m*0.9);
}
const counts=root=>root.querySelectorAll('[data-count]').forEach(counter);
document.addEventListener('input',e=>{if(e.target.dataset&&'count' in e.target.dataset)counter(e.target)});

// ---------- cards ----------
function techOpts(owner,v){opts($('fTech'),[['','None'],...[...tech.values()].filter(t=>t.owner===owner).sort((a,b)=>a.name.localeCompare(b.name)).map(t=>[t.id,t.name])],tech.has(v)?v:'')}
function verifyBlock(owner){
  if(!me)return 'Pick who you are first, so the verification is signed.';
  if(me===owner)return 'A teammate has to verify your proof. Ask '+PIDS.filter(x=>x!==owner).map(x=>NAMES[x]).join(' or ')+' to click Verify proof.';
  return '';
}
function openCard(c,toCol,warn){
  editing=c?c.id:null;
  $('dlgTitle').textContent=c?(c.archived?'Card from sprint '+c.sprint:'Edit card'):'New card';
  $('fTitle').value=c?c.title:'';$('fProof').value=c?c.proof:'';$('fNotes').value=c?c.notes:'';
  opts($('fOwner'),PIDS.map(id=>[id,NAMES[id]]),c?c.owner:(filter!=='all'?filter:(me||'p1')));
  techOpts($('fOwner').value,c?c.tech:'');
  opts($('fCol'),COLS,toCol||(c?c.col:'backlog'));
  opts($('fNode'),[['','None'],...Object.entries(NODES)],c?c.node:'');
  $('fSize').value=c?c.size:'S';
  showWarn('fWarn',warn);
  $('fDel').hidden=!c;$('fDel').textContent='Delete';
  counts($('dlg'));$('dlg').showModal();(warn?$('fProof'):$('fTitle')).focus();
}
$('fOwner').onchange=()=>techOpts($('fOwner').value,'');
$('cardForm').addEventListener('submit',e=>{
  e.preventDefault();
  const old=editing?cards.get(editing):null;
  const title=clean($('fTitle').value),proof=clean($('fProof').value,true),notes=clean($('fNotes').value,true),owner=$('fOwner').value,colv=$('fCol').value;
  if(!title)return showWarn('fWarn','Write the goal first.');
  if((colv==='proof'||colv==='done')&&!proof){showWarn('fWarn','Add the proof of done before this card can move on.');$('fProof').focus();return}
  const toDone=colv==='done'&&(!old||old.col!=='done');
  if(toDone){const why=verifyBlock(owner);if(why){if(!me)askWho();return showWarn('fWarn',why)}}
  const c={...(old||{}),id:old?old.id:uid('c'),title,proof,notes,owner,col:colv,node:$('fNode').value,tech:$('fTech').value,size:$('fSize').value,sprint:old?old.sprint:meta.num};
  if(!old||old.col!==colv)c.ord=Date.now();
  if(toDone){c.verifiedBy=me;c.doneAt=ymd(new Date())}
  if(colv!=='done'){c.verifiedBy='';c.doneAt=''}
  if(colv==='done'&&c.verifiedBy===c.owner)return showWarn('fWarn','The person who verified this card cannot also own it.');
  $('dlg').close();save('cards',c.id,c);
});
$('fDel').onclick=()=>{
  const b=$('fDel');if(b.textContent==='Delete'){b.textContent='Click again to delete';return}
  const id=editing;$('dlg').close();if(id)remove('cards',id);
};
function move(id,dir){const c=cards.get(id);if(c){const n=COLS[CI[c.col]+dir];if(n)moveTo(id,n[0])}}
function moveTo(id,to){
  const c=cards.get(id);if(!c||c.col===to||c.archived)return;
  if((to==='proof'||to==='done')&&!c.proof){openCard(c,to,'Add the proof of done before this card can move on.');return}
  if(to==='done'){const why=verifyBlock(c.owner);if(why){if(!me)askWho();else note(why);return}}
  const n={...c,col:to,ord:Date.now(),verifiedBy:to==='done'?me:'',doneAt:to==='done'?ymd(new Date()):''};
  save('cards',id,n);
}

// ---------- learning stack ----------
function openTech(t){
  tedit=t?t.id:null;
  $('tTitle').textContent=t?'Edit technology':'New technology';
  $('tName').value=t?t.name:'';
  opts($('tOwner'),PIDS.map(id=>[id,NAMES[id]]),t?t.owner:(filter!=='all'?filter:(me||'p1')));
  opts($('tNode'),[['','None'],...Object.entries(NODES)],t?t.node:'');
  const ls=t?t.links:[];
  $('tLinks').innerHTML=Array.from({length:MAXLINKS},(_,i)=>`<div class="lrow"><input data-lt="${i}" maxlength="${LIM.ltitle}" placeholder="Title (optional)" aria-label="Link ${i+1} title" value="${esc(ls[i]?ls[i].t:'')}"><input data-lu="${i}" maxlength="${LIM.url}" inputmode="url" spellcheck="false" autocomplete="off" placeholder="https://" aria-label="Link ${i+1} address" value="${esc(ls[i]?ls[i].u:'')}"></div>`).join('');
  $('tCaps').value=t?t.caps.map(c=>c.t).join('\n'):'';
  $('tNotes').value=t?t.notes:'';
  showWarn('tWarn','');
  $('tDel').hidden=!t;$('tDel').textContent='Delete';
  counts($('tdlg'));$('tdlg').showModal();$('tName').focus();
}
$('techForm').addEventListener('submit',e=>{
  e.preventDefault();
  const warn=m=>showWarn('tWarn',m);
  const name=clean($('tName').value);if(!name)return warn('Give the technology a name.');
  const links=[];
  for(let i=0;i<MAXLINKS;i++){
    const t=clean($('tLinks').querySelector(`[data-lt="${i}"]`).value),u=$('tLinks').querySelector(`[data-lu="${i}"]`).value.trim();
    if(!t&&!u)continue;
    if(!u)return warn('Link '+(i+1)+' has a title but no address.');
    if(!okUrl(u))return warn('Link '+(i+1)+' needs a full address that starts with https://');
    links.push({t,u});
  }
  const lines=[...new Set($('tCaps').value.split('\n').map(s=>clean(s)).filter(Boolean))];
  if(lines.length>MAXCAPS)return warn('Up to '+MAXCAPS+' capabilities. Merge or remove some.');
  if(lines.some(s=>s.length>LIM.cap))return warn('Keep each capability under '+LIM.cap+' characters.');
  const old=tedit?tech.get(tedit):null,owner=$('tOwner').value;
  if((!old||old.owner!==owner)&&[...tech.values()].filter(t=>t.owner===owner).length>=MAXTECH)return warn('Each person can have up to '+MAXTECH+' technologies.');
  const prev=new Map((old?old.caps:[]).map(c=>[c.t,c.done]));
  const t={id:old?old.id:uid('t'),name,owner,node:$('tNode').value,links,caps:lines.map(s=>({t:s,done:!!prev.get(s)})),notes:clean($('tNotes').value,true)};
  $('tdlg').close();save('tech',t.id,t);
});
$('tDel').onclick=()=>{
  const b=$('tDel');if(b.textContent==='Delete'){b.textContent='Click again to delete';return}
  const id=tedit;$('tdlg').close();if(id)remove('tech',id);
};
document.addEventListener('change',e=>{
  const i=e.target;if(!i.dataset||!i.dataset.cap)return;
  const t=tech.get(i.dataset.cap);if(!t)return;
  save('tech',t.id,{...t,caps:t.caps.map((c,j)=>j===+i.dataset.i?{...c,done:i.checked}:c)});
});

// ---------- members ----------
function openPerson(id){pedit=id;const p=P(id);$('pTitle').textContent='Edit '+p.name;$('pRole').value=p.role;$('pTrack').value=p.track;$('pGoal').value=p.goal;counts($('pdlg'));$('pdlg').showModal();$('pRole').focus()}
$('personForm').addEventListener('submit',e=>{
  e.preventDefault();const id=pedit;$('pdlg').close();if(!id)return;
  save('people',id,{role:clean($('pRole').value),track:$('pTrack').value,goal:clean($('pGoal').value,true)});
});
function askWho(){
  $('whoBtns').innerHTML=PIDS.map(id=>`<button type="button" data-who="${id}" style="--c:${col(id)}">${esc(NAMES[id])}</button>`).join('');
  if(!$('wdlg').open)$('wdlg').showModal();
}
function setMe(v){me=PIDS.includes(v)?v:'';try{localStorage.setItem('opsMe',me)}catch(e){}renderOps();renderBoard()}

// ---------- events ----------
document.addEventListener('click',e=>{
  if(e.target.closest('a'))return;                       // let links open
  if(e.target.closest('[data-close]')){e.target.closest('dialog').close();return}
  const t=e.target.closest('button,[data-p],.card');if(!t)return;
  const d=t.dataset;
  if(d.who){setMe(d.who);$('wdlg').close();return}
  if(d.tab){setView(d.tab,true);return}
  if(d.ep){openPerson(d.ep);return}
  if(d.et){const x=tech.get(d.et);if(x)openTech(x);return}
  if(d.f){filter=d.f;renderAll();return}
  if(d.p&&!e.target.closest('button')){filter=filter===d.p?'all':d.p;renderAll();return}
  if(d.mv){move(d.mv,+d.d);return}
  if(d.v){moveTo(d.v,'done');return}
  if(d.rd){remove('retro',d.rd);return}
  if(t.classList.contains('card')){const c=cards.get(d.id);if(c)openCard(c)}
});
document.addEventListener('keydown',e=>{
  const t=e.target;if(e.key!=='Enter'||!t.classList)return;
  if(t.classList.contains('card')){const c=cards.get(t.dataset.id);if(c)openCard(c)}
  else if(t.classList.contains('op')){filter=filter===t.dataset.p?'all':t.dataset.p;renderAll()}
});
$('banner').onclick=()=>note('');
$('addCard').onclick=()=>openCard(null);
$('addTech').onclick=()=>openTech(null);
$('me').onchange=e=>setMe(e.target.value);
$('q').oninput=e=>{query=clean(e.target.value).toLowerCase();renderBoard();renderTech();renderRetro()};
$('arch').onchange=e=>{showArch=e.target.checked;renderBoard()};
$('retroSel').onchange=e=>{const v=+e.target.value;retroSprint=v===meta.num?0:v;renderRetro()};
window.addEventListener('hashchange',()=>setView(location.hash.slice(1)));

let dragId=null;
document.addEventListener('dragstart',e=>{const c=e.target.closest&&e.target.closest('.card');if(!c)return;dragId=c.dataset.id;e.dataTransfer.effectAllowed='move';try{e.dataTransfer.setData('text/plain',dragId)}catch(er){}});
document.addEventListener('dragover',e=>{const c=e.target.closest&&e.target.closest('.col');if(!c||!dragId)return;e.preventDefault();document.querySelectorAll('.col.over').forEach(x=>x!==c&&x.classList.remove('over'));c.classList.add('over')});
document.addEventListener('dragleave',e=>{const c=e.target.closest&&e.target.closest('.col');if(c&&!c.contains(e.relatedTarget))c.classList.remove('over')});
document.addEventListener('drop',e=>{const c=e.target.closest&&e.target.closest('.col');document.querySelectorAll('.col.over').forEach(x=>x.classList.remove('over'));if(!c||!dragId)return;e.preventDefault();const id=dragId;dragId=null;moveTo(id,c.dataset.c)});
document.addEventListener('dragend',()=>{dragId=null;document.querySelectorAll('.col.over').forEach(x=>x.classList.remove('over'))});

$('retro').addEventListener('submit',e=>{
  e.preventDefault();const f=e.target,i=f.querySelector('input'),text=clean(i.value);if(!text)return;
  const id=uid('r');i.value='';i.blur();
  save('retro',id,{kind:f.dataset.rk,text,who:me,sprint:retroSprint||meta.num,at:Date.now()});
});

$('sprintLen').onchange=e=>save('meta','m',{...meta,len:+e.target.value});
$('nextSprint').onclick=()=>{
  const b=$('nextSprint');
  if(b.dataset.arm!=='1'){b.dataset.arm='1';b.textContent='Archive Done and start sprint '+(meta.num+1)+'?';setTimeout(()=>{b.dataset.arm='';b.textContent='Start next sprint'},5000);return}
  b.dataset.arm='';b.textContent='Start next sprint';
  const list=[...cards.values()].filter(c=>c.col==='done'&&!c.archived).map(c=>['cards',c.id,{...c,archived:true}]);
  list.push(['meta','m',{...meta,num:meta.num+1,start:ymd(new Date())}]);
  retroSprint=0;saveMany(list);
};

$('exportBtn').onclick=()=>{
  const data={exported:new Date().toISOString(),sprint:meta,members:PIDS.map(P),cards:[...cards.values()],technologies:[...tech.values()],retro:[...retro.values()]};
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
  a.download='bootcamp-board-'+ymd(new Date())+'.json';document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1000);
};

// ---------- storage: Supabase (shared) or this browser only (demo) ----------
// config.js holds placeholders (__NAME__) that the deploy workflow or dev-server.js fill in.
const CFG=window.BOARD_CONFIG||{};
const UNFILLED=[CFG.supabaseUrl,CFG.supabaseAnonKey].some(v=>/^__\w+__$/.test(String(v||'')));
const BASE=UNFILLED?'':String(CFG.supabaseUrl||'').trim().replace(/\/+$/,'');
const KEY=UNFILLED?'':String(CFG.supabaseAnonKey||'').trim();
function keyIsSecret(k){
  if(/^sb_secret_/.test(k))return true;
  if(/^eyJ/.test(k)){try{return JSON.parse(atob(k.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))).role==='service_role'}catch(e){}}
  return false;
}
const SECRET=keyIsSecret(KEY);
const ONLINE=!SECRET&&/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(BASE)&&/^(eyJ[\w-]+\.[\w-]+\.[\w-]+|sb_publishable_[\w-]+)$/.test(KEY);
const CONFIG_MSG=SECRET?'Stop: config.js holds a SECRET key. Replace it with the anon or publishable key, and if this file was ever published, rotate the secret key in Supabase. The board stays in demo mode until then.'
  :UNFILLED?'Not connected: config.js still has its placeholders. Locally, start the page with "node dev-server.js"; online, it is filled in by the GitHub deploy. The board is in demo mode.'
  :(!ONLINE&&(BASE||KEY))?'config.js looks wrong (the Project URL must look like https://xxxx.supabase.co, the key like eyJ... or sb_publishable_...). The board is in demo mode.':'';

async function rpc(fn,body){
  const h={'Content-Type':'application/json',apikey:KEY};
  if(/^eyJ/.test(KEY))h.Authorization='Bearer '+KEY;     // legacy anon key; new publishable keys go in apikey only
  const ctl=new AbortController(),to=setTimeout(()=>ctl.abort(),15000);
  try{
    const r=await fetch(BASE+'/rest/v1/rpc/'+fn,{method:'POST',headers:h,body:JSON.stringify(body),signal:ctl.signal,cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'});
    const t=await r.text();
    if(!r.ok){let m=t;try{m=JSON.parse(t).message||t}catch(e){}throw new Error(String(m||'HTTP '+r.status).slice(0,200))}
    return t?JSON.parse(t):null;
  }finally{clearTimeout(to)}
}

// `store` is this device's copy of the database: short path -> compact record.
// Every change is applied to it first (so the page reacts instantly), then sent.
const store=new Map(),pending=new Set();
// Every local save or delete gets a stamp, so a sync reply that was requested before
// that change can't briefly bring the old version back.
const touched=new Map();let tick=0;
const FAST=4000,SLOW=30000,LOCALKEY='opsBoard2';
let tok='',online=true,loaded=false,busy=false,needFull=false,lastRev=0,lastSync=0,delay=FAST,timer=0;

function rebuild(){
  const c=new Map(),r=new Map(),tc=new Map(),p={};let m=null;
  for(const [path,d] of store){if(!d||typeof d!=='object')continue;const k=path[0],id=path.slice(2);
    if(k==='c')c.set(id,DEC.c(id,d));else if(k==='t')tc.set(id,DEC.t(id,d));else if(k==='r')r.set(id,DEC.r(id,d));
    else if(k==='p'&&PIDS.includes('p'+id))p['p'+id]=DEC.p(d);else if(path==='m')m=DEC.m(d)}
  cards=c;tech=tc;retro=r;people=p;if(m)meta=m;
  renderAll();$('seedBox').hidden=!(loaded&&store.size===0);
}
function loadLocal(){store.clear();try{const o=JSON.parse(localStorage.getItem(LOCALKEY)||'{}');for(const [p,v] of Object.entries(o))if(v&&typeof v==='object')store.set(p,v)}catch(e){}}
function persistLocal(){localStorage.setItem(LOCALKEY,JSON.stringify(Object.fromEntries(store)))}
function setStatus(){
  let t='Synced',k='ok';
  if(!ONLINE){t='Demo: saved in this browser only';k='demo'}else if(pending.size){t='Saving…';k='busy'}else if(!online){t='Offline, retrying';k='bad'}else if(!loaded){t='Loading…';k='busy'}
  $('sync').textContent=t;$('sync').dataset.s=k;
}
function fail(e){
  const m=String(e&&e.message||e);
  if(/bad session/.test(m)){lock('Your session has ended. Enter the password again.');return}
  note(/board is full/.test(m)?'The board is full: its size limit keeps it inside the free plan. Delete old cards, notes or technologies to make room.'
    :/^bad value: /.test(m)?'Not saved: '+m.slice(11)+'.'
    :/too long|bad value|bad path|bad item/.test(m)?'Not saved: a field is too long or has an unexpected value.'
    :'Could not save ('+m.slice(0,80)+'). The change was undone; try again.',true);
}
async function send(recs){
  recs.forEach(([p])=>pending.add(p));setStatus();let ok=true;
  try{
    if(ONLINE)await rpc('board_save',{p_tok:tok,p_items:recs});   // [[path, record or null to delete], ...]
    else persistLocal();
    delay=FAST;
  }catch(e){ok=false;fail(e)}
  finally{recs.forEach(([p])=>pending.delete(p));setStatus()}
  if(!ok&&ONLINE&&tok){needFull=true;sync(true)}         // undo: reload what the server really has
  return ok;
}
async function saveMany(list){
  const recs=list.map(([kind,id,obj])=>[pathOf(kind,id),JSON.parse(JSON.stringify(ENC[kind](obj)))]);
  if(store.size+recs.filter(([p])=>!store.has(p)).length>MAXDOCS){fail(new Error('board is full'));return false}
  recs.forEach(([p,r])=>{store.set(p,r);touched.set(p,++tick)});rebuild();
  let ok=true;for(let i=0;i<recs.length&&ok;i+=50)ok=await send(recs.slice(i,i+50));
  return ok;
}
const save=(kind,id,obj)=>saveMany([[kind,id,obj]]);
async function remove(kind,id){
  const p=pathOf(kind,id);if(!store.has(p))return;
  store.delete(p);touched.set(p,++tick);rebuild();
  return send([[p,null]]);
}
// Sync downloads only what changed since the last revision this device saw.
// A quiet board is checked every 4 s at first, slowing to every 30 s.
async function sync(full){
  if(!ONLINE||!tok||locked())return;
  if(busy){if(full)needFull=true;return}
  // A device that hasn't synced for 6 hours reloads everything (old deletion markers get cleared).
  full=full||needFull||Date.now()-lastSync>6*36e5;needFull=false;busy=true;clearTimeout(timer);
  const at=tick;                                          // local changes after this are newer than the reply
  const mine=p=>pending.has(p)||(touched.get(p)||0)>at;
  try{
    const rows=await rpc('board_sync',{p_tok:tok,p_since:full?0:lastRev});
    if(!Array.isArray(rows))throw new Error('unexpected reply');
    if(full){const keep=[...store.keys()].filter(mine).map(p=>[p,store.get(p)]);store.clear();lastRev=0;keep.forEach(([p,v])=>store.set(p,v))}
    let changed=full;
    for(const x of rows){lastRev=Math.max(lastRev,+x.rev||0);if(mine(x.path))continue;changed=true;if(x.data==null)store.delete(x.path);else store.set(x.path,x.data)}
    for(const [p,t] of touched)if(t<=at)touched.delete(p);
    online=true;loaded=true;lastSync=Date.now();
    if(changed)rebuild();
    delay=rows.length?FAST:Math.min(SLOW,Math.round(delay*1.5));
  }catch(e){
    if(/bad session/.test(e.message)){busy=false;lock('Your session has ended. Enter the password again.');return}
    online=false;delay=Math.min(SLOW,delay*2);if(full)needFull=true;
  }finally{busy=false;setStatus();schedule()}
}
function schedule(){clearTimeout(timer);if(ONLINE&&tok&&!locked()&&document.visibilityState==='visible')timer=setTimeout(()=>sync(false),delay)}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'){delay=FAST;sync(false)}else clearTimeout(timer)});

// ---------- sign-in: the password is exchanged for a session token ----------
const locked=()=>document.body.classList.contains('locked');
function lock(msg){
  tok='';try{localStorage.removeItem('opsTok');sessionStorage.removeItem('opsTok')}catch(e){}
  clearTimeout(timer);store.clear();pending.clear();touched.clear();lastRev=0;lastSync=0;loaded=false;
  cards=new Map();retro=new Map();tech=new Map();people={};
  document.querySelectorAll('dialog[open]').forEach(d=>d.close());
  document.body.classList.add('locked');
  showWarn('gErr',msg);$('gPw').value='';$('gPw').focus();
}
function unlock(){
  document.body.classList.remove('locked');
  if(ONLINE){delay=FAST;sync(true)}else{loadLocal();loaded=true;rebuild()}
  setStatus();if(!me)askWho();
}
$('gateForm').addEventListener('submit',async e=>{
  e.preventDefault();const v=$('gPw').value,b=$('gBtn');if(!v)return;
  b.disabled=true;b.textContent='Checking…';showWarn('gErr','');
  try{
    const t=await rpc('board_login',{p_pw:v,p_remember:$('gRem').checked});
    if(typeof t!=='string'||!/^[0-9a-f]{48}$/.test(t)){showWarn('gErr','Wrong password.');$('gPw').select();return}
    tok=t;try{($('gRem').checked?localStorage:sessionStorage).setItem('opsTok',tok)}catch(er){}
    $('gPw').value='';unlock();
  }catch(er){showWarn('gErr',/too many attempts/.test(er.message)?'Too many wrong passwords. Wait 10 minutes and try again.':'Cannot reach the board right now. Try again in a moment.')}
  finally{b.disabled=false;b.textContent='Unlock'}
});
$('lockBtn').onclick=async()=>{const t=tok;lock('');if(t)try{await rpc('board_logout',{p_tok:t})}catch(e){}};
$('lockBtn').hidden=!ONLINE;

// ---------- starter content for a brand-new board ----------
function seedList(){
  const L=[['meta','m',{num:1,start:ymd(new Date()),len:14}],
    ['people','p1',{role:'Software engineer',track:'appsec',goal:"By the end of sprint 1, I will add secret and dependency scanning to one real repo's CI, proven when the PRs are merged by a reviewer and the findings count is shared."}],
    ['people','p2',{role:'System administrator',track:'blue',goal:'By the end of sprint 1, I will harden one server with Lynis against a CIS benchmark, proven when my lead approves the change and the hardening score goes up.'}],
    ['people','p3',{role:'',track:'undecided',goal:''}]];
  const cs={};
  [["y1","p1","Set up home lab: Kali and Ubuntu VMs","linux","S","Phase 0 for everyone"],["y2","p1","Pick one real repo and get the team's OK to add security checks","cicd","S",""],["y3","p1","Add gitleaks secret scanning to CI","cicd","M","Proof idea: merged PR link and first run result"],["y4","p1","Add Trivy or Dependabot dependency scanning","cicd","M","Proof idea: merged PR and findings count"],["y5","p1","Add Semgrep SAST and triage the findings","owasp","M","Next sprint candidate: fix the top 3 findings"],
   ["s1","p2","Set up home lab: Kali and Ubuntu VMs","linux","S","Phase 0 for everyone"],["s2","p2","Pick a target server and get lead approval","harden","S","Anything at work needs a manager's OK first"],["s3","p2","Run a Lynis baseline and record the hardening index","harden","S",""],["s4","p2","Apply top CIS fixes: SSH, users, services","harden","L","Proof idea: change ticket or config diff"],["s5","p2","Re-run Lynis and compare scores","harden","M",""],
   ["t1","p3","Set up home lab: Kali and Ubuntu VMs","linux","S","Phase 0 for everyone"],["t2","p3","Do one TryHackMe Pre Security room as a level check","net","S",""],["t3","p3","Write my sprint goal with the group","grc","S","Options: SOC Level 1 module plus a log write-up, or an account security audit"]]
  .forEach(([id,owner,title,node,size,notes],i)=>{cs[id]={id,title,proof:'',notes,owner,col:'backlog',node,size,sprint:1,ord:i+1,tech:''}});
  [["ygl","p1","Secret scanning: gitleaks","cicd",[["gitleaks","https://github.com/gitleaks/gitleaks"]],["I can scan a repo and its history for secrets","I can run gitleaks in a CI pipeline","I can triage a finding and rotate a leaked secret"],["y3"]],
   ["ytv","p1","Dependency scanning: Trivy","cicd",[["Trivy","https://github.com/aquasecurity/trivy"]],["I can scan a project's dependencies for known CVEs","I can judge a CVE's severity and pick the fixed version"],["y4"]],
   ["ysg","p1","SAST: Semgrep","owasp",[["Semgrep docs","https://semgrep.dev/docs/"],["OWASP Top 10","https://owasp.org/www-project-top-ten/"]],["I can run Semgrep with a standard ruleset","I can tell a real finding from a false positive"],["y5"]],
   ["sly","p2","Linux hardening: Lynis and CIS","harden",[["Lynis","https://github.com/CISOfy/lynis"],["CIS Benchmarks","https://www.cisecurity.org/cis-benchmarks"]],["I can run a Lynis audit and read the hardening index","I can harden an SSH configuration","I can turn off unused services safely"],["s3","s4","s5"]],
   ["bnt","p3","Networking basics","net",[["TryHackMe","https://tryhackme.com/"]],["I can explain TCP/IP and the OSI model","I can read a basic packet capture"],["t2"]]]
  .forEach(([id,owner,name,node,links,caps,linked])=>{L.push(['tech',id,{name,owner,node,notes:'',links:links.map(([t,u])=>({t,u})),caps:caps.map(t=>({t,done:false}))}]);linked.forEach(c=>{cs[c].tech=id})});
  for(const c of Object.values(cs))L.push(['cards',c.id,c]);
  return L;
}
$('seedBtn').onclick=async()=>{const b=$('seedBtn');b.disabled=true;b.textContent='Loading…';await saveMany(seedList());b.disabled=false;b.textContent='Load starter cards'};

// ---------- start ----------
for(const [id,k] of [['fTitle','title'],['fProof','proof'],['fNotes','notes'],['pRole','role'],['pGoal','goal'],['tName','tname'],['tNotes','tnotes'],['gPw','pw'],['q','q']])$(id).maxLength=LIM[k];
$('tCaps').maxLength=MAXCAPS*(LIM.cap+1);
$('gTeam').textContent='Private board for '+NAMES.p1+', '+NAMES.p2+' and '+NAMES.p3+'. Enter the team password.';
buildRetro();setView(location.hash.slice(1));
if(CONFIG_MSG)note(CONFIG_MSG,true);
try{tok=localStorage.getItem('opsTok')||sessionStorage.getItem('opsTok')||''}catch(e){}
if(!/^[0-9a-f]{48}$/.test(tok))tok='';
setStatus();
if(!ONLINE||tok)unlock();else lock('');
}
