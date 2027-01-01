{
// Reader for one bought slot. The lessons come from open_slot() on the server; nothing of them is in this file.
const M=document.getElementById('m'), $=(s,r=M)=>r.querySelector(s), $$=(s,r=M)=>[...r.querySelectorAll(s)];
const bn=n=>String(n).replace(/\d/g,d=>'০১২৩৪৫৬৭৮৯'[d]);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const md=s=>esc(s).replace(/~([^~]+)~/g,'<code>$1</code>').replace(/\*\*([^*]+)\*\*/g,'<b style="color:var(--red);font-weight:400">$1</b>');
const LET=['ক','খ','গ','ঘ'];
const IT=['i ও ii','i ও iii','ii ও iii','i, ii ও iii'];
const SID=new URLSearchParams(location.search).get('slot')||'';
let DATA=null,LESSONS=[],LAB=[],TASKS=[],HINTS=[],MCQ=[],QUICK=[],CQ=[],TOP=[],ITEMS=[];
const KIND={video:'ভিডিও',book:'বই',note:'নোট',mindmap:'মাইন্ড ম্যাপ',bundle:'ফোল্ডার'};
const topic=id=>(TOP.find(x=>x[0]===id)||[id,''])[1], has=id=>LESSONS.some(l=>l.id===id), tl=id=>has(id)?`<a href="#lesson-${id}">${topic(id)}</a>`:topic(id);
const shuf=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]]}return a};

// progress sits in this browser; a short summary also goes to the teacher
let KEY='',S={done:{},mcq:{},tests:[],tasks:{},cq:{},lab:null,task:{},test:null},syncT=0;
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}clearTimeout(syncT);syncT=setTimeout(sync,4000)};
function pct(){const u=[[LESSONS.length,LESSONS.filter(l=>S.done[l.id]).length],[TASKS.length,Object.keys(S.tasks).length],[CQ.length,CQ.filter((c,i)=>S.cq['s'+i]).length],QUICK.length?[0,0]:[MCQ.length,Object.keys(S.mcq).length]];const n=u.reduce((a,x)=>a+x[0],0);return n?Math.min(100,Math.round(u.reduce((a,x)=>a+x[1],0)*100/n)):0}
function sync(){clearTimeout(syncT);if(!DATA)return;sb.rpc('save_slot_progress',{p_slot:SID,p_pct:pct(),p_best:S.tests.length?Math.max(...S.tests.map(t=>Math.round(t.s*100/t.n))):null,p_tests:S.tests.length}).then(()=>{},()=>{})}
// ---- কোড চালানো: ফ্রেমে স্ক্রিপ্ট বন্ধ ----
const parse=c=>new DOMParser().parseFromString(c,'text/html');
function pic(name,w,h){w=parseInt(w)||220;h=parseInt(h)||140;return 'data:image/svg+xml,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><rect width="${w}" height="${h}" fill="#cfe3ee"/><circle cx="${w*.8}" cy="${h*.24}" r="${Math.min(w,h)*.1}" fill="#f4b73b"/><path d="M0 ${h} L${w*.35} ${h*.38} L${w*.6} ${h*.75} L${w*.76} ${h*.52} L${w} ${h} Z" fill="#4b8b6b"/><text x="${w/2}" y="${h*.94}" text-anchor="middle" font-size="${Math.min(15,w/8)}" font-family="sans-serif" fill="#fff">${esc(name)}</text></svg>`)}
function run(code,box,grow){
 const d=parse(code), t=d.querySelector('title');
 d.querySelectorAll('script,iframe,object,embed,base,link,meta[http-equiv]').forEach(e=>e.remove());
 d.querySelectorAll('img').forEach(i=>i.setAttribute('src',pic((i.getAttribute('src')||'?').split('/').pop(),i.getAttribute('width'),i.getAttribute('height'))));
 d.querySelectorAll('a[href]').forEach(a=>{a.title=a.getAttribute('href');a.setAttribute('href','#');a.removeAttribute('target')});
 box.innerHTML='<div class="tb"><span></span></div><iframe sandbox="allow-same-origin" title="আউটপুট"></iframe>';
 box.querySelector('span').textContent=(t&&t.textContent.trim())||'mypage.html';
 const f=box.querySelector('iframe');
 if(grow){f.height=130;f.onload=()=>{try{f.height=Math.min(360,Math.max(90,f.contentDocument.documentElement.offsetHeight+18))}catch(e){}}}
 f.srcdoc='<!DOCTYPE html>'+d.documentElement.outerHTML;
}
const hi=c=>esc(c).replace(/&lt;!--[\s\S]*?--&gt;|&lt;\/?[!a-zA-Z][^]*?&gt;/g,m=>m.startsWith('&lt;!--')?`<span class="cm">${m}</span>`:`<span class="tg">${m.replace(/=(&quot;.*?&quot;)/g,'=<span class="av">$1</span>')}</span>`);
const codeBlock=c=>`<div class="cb"><div class="bar"><b>কোড ও আউটপুট</b><button type="button" data-lab>নিজে বদলে দেখো</button></div><pre>${hi(c)}</pre><div class="br"></div></div>`;
function wireCode(r=M){$$('.cb',r).forEach(b=>{const c=$('pre',b).textContent;run(c,$('.br',b),1);$('[data-lab]',b).onclick=()=>{S.lab=c;save();mode='free';location.hash='lab'}})}
const table=(h,rows)=>`<div class="tw" tabindex="0"><table><thead><tr>${h.map(x=>`<th>${md(x)}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map(x=>`<td>${md(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;

// ---- চিত্র ----
const node=(x,y,w,t,s,f='var(--soft)')=>`<rect x="${x}" y="${y}" width="${w}" height="56" rx="9" fill="${f}" stroke="var(--line)"/><text x="${x+w/2}" y="${y+(s?25:34)}" text-anchor="middle" font-size="17">${t}</text>${s?`<text x="${x+w/2}" y="${y+45}" text-anchor="middle" font-size="13.5" style="fill:var(--mut)">${s}</text>`:''}`;
const DEF='<defs><marker id="ar" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="var(--mut)"/></marker></defs>';
const ln=(a,b,c,d)=>`<path d="M${a} ${b}L${c} ${d}" stroke="var(--mut)" stroke-width="1.6" marker-end="url(#ar)" fill="none"/>`;
const net=`${DEF}${node(10,150,120,'ব্রাউজার','ক্লায়েন্ট')}${node(190,20,150,'DNS সার্ভার','নাম থেকে IP')}${node(190,150,150,'ওয়েব সার্ভার','')}${node(190,280,150,'ডেটাবেজ','তথ্যের ভান্ডার')}`;
const flowSvg=`<svg viewBox="0 0 350 350" style="max-width:430px;margin:auto" role="img" aria-label="ব্রাউজার, DNS, ওয়েব সার্ভার ও ডেটাবেজের প্রবাহচিত্র">${net}${ln(62,148,186,50)}${ln(188,68,92,146)}${ln(132,170,186,170)}${ln(188,190,134,190)}${ln(250,208,250,276)}${ln(280,278,280,210)}
${[[108,96,'১'],[152,104,'২'],[160,162,'৩'],[160,212,'৬'],[238,248,'৪'],[292,248,'৫']].map(([x,y,t])=>`<circle cx="${x}" cy="${y-5}" r="11" fill="var(--field)"/><text x="${x}" y="${y}" text-anchor="middle" font-size="14" style="fill:#fff">${t}</text>`).join('')}</svg>`;
const DS=[['তুমি ব্রাউজারে লিখলে ~www.example.com~।',70,150],['ব্রাউজার DNS সার্ভারকে জিজ্ঞেস করল: এই নামের নম্বর কত?',265,48],['DNS সার্ভার নামের বিপরীতে IP ঠিকানা ফেরত দিল।',70,178],['ব্রাউজার সেই IP ঠিকানার ওয়েব সার্ভারে রিকোয়েস্ট পাঠাল।',265,178],['সার্ভার দরকারি তথ্য ডেটাবেজ থেকে আনল।',265,308],['সার্ভার পেজ তৈরি করে রেসপন্স পাঠাল, আর ব্রাউজার পেজটি দেখাল।',70,178]];
const FIG={
 dns:()=>`<div class="fig" data-dns><svg viewBox="0 0 350 350" style="max-width:430px;margin:auto" role="img" aria-label="নাম লেখা থেকে পেজ খোলা পর্যন্ত ছয় ধাপ">${net}${ln(62,148,186,50)}${ln(132,178,186,178)}${ln(265,208,265,276)}<circle r="13" fill="var(--field)" stroke="#fff" stroke-width="3" style="transition:transform .7s"/></svg><p aria-live="polite"></p><div class="row"><button class="btn o" type="button">আগের ধাপ</button><button class="btn" type="button">পরের ধাপ</button><span class="mut"></span></div></div>`,
 tree:()=>`<div class="fig"><svg viewBox="0 0 340 210" style="max-width:520px;margin:auto" role="img" aria-label="হোমপেজ থেকে তিনটি পেজ">${DEF}${node(100,8,140,'হোমপেজ','index.html','var(--zeb)')}${ln(140,64,62,116)}${ln(170,64,170,116)}${ln(200,64,278,116)}${node(6,120,104,'About us','পরিচিতি')}${node(118,120,104,'Contact us','যোগাযোগ')}${node(230,120,104,'FAQ','প্রশ্নোত্তর')}</svg></div>`,
 anat:()=>`<div class="fig"><div class="anat"><span style="background:var(--bad)"><code>&lt;a</code>শুরুর ট্যাগ</span><span style="background:var(--soft)"><code>href</code>অ্যাট্রিবিউটের নাম</span><span style="background:var(--soft)"><code>="notice.html"&gt;</code>অ্যাট্রিবিউটের মান</span><span style="background:var(--okb)"><code>Notice</code>কনটেন্ট</span><span style="background:var(--bad)"><code>&lt;/a&gt;</code>শেষের ট্যাগ</span></div></div>`,
 box:()=>`<div class="fig"><svg viewBox="0 0 340 220" style="max-width:480px;margin:auto" role="img" aria-label="margin, border, padding ও কনটেন্টের অবস্থান"><rect x="2" y="2" width="336" height="216" rx="6" fill="var(--soft)" stroke="var(--mut)" stroke-dasharray="6 5"/><text x="170" y="25" text-anchor="middle" font-size="16">margin (বাইরের ফাঁক)</text><rect x="38" y="38" width="264" height="144" fill="var(--zeb)" stroke="var(--field)" stroke-width="6"/><text x="170" y="64" text-anchor="middle" font-size="16">padding (ভেতরের ফাঁক)</text><rect x="86" y="80" width="168" height="62" fill="var(--bg)" stroke="var(--line)"/><text x="170" y="117" text-anchor="middle" font-size="18">কনটেন্ট</text><text x="170" y="206" text-anchor="middle" font-size="16" style="fill:var(--red)">লাল রেখাটি border</text></svg></div>`,
 wire:()=>`<div class="fig"><svg viewBox="0 0 340 236" style="max-width:480px;margin:auto" role="img" aria-label="কলেজ সাইটের ওয়্যারফ্রেম"><g fill="none" stroke="var(--ink)" stroke-width="1.8"><rect x="3" y="3" width="334" height="230" rx="4"/><rect x="14" y="14" width="60" height="36"/><path d="M3 60H337M3 200H337"/><rect x="14" y="72" width="204" height="60"/><path d="M14 72L218 132M218 72L14 132M14 148H218M14 162H200M14 176H170"/><rect x="232" y="72" width="94" height="112"/><rect x="242" y="98" width="74" height="18"/><rect x="242" y="124" width="74" height="18"/></g><rect x="242" y="152" width="74" height="22" fill="var(--field)"/><g font-size="14" text-anchor="middle"><text x="44" y="37">লোগো</text><text x="120" y="37">হোম</text><text x="178" y="37">নোটিশ</text><text x="240" y="37">ফলাফল</text><text x="300" y="37">যোগাযোগ</text><text x="279" y="90">লগইন</text><text x="279" y="167" style="fill:#fff">প্রবেশ</text><text x="170" y="221">ফুটার: ঠিকানা ও ফোন</text></g></svg></div>`
};
function wireDns(){const f=$('[data-dns]');if(!f)return;let i=0;const c=f.querySelector('svg>circle'),[a,b]=$$('button',f);const go=()=>{const s=DS[i];c.style.transform=`translate(${s[1]}px,${s[2]}px)`;$('p',f).innerHTML=md(s[0]);$('.row span',f).textContent=`ধাপ ${bn(i+1)}/${bn(DS.length)}`;a.disabled=!i;b.textContent=i===DS.length-1?'আবার শুরু':'পরের ধাপ'};a.onclick=()=>{i--;go()};b.onclick=()=>{i=(i+1)%DS.length;go()};go()}

// ---- MCQ ----
function optsOf(i){const o=MCQ[i][4];return Array.isArray(o)?o.map((t,k)=>({t,ok:k===0})):IT.map((t,k)=>({t,ok:k===o}))}
const order=(i,at)=>{if(!Array.isArray(MCQ[i][4]))return[0,1,2,3];const w=shuf([1,2,3]);const p=at??(Math.random()*4|0);w.splice(p,0,0);return w};
const fixed=i=>Array.isArray(MCQ[i][4])?-1:MCQ[i][4];
const note=(i,ok)=>{const m=S.mcq[i]||(S.mcq[i]=[0,0]);m[ok?0:1]++;m[2]=ok?1:0;save()};
const qBody=(i,ord,stim=1)=>`${stim&&MCQ[i][2]?`<div class="stim">${md(MCQ[i][2])}</div>`:''}`;
const qOpts=(i,ord)=>`<div class="opt">${ord.map((k,p)=>`<button type="button" data-k="${k}"><i>${LET[p]}</i><span>${md(optsOf(i)[k].t)}</span></button>`).join('')}</div>`;
function reveal(box,i,k){const o=optsOf(i);$$('.opt button',box).forEach(b=>{b.disabled=true;if(o[b.dataset.k].ok)b.classList.add('ok');else if(+b.dataset.k===k)b.classList.add('no')});const e=document.createElement('div');const ok=k!=null&&o[k].ok;e.className='ex'+(ok?'':' n');e.innerHTML=`${k==null?'উত্তর দাওনি। ':ok?'ঠিক হয়েছে। ':'ভুল হয়েছে। '}${md(MCQ[i][5])}`;box.append(e)}
function quick(box,i,then){const ord=order(i);box.innerHTML=`${qBody(i)}<p>${md(MCQ[i][3])}</p>${qOpts(i,ord)}`;$$('.opt button',box).forEach(b=>b.onclick=()=>{const k=+b.dataset.k;note(i,optsOf(i)[k].ok);reveal(box,i,k);then&&then()})}

// ---- পাতা ----
function home(){
 const n=LESSONS.filter(l=>S.done[l.id]).length,c=[];
 if(LAB.length+TASKS.length)c.push(['lab',LAB.length+TASKS.length,'কোডের উদাহরণ ও চ্যালেঞ্জ']);if(CQ.length)c.push(['cq-1',CQ.length,'সৃজনশীল প্রশ্ন']);if(HINTS.length)c.push(['hints',HINTS.length,'উদ্দীপকের ইঙ্গিত']);if(!QUICK.length&&MCQ.length)c.push(['mcq',MCQ.length,'MCQ, ব্যাখ্যাসহ']);
 M.innerHTML=`<section class="sec"><div class="w"><h1 style="font-size:clamp(29px,4.4vw,42px)">${esc(DATA.title)}</h1><p class="mut" style="font-size:19px;margin-top:8px">${esc(DATA.summary||'')}</p>
 ${LESSONS.length?`<p>${n?`${bn(LESSONS.length)}টি পাঠের ${bn(n)}টি শেষ।`:''}</p><ol class="les">${LESSONS.map(l=>`<li><a href="#lesson-${l.id}"><b>${bn(l.id)}</b><span>${l.t}</span><small class="${S.done[l.id]?'d':''}">${S.done[l.id]?'শেষ':bn(l.min)+' মিনিট'}</small></a></li>`).join('')}</ol>`:''}
 ${ITEMS.length?`<h2 style="margin-top:30px">ভিডিও ও ফাইল</h2><ul class="files">${ITEMS.map(i=>`<li><a href="course.html?id=${DATA.course}&item=${i.id}&one=1"><span>${esc(i.title)}</span><small class="mut">${KIND[i.kind]||''}</small></a></li>`).join('')}</ul>`:''}
 ${!LESSONS.length&&!c.length&&!ITEMS.length?'<p>এই স্লটের পড়া শীঘ্রই যোগ হবে।</p>':''}</div></section>${c.length?`<section class="sec do"><div class="w"><div class="g">${c.map(x=>`<a href="#${x[0]}"><strong>${bn(x[1])}</strong><span>${x[2]}</span></a>`).join('')}${!QUICK.length&&MCQ.length>=10?'<a href="#test"><strong>'+bn(Math.min(25,MCQ.length))+'</strong><span>নম্বরের মডেল টেস্ট</span></a>':''}</div></div></section>`:''}`;
}
function lesson(id){
 const at=Math.max(0,LESSONS.findIndex(l=>l.id===id)),L=LESSONS[at];if(!L)return home();id=L.id;const pv=LESSONS[at-1],nx=LESSONS[at+1];
 const B={p:b=>`<p>${md(b[1])}</p>`,h:b=>`<h2>${md(b[1])}</h2>`,t:b=>table(b[1],b[2]),code:b=>codeBlock(b[1]),tip:b=>`<div class="note"><b>পরীক্ষায় লিখতে</b>${md(b[1])}</div>`,warn:b=>`<div class="note x"><b>গুলিয়ে ফেলো না</b>${md(b[1])}</div>`,ol:b=>`<ol>${b[1].map(x=>`<li>${md(x)}</li>`).join('')}</ol>`};
 const qs=shuf(MCQ.map((m,i)=>i).filter(i=>MCQ[i][0]===id)).slice(0,3);
 M.innerHTML=`<div class="w two"><aside class="side" aria-label="পাঠের তালিকা">${LESSONS.map(l=>`<a href="#lesson-${l.id}" class="${l.id===id?'on':''} ${S.done[l.id]?'d':''}">${bn(l.id)}. ${l.t}</a>`).join('')}</aside>
 <article class="art"><h1>${L.t}</h1><div class="meta">বইয়ের পৃষ্ঠা ${L.pg}, পড়তে ${bn(L.min)} মিনিট</div>${L.b.map(b=>B[b[0]]?B[b[0]](b):FIG[b[0]]()).join('')}
 ${qs.length?'<h2>বুঝেছ কি না দেখো</h2>':''}${qs.map(i=>`<div class="q" data-q="${i}"></div>`).join('')}
 <div class="row" style="margin-top:20px"><button class="btn" id="dn" type="button">${S.done[id]?'আবার বাকি হিসেবে রাখো':'এই পাঠ শেষ'}</button>${pv?`<a class="btn o" href="#lesson-${pv.id}">আগের পাঠ</a>`:''}${nx?`<a class="btn o" href="#lesson-${nx.id}">পরের পাঠ</a>`:''}</div></article></div>`;
 wireCode();wireDns();$$('[data-q]').forEach(b=>quick(b,+b.dataset.q));
 $('#dn').onclick=()=>{if(S.done[id]){delete S.done[id];save();lesson(id)}else{S.done[id]=1;save();location.hash=nx?'lesson-'+nx.id:'progress'}};
 const on=$('.side .on');if(on&&innerWidth<900)on.parentNode.scrollLeft=on.offsetLeft-20;
}
let mode='free', ti=0;
// one check of a challenge, written as data
const flat=e=>(e&&e.textContent||'').replace(/\s+/g,'');
function rule(r,d){
 if(r.css)return [...d.querySelectorAll('style')].some(s=>new RegExp('(^|[\\s,}])'+r.css+'\\s*\\{[^}]*'+r.p+'\\s*:\\s*'+r.v,'i').test(s.textContent));
 if(r.row){const x=d.querySelectorAll('tr')[r.row-1];return !!x&&x.cells.length===r.cells&&(!r.t||flat(x)===r.t)}
 const l=[...d.querySelectorAll(r.s)];
 if(r.plain)return l.length>Math.max(...r.plain)&&r.plain.every(i=>!l[i].getAttribute('style'));
 if(r.p)return !!l[r.i]&&l[r.i].style.getPropertyValue(r.p)===r.v;
 if(r.min)return l.length>=r.min;
 return l.some(e=>(!r.t||flat(e)===r.t)&&(!r.in||(e.querySelectorAll(r.in).length===(r.n||1)&&(!r.it||flat(e.querySelector(r.in))===r.it))))}
function labPage(){
 if(!TASKS.length)mode='free';const free=mode==='free';
 M.innerHTML=`<div class="w sec"><h1 style="font-size:36px">HTML ল্যাব</h1><div class="tab" ${TASKS.length?'':'hidden'}><button type="button" data-m="free" class="${free?'on':''}">নিজের মতো লেখো</button><button type="button" data-m="task" class="${free?'':'on'}">চ্যালেঞ্জ</button></div>
 <div style="margin-top:18px">${free?`<label class="row" ${LAB.length?'':'hidden'}>উদাহরণ <select id="pick"><option value="">বেছে নাও</option>${LAB.map((l,i)=>`<option value="${i}">${l[0]}</option>`).join('')}</select></label>`:`<label class="row">চ্যালেঞ্জ <select id="tk">${TASKS.map((t,i)=>`<option value="${i}" ${i===ti?'selected':''}>${bn(i+1)}. ${t.t}${S.tasks[i]?' (হয়েছে)':''}</option>`).join('')}</select></label><div class="stim" style="margin-top:14px">${md(TASKS[ti].d)}</div>`}</div>
 <div class="lab"><textarea class="ed" id="ed" rows="15" spellcheck="false" autocapitalize="off" autocomplete="off" aria-label="HTML কোড"></textarea><div class="br"></div></div>
 ${free?'<p class="mut">ছবির নাম যা-ই লেখো, এখানে একটি নমুনা ছবি দেখাবে। লিংকে ক্লিক করলে অন্য পেজে যাবে না।</p>':'<div class="row"><button class="btn" id="ck" type="button">পরীক্ষা করো</button><button class="btn o" id="rs" type="button">নতুন করে শুরু</button><button class="btn o" id="so" type="button">সমাধান দেখো</button></div><div id="res" aria-live="polite"></div>'}</div>`;
 const ed=$('#ed'), go=()=>run(ed.value,$('.lab .br'));
 ed.value=free?(S.lab??(LAB[0]?LAB[0][1]:'<h1>Hello</h1>')):(S.task[ti]??TASKS[ti].s);let t;
 const put=()=>{if(free)S.lab=ed.value;else S.task[ti]=ed.value;save()};
 ed.oninput=()=>{put();clearTimeout(t);t=setTimeout(go,300)};go();
 $$('[data-m]').forEach(b=>b.onclick=()=>{mode=b.dataset.m;labPage()});
 if(free)$('#pick').onchange=e=>{if(e.target.value==='')return;ed.value=LAB[e.target.value][1];put();go()};
 else{
  $('#tk').onchange=e=>{ti=+e.target.value;labPage()};
  $('#rs').onclick=()=>{ed.value=TASKS[ti].s;put();go();$('#res').innerHTML=''};
  $('#so').onclick=()=>{$('#res').innerHTML=`<div class="ans"><p>নমুনা সমাধান</p><pre>${hi(TASKS[ti].a)}</pre></div>`};
  $('#ck').onclick=()=>{const d=parse(ed.value),r=TASKS[ti].c.map(([n,f])=>{let y=false;try{y=rule(f,d)}catch(e){}return[n,y]}),all=r.every(x=>x[1]);if(all){S.tasks[ti]=1;save()}
   $('#res').innerHTML=`<ul class="chk">${r.map(([n,y])=>`<li class="${y?'y':''}">${y?'ঠিক আছে':'বাকি'}: ${n}</li>`).join('')}</ul>${all?`<p>চ্যালেঞ্জটি হয়ে গেছে।</p>${ti<TASKS.length-1?'<button class="btn" type="button" id="nx">পরের চ্যালেঞ্জ</button>':''}`:''}`;const x=$('#nx');if(x)x.onclick=()=>{ti++;labPage()}};
 }
}
function visual(v,b){if(!v)return b.remove();
 if(v.fig==='flow')b.innerHTML=flowSvg;
 else if(v.bars){const mx=Math.max(...v.bars.map(x=>x[1]),1),n=v.bars.length,w=340/n;b.innerHTML=`<svg viewBox="0 0 360 230" style="display:block;width:100%;max-width:520px;margin:auto" role="img" aria-label="${esc(v.bars.map(x=>x[0]+' '+bn(x[1])).join(', '))}"><text x="8" y="16" font-size="14">${esc(v.label||'')}</text><path d="M8 196H352" stroke="var(--mut)"/>${v.bars.map(([m,y],i)=>{const h=y/mx*155,x=10+i*w+w/2;return `<rect x="${x-w*.33}" y="${196-h}" width="${w*.66}" height="${h}" fill="var(--field)"/><text x="${x}" y="${190-h}" text-anchor="middle" font-size="14">${bn(y)}</text><text x="${x}" y="216" text-anchor="middle" font-size="14">${esc(m)}</text>`}).join('')}</svg>`}
 else if(v.html){b.innerHTML=`<div style="display:grid;grid-template-columns:repeat(${v.html.length},minmax(0,1fr));gap:12px">${v.html.map((h,i)=>`<div>${v.html.length>1?`<p style="margin:0">চিত্র-${bn(i+1)}</p>`:''}<div class="br" style="border:1px solid var(--line);border-radius:8px;overflow:hidden"></div></div>`).join('')}</div>`;$$('.br',b).forEach((x,i)=>run(v.html[i],x,1))}}
function answer(s){const out=[];let code=null;for(const l of s.split('\n')){if(l.startsWith('CODE:')){code=[l.slice(5)];continue}if(code){if(/^[ঀ-৿*]/.test(l)){out.push(`<pre>${hi(code.join('\n'))}</pre>`);code=null}else{code.push(l);continue}}out.push(`<p>${md(l)}</p>`)}if(code)out.push(`<pre>${hi(code.join('\n'))}</pre>`);return out.join('')}
function cq(n){
 const i=Math.min(Math.max(n,1),CQ.length)-1,c=CQ[i];
 M.innerHTML=`<div class="w two"><aside class="side" aria-label="সৃজনশীল প্রশ্ন">${CQ.map((x,k)=>`<a href="#cq-${k+1}" class="${k===i?'on':''}">${bn(k+1)}. ${x.t}</a>`).join('')}</aside><article class="art"><h1>${c.t}</h1><div class="meta">১০ নম্বর। আগে নিজে লেখো, তারপর নমুনা উত্তর খোলো।</div><div class="stim">${md(c.s)}<div class="cqv"></div></div>
 ${c.q.map((q,k)=>`<section class="part"><h3><span>${LET[k]}.</span><span>${md(q[0])}</span><small>${bn(k+1)} নম্বর</small></h3><textarea id="a${i}-${k}" aria-label="${LET[k]} অংশের উত্তর" placeholder="তোমার উত্তর এখানে লেখো"></textarea><button class="btn o" type="button" data-a="${k}">নমুনা উত্তর দেখো</button><div class="ans" hidden>${answer(q[1])}</div></section>`).join('')}
 <p class="mut">দরকারি পাঠ: ${c.l.map(tl).join(', ')}</p></article></div>`;
 visual(c.v,$('.cqv'));
 $$('.part textarea').forEach((t,k)=>{t.value=S.cq[i+'-'+k]||'';t.oninput=()=>{S.cq[i+'-'+k]=t.value;save()}});
 $$('[data-a]').forEach(b=>b.onclick=()=>{const a=b.nextElementSibling;a.hidden=!a.hidden;S.cq['s'+i]=1;save();b.textContent=a.hidden?'নমুনা উত্তর দেখো':'নমুনা উত্তর লুকাও'});
}
function hints(){
 M.innerHTML=`<div class="w sec"><h1 style="font-size:36px">উদ্দীপক চেনা</h1><p>বামের কথাটি উদ্দীপকে দেখলে ডানের বিষয় ধরে গ ও ঘ সাজাও।</p><input type="search" id="hs" placeholder="খুঁজো, যেমন টেবিল বা লিংক" aria-label="খুঁজো" style="width:min(100%,340px);margin-bottom:14px"><div id="ht"></div></div>`;
 const go=()=>{const v=$('#hs').value.trim().toLowerCase(),r=HINTS.filter(h=>!v||(h.join(' ')+topic(h[2])).toLowerCase().includes(v));$('#ht').innerHTML=r.length?`<div class="tw" tabindex="0"><table><thead><tr><th>উদ্দীপকে যা থাকবে</th><th>যা ধরবে</th><th>পাঠ</th></tr></thead><tbody>${r.map(h=>`<tr><td>${md(h[0])}</td><td>${md(h[1])}</td><td>${has(h[2])?`<a href="#lesson-${h[2]}">${bn(h[2])}</a>`:bn(h[2])}</td></tr>`).join('')}</tbody></table></div>`:'<p>এই শব্দে কিছু মেলেনি। ছোট করে লিখে দেখো।</p>'};$('#hs').oninput=go;go();
}
let fl='all',list=[],at=0;
function mcq(){
 const wrong=MCQ.map((m,i)=>i).filter(i=>S.mcq[i]&&!S.mcq[i][2]);
 M.innerHTML=`<div class="w sec" style="max-width:860px"><h1 style="font-size:36px">MCQ চর্চা</h1><label class="row" style="margin:14px 0">কোনগুলো <select id="fs"><option value="all">সব পাঠ মিলিয়ে (${bn(MCQ.length)}টি)</option><option value="wrong" ${wrong.length?'':'disabled'}>যেগুলো ভুল হয়েছে (${bn(wrong.length)}টি)</option>${TOP.filter(t=>MCQ.some(m=>m[0]===t[0])).map(t=>`<option value="${t[0]}">${bn(t[0])}. ${t[1]}</option>`).join('')}</select></label><div id="qb"></div><div class="row"><button class="btn o" id="pv" type="button">আগেরটি</button><button class="btn" id="nx" type="button">পরেরটি</button><span class="mut" id="ps"></span></div></div>`;
 if(fl==='wrong'&&!wrong.length)fl='all';
 const load=()=>{list=shuf(MCQ.map((m,i)=>i).filter(i=>fl==='all'||(fl==='wrong'?wrong.includes(i):MCQ[i][0]===+fl)));at=0};
 const show=()=>{const b=$('#qb');b.className='q';quick(b,list[at]);$('#ps').textContent=`${bn(at+1)}/${bn(list.length)}`;$('#pv').disabled=!at;$('#nx').disabled=at>=list.length-1};
 $('#fs').value=fl;$('#fs').onchange=e=>{fl=e.target.value;load();show()};$('#pv').onclick=()=>{at--;show()};$('#nx').onclick=()=>{at++;show()};load();show();
}
let tick;
function makeTest(only){
 let ids;
 if(only)ids=only;else{
  const by=t=>shuf(MCQ.map((m,i)=>i).filter(i=>MCQ[i][1]===t));
  const groups=shuf([...new Set(MCQ.filter(m=>m[1]==='s').map(m=>m[2]))]);let st=[];
  groups.forEach(g=>{if(st.length<7)st.push(...MCQ.map((m,i)=>i).filter(i=>MCQ[i][2]===g))});
  ids=[...by('g').slice(0,8),...st.slice(0,7),...by('h').slice(0,10)];const rest=shuf(MCQ.map((m,i)=>i).filter(i=>!ids.includes(i)));while(ids.length<25&&rest.length)ids.push(rest.pop());
 }
 const cnt=[0,0,0,0];ids.forEach(i=>{if(fixed(i)>=0)cnt[fixed(i)]++});
 const ord={};shuf(ids).forEach(i=>{if(fixed(i)>=0){ord[i]=order(i);return}const mn=Math.min(...cnt),p=shuf([0,1,2,3].filter(x=>cnt[x]===mn))[0];cnt[p]++;ord[i]=order(i,p)});
 S.test={ids,ord,ans:{},end:Date.now()+ids.length*60000,part:!!only};save();
}
function test(){
 clearInterval(tick);const T=S.test;
 if(!T){const N=Math.min(25,MCQ.length),best=S.tests.length?Math.max(...S.tests.map(t=>t.s)):null;
  M.innerHTML=`<div class="w sec" style="max-width:860px"><h1 style="font-size:36px">মডেল টেস্ট</h1><p style="font-size:20px">${bn(N)}টি প্রশ্ন, ${bn(N)} মিনিট, ${bn(N)} নম্বর।</p><p>প্রতিবার প্রশ্ন ও অপশনের ক্রম বদলে যায়। সময় শেষ হলে নিজে থেকেই জমা হবে। মাঝপথে পেজ বন্ধ করলেও উত্তর থেকে যাবে, তবে ঘড়ি চলতে থাকবে।</p>${best!=null?`<p>এ পর্যন্ত তোমার সেরা: ${bn(best)}/${bn(N)}</p>`:''}<button class="btn" id="go" type="button">পরীক্ষা শুরু করো</button></div>`;
  $('#go').onclick=()=>{makeTest();test();scrollTo(0,0)};return}
 M.innerHTML=`<div class="w sec" style="max-width:860px"><h1 style="font-size:32px">${T.part?'ভুল হওয়া প্রশ্ন আবার':'মডেল টেস্ট'}</h1><div class="clock"><b></b><span id="an"></span><button class="btn" type="button" id="sb">জমা দাও</button></div><div id="cf" class="note" hidden></div>${T.ids.map((i,n)=>`<div class="q" data-i="${i}">${qBody(i,0,n===0||MCQ[T.ids[n-1]][2]!==MCQ[i][2])}<p>${bn(n+1)}. ${md(MCQ[i][3])}</p>${qOpts(i,T.ord[i])}</div>`).join('')}<button class="btn" type="button" id="sb2">জমা দাও</button></div>`;
 const cnt=()=>$('#an').textContent=`উত্তর ${bn(Object.keys(T.ans).length)}/${bn(T.ids.length)}`;
 $$('.q').forEach(q=>{const i=q.dataset.i,mark=()=>$$('.opt button',q).forEach(b=>b.classList.toggle('sel',+b.dataset.k===T.ans[i]));mark();$$('.opt button',q).forEach(b=>b.onclick=()=>{T.ans[i]=+b.dataset.k;save();mark();cnt()})});cnt();
 const ask=()=>{const l=T.ids.length-Object.keys(T.ans).length;if(!l)return finish();const c=$('#cf');c.hidden=false;c.innerHTML=`<p>${bn(l)}টি প্রশ্নের উত্তর বাকি। তবু জমা দেবে?</p><div class="row"><button class="btn" type="button">হ্যাঁ, জমা দাও</button><button class="btn o" type="button">আরও লিখব</button></div>`;const[a,b]=$$('button',c);a.onclick=finish;b.onclick=()=>c.hidden=true;c.scrollIntoView({block:'center'})};
 $('#sb').onclick=$('#sb2').onclick=ask;
 const t=()=>{const s=Math.max(0,Math.round((T.end-Date.now())/1000));$('.clock b').textContent=bn(String(s/60|0).padStart(2,'0')+':'+String(s%60).padStart(2,'0'));if(!s)finish()};t();if(S.test)tick=setInterval(t,1000);
}
function finish(){
 clearInterval(tick);const T=S.test;if(!T)return;S.test=null;
 const good=T.ids.filter(i=>T.ans[i]!=null&&optsOf(i)[T.ans[i]].ok),bad=T.ids.filter(i=>!good.includes(i));
 T.ids.forEach(i=>{if(T.ans[i]!=null)note(i,good.includes(i))});if(!T.part)S.tests.push({d:Date.now(),s:good.length,n:T.ids.length});save();
 const by=TOP.map(t=>{const l={id:t[0],t:t[1]},a=T.ids.filter(i=>MCQ[i][0]===l.id);return[l,a.length,a.filter(i=>good.includes(i)).length]}).filter(x=>x[1]).sort((a,b)=>a[2]/a[1]-b[2]/b[1]);
 const weak=by.filter(x=>x[2]<x[1]).slice(0,2);
 M.innerHTML=`<div class="w sec" style="max-width:860px"><h1 style="font-size:32px">তোমার ফল</h1><div class="big">${bn(good.length)}/${bn(T.ids.length)}</div>${weak.length?`<p style="font-size:20px">আগে আবার পড়ো: ${weak.map(x=>tl(x[0].id)).join(', ')}</p>`:'<p style="font-size:20px">সব উত্তর ঠিক হয়েছে।</p>'}<div class="row">${bad.length?'<button class="btn" id="rb" type="button">ভুলগুলো আবার দাও</button>':''}<button class="btn o" id="nt" type="button">নতুন পরীক্ষা</button></div>
 <h2 style="margin-top:32px">কোন পাঠে কত</h2>${bars(by.map(x=>[x[0],x[2],x[1]]))}<h2 style="margin-top:32px">সব উত্তর</h2>${T.ids.map((i,n)=>`<div class="q" data-i="${i}">${qBody(i)}<p>${bn(n+1)}. ${md(MCQ[i][3])}</p>${qOpts(i,T.ord[i])}</div>`).join('')}</div>`;
 $$('.q').forEach(q=>reveal(q,+q.dataset.i,T.ans[q.dataset.i]??null));
 const r=$('#rb');if(r)r.onclick=()=>{makeTest(bad);test();scrollTo(0,0)};$('#nt').onclick=()=>{makeTest();test();scrollTo(0,0)};scrollTo(0,0);
}
const bars=a=>`<div class="bars">${a.map(([l,g,n])=>`<div><span>${tl(l.id)}</span><i style="--v:${n?g/n*100:0}%"></i><span>${n?bn(g)+'/'+bn(n):'বাকি'}</span></div>`).join('')}</div>`;
function progress(){
 const a=(QUICK.length?[]:TOP.filter(t=>MCQ.some(m=>m[0]===t[0]))).map(t=>{const l={id:t[0],t:t[1]};let g=0,n=0;MCQ.forEach((m,i)=>{if(m[0]===l.id&&S.mcq[i]){g+=S.mcq[i][0];n+=S.mcq[i][0]+S.mcq[i][1]}});return[l,g,n]});
 M.innerHTML=`<div class="w sec" style="max-width:920px"><h1 style="font-size:36px">তোমার অগ্রগতি</h1><p class="big">${bn(pct())}%</p><p>${[LESSONS.length&&`পাঠ শেষ ${bn(LESSONS.filter(l=>S.done[l.id]).length)}/${bn(LESSONS.length)}`,TASKS.length&&`চ্যালেঞ্জ ${bn(Object.keys(S.tasks).length)}/${bn(TASKS.length)}`,CQ.length&&`উত্তর মিলিয়েছ ${bn(CQ.filter((c,i)=>S.cq["s"+i]).length)}/${bn(CQ.length)}`,!QUICK.length&&MCQ.length&&`MCQ দেখা হয়েছে ${bn(Object.keys(S.mcq).length)}/${bn(MCQ.length)}`].filter(Boolean).join(", ")}</p>
 ${a.length?`<h2 style="margin-top:36px">MCQ-তে কত ঠিক</h2>${bars(a)}`:""}${S.tests.length?`<h2 style="margin:30px 0 14px">মডেল টেস্টের ফল</h2>${table(['তারিখ','নম্বর'],[...S.tests].reverse().map(t=>[new Date(t.d).toLocaleDateString('bn-BD',{day:'numeric',month:'long',year:'numeric'}),bn(t.s)+'/'+bn(t.n)]))}`:''}
 <p class="mut">কতটা পড়েছ আর মডেল টেস্টের সেরা নম্বর শিক্ষক দেখতে পান। বাকি হিসাব শুধু এই ফোন বা কম্পিউটারে থাকে।</p><div class="row"><button class="btn o" id="cl" type="button">সব মুছে নতুন করে শুরু</button></div></div>`;
 $('#cl').onclick=e=>{const b=e.target;if(!b.dataset.y){b.dataset.y=1;b.textContent='নিশ্চিত? আবার চাপো';return}S={done:{},mcq:{},tests:[],tasks:{},cq:{},lab:null,task:{},test:null};save();progress()};
}
const R={home,lesson:b=>lesson(b),lab:labPage,cq:b=>CQ.length?cq(b):home(),hints,mcq,test,progress};
function route(){
 clearInterval(tick);if(!DATA)return;const h=location.hash.slice(1)||'home',[a,b]=h.split('-');
 const ok=MENU.some(m=>m[0].split('-')[0]===a);(ok?R[a]:home)(+b||1);
 document.querySelectorAll('#nav a').forEach(x=>{const on=x.hash.slice(1).split('-')[0]===(ok?a:'home');x.classList.toggle('on',on);if(on)x.parentNode.scrollLeft=x.offsetLeft-90});scrollTo(0,0)}
let MENU=[],BT=0;
function shut(code,course){clearInterval(tick);clearInterval(BT);DATA=null;document.getElementById('nav').replaceChildren();document.getElementById('wm').replaceChildren();
 const g=document.createElement('div');g.className='gate';const p=document.createElement('p');p.textContent=code==='no_access'?'এই স্লটটি তোমার কেনা নেই, অথবা মেয়াদ শেষ হয়েছে।':code==='not_found'?'স্লটটি পাওয়া যায়নি।':code==='net'?'আনা গেল না। ইন্টারনেট দেখে আবার চেষ্টা করো।':GATE[code]||'স্লটটি খোলা যায়নি।';g.append(p);
 const add=(t,f)=>{const b=document.createElement('button');b.type='button';b.className='btn';b.textContent=t;b.onclick=f;g.append(b)};
 if(code==='no_access'&&course)add('স্লটের তালিকা দেখো',()=>location.href='slots.html?id='+course);if(code==='busy')add('এই ডিভাইসে পড়ো',()=>boot(true));if(code==='net')add('আবার চেষ্টা',()=>boot());M.replaceChildren(g)}
async function boot(take){
 const {data:{session}}=await sb.auth.getSession();if(!session){goLogin('learn.html'+location.search);return}
 if(!/^[0-9a-f-]{36}$/i.test(SID))return shut('not_found');
 const {data,error}=await sb.rpc('open_slot',{p_slot:SID,p_device:DEV,p_label:DEVL,p_take:!!take});
 if(error)return shut('net');if(data.error==='login'){goLogin('learn.html'+location.search);return}if(data.error)return shut(data.error,data.course);
 const b=data.body||{};DATA=data;LESSONS=b.lessons||[];LAB=b.lab||[];TASKS=b.tasks||[];HINTS=b.hints||[];QUICK=b.mcq?[]:(b.quick||[]);MCQ=b.mcq||b.quick||[];CQ=b.cq||[];TOP=b.topics||[];ITEMS=data.items||[];
 KEY='bh-slot-'+SID+'-'+session.user.id.slice(0,8);try{S=Object.assign(S,JSON.parse(localStorage.getItem(KEY)||'{}'))}catch(e){}
 if(S.test&&S.test.ids.some(i=>!MCQ[i]))S.test=null;
 document.title=data.title+' — Biotech Home';const st=document.getElementById('st');st.firstChild.textContent=data.title;
 const full=!QUICK.length&&MCQ.length,code=LESSONS.some(l=>l.b.some(x=>x[0]==='code'));
 MENU=[['home','শুরু'],LESSONS.length&&['lesson-'+LESSONS[0].id,'পাঠ'],(LAB.length||TASKS.length||code)&&['lab','HTML ল্যাব'],CQ.length&&['cq-1','সৃজনশীল'],HINTS.length&&['hints','উদ্দীপক চেনা'],full&&['mcq','MCQ'],full&&MCQ.length>=10&&['test','মডেল টেস্ট'],(LESSONS.length||TASKS.length||CQ.length||full)&&['progress','অগ্রগতি']].filter(Boolean);
 document.getElementById('nav').innerHTML=MENU.map(m=>`<a href="#${m[0]}">${m[1]}</a>`).join('');
 const w=document.getElementById('wm');w.replaceChildren();for(let y=0;y<7;y++)for(let x=0;x<3;x++){const s=document.createElement('span');s.textContent=data.mark;s.style.top=y*16+(x%2)*8+'%';s.style.left=x*36-4+'%';w.append(s)}
 clearInterval(BT);BT=setInterval(async()=>{const r=await sb.rpc('view_beat',{p_device:DEV});if(!r.error&&r.data&&r.data!=='ok')shut(r.data)},30000);
 route()}
// light deterrents; the real lock is in open_slot on the server
document.addEventListener('contextmenu',e=>{if(!e.target.closest('textarea,input'))e.preventDefault()});
document.addEventListener('copy',e=>{if(!e.target.closest||!e.target.closest('textarea,input'))e.preventDefault()});
document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&['s','p','u'].includes((e.key||'').toLowerCase()))e.preventDefault()});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&DATA)sync()});
addEventListener('hashchange',route);boot();
}
