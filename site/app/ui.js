'use strict';
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const H={},V={}; // click handlers, views
let F={batch:'',time:'',q:'',date:ymd(new Date()),mon:'',fst:'unpaid'}; // shared filters, kept between pages
const ST={paid:'পরিশোধ',due:'বকেয়া',partial:'আংশিক',none:'দেওয়া হয়নি',present:'উপস্থিত',absent:'অনুপস্থিত'};
const tag=(s,x='')=>`<span class="tag ${s}">${ST[s]}${x}</span>`;
const feeTag=f=>f?tag(f.status,f.status==='partial'&&f.amount_bdt!=null?' ৳'+bn(f.amount_bdt):''):tag('none');
const dmy=d=>bn(d.slice(8,10)+'/'+d.slice(5,7)+'/'+d.slice(0,4));
const monBn=k=>{const[y,m]=k.split('|');return BNM[MONTHS.indexOf(m)]+' '+bn(y)};
const curMon=()=>{const d=new Date();return d.getFullYear()+'|'+MONTHS[d.getMonth()]};
function toast(t,ms=2600){$('.toast')?.remove();const d=document.createElement('div');d.className='toast';d.setAttribute('role','status');d.textContent=t;document.body.append(d);setTimeout(()=>d.remove(),ms)}
function dlg(html,wire){return new Promise(ok=>{const d=document.createElement('dialog');d.innerHTML=html;document.body.append(d);let r=null;
  d.addEventListener('click',e=>{const b=e.target.closest('[data-r]');if(b){r=b.dataset.r;d.close()}});d.addEventListener('close',()=>{d.remove();ok(r)});d.showModal();wire&&wire(d,x=>{r=x;d.close()})})}
const ask=(t,yes='হ্যাঁ',no='বাতিল')=>dlg(`<p style="white-space:pre-line;margin-top:0">${esc(t)}</p><div class="row"><button class="btn" data-r="y">${esc(yes)}</button><button class="btn n" data-r="">${esc(no)}</button></div>`).then(r=>r==='y');
const tell=t=>dlg(`<p style="white-space:pre-line;margin-top:0">${esc(t)}</p><button class="btn" data-r="y">ঠিক আছে</button>`);
const needNet=()=>{if(navigator.onLine&&!S.offline)return true;toast('এই কাজের জন্য ইন্টারনেট লাগবে');return false};

// Until the old Flutter app's auto sync is off, it can overwrite what is saved here.
window.mayWrite=async()=>{if(S.conf.oldOff)return true;
  const r=await dlg(`<h2>আগে একটা কাজ</h2><p>পুরোনো মোবাইল অ্যাপের সিঙ্ক চালু থাকলে সেটা এখানে দেওয়া তথ্য মুছে দিতে পারে। পুরোনো অ্যাপে <b>সেটিংস</b>-এ গিয়ে <b>ওয়েবসাইট সিঙ্ক</b> ও <b>Google Sheets সিঙ্ক</b>, দুটোরই স্বয়ংক্রিয় সিঙ্ক বন্ধ করুন।</p><label style="color:inherit"><input type="checkbox" id="o1">দুটোই বন্ধ করেছি, পুরোনো অ্যাপে আর তথ্য দেব না</label><div class="row" style="margin-top:14px"><button class="btn" id="o2" disabled>চালিয়ে যান</button><button class="btn n" data-r="">এখন না</button></div>`,
    (d,done)=>{$('#o1',d).onchange=e=>$('#o2',d).disabled=!e.target.checked;$('#o2',d).onclick=()=>done('y')});
  if(r!=='y')return false;await setConf({oldOff:true});return true};
const setConf=async o=>{Object.assign(S.conf,o);await kvSet('conf',S.conf)};

/* ---------- shell ---------- */
const IC={h:'<path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',s:'<circle cx="9" cy="8" r="4"/><path d="M2 21c0-4 3-7 7-7s7 3 7 7M17 4.5a4 4 0 0 1 0 7M19 14.5c2 1 3 3.500 3 6.500"/>',a:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4M8.500 15.500l2.500 2.500 4.500-5"/>',p:'<rect x="2" y="6" width="20" height="13" rx="2"/><circle cx="12" cy="12.500" r="3"/><path d="M6 10v5M18 10v5"/>',m:'<path d="M4 6h16M4 12h16M4 18h16"/>'};
const TABS=[['home','হোম','h'],['students','শিক্ষার্থী','s'],['att','উপস্থিতি','a'],['pay','পেমেন্ট','p'],['more','আরও','m']];
const TABOF={fast:'att',c_gnum:'students',claims:'more',s:'students',new:'students',edit:'students',dup:'students',master:'students',scan:'att',month:'att'};
let leave=null;
function render(){const p=(location.hash.slice(1)||'home').split('/').map(decodeURIComponent);const v=V[p[0]]&&(!S.me?.staff||SOK[S.me.staff].v.includes(p[0]))?p[0]:'home';
  if(v!==view){$('.toast')?.remove();if(!['s','edit'].includes(view))SQ='';view=v}if(leave){leave();leave=null}const top=TABS.some(t=>t[0]===v);
  $('#top').hidden=$('#nav').hidden=false;$('#back').hidden=top;
  const cur=top?v:(TABOF[v]||'more');$('#nav').innerHTML=TABS.filter(t=>!S.me?.staff||SOK[S.me.staff].v.includes(t[0])).map(([k,t,i])=>`<a href="#${k}"${k===cur?' class="on" aria-current="page"':''}><svg viewBox="0 0 24 24" aria-hidden="true">${IC[i]}</svg>${t}</a>`).join('');
  const r=S.me?.staff&&v==='home'?staffHome():V[v](...p.slice(1));$('#title').textContent=r.t;$('#v').innerHTML=r.h;document.title=r.t+' — Biotech Home';r.w&&r.w($('#v'));onSync()}
const go=h=>{if(location.hash==='#'+h)render();else location.hash=h};
function redraw(){const y=scrollY,b=$$('.list,.tw').map(e=>[e.scrollTop,e.scrollLeft]);render();scrollTo(0,y);$$('.list,.tw').forEach((e,i)=>{if(b[i]){e.scrollTop=b[i][0];e.scrollLeft=b[i][1]}})}
window.onSync=()=>{const b=$('#sync');if(!b)return;const bad=S.ops.filter(o=>o.err||o.conflict).length,n=S.ops.length;
  b.className='sync '+(bad?'e':n||!navigator.onLine?'w':'k');b.textContent=bad?`${bn(bad)}টি দেখুন`:n?(navigator.onLine?`${bn(n)}টি যাচ্ছে…`:`${bn(n)}টি জমা`):navigator.onLine?'✓ সব জমা হয়েছে':'অফলাইন'};
document.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(b&&H[b.dataset.a]&&!b.disabled&&(!S.me?.staff||SOK.h.includes(b.dataset.a))){H[b.dataset.a](b.dataset,b,e)}});
document.addEventListener('change',e=>{const k=e.target.dataset?.f;if(k){F[k]=e.target.value;if(k==='batch'||k==='time')SQ='';render()}});

const opt=(l,v,all)=>(all!=null?`<option value="">${all}</option>`:'')+l.map(o=>{const[a,b]=Array.isArray(o)?o:[o,o];return`<option value="${esc(a)}"${String(a)===String(v)?' selected':''}>${esc(b)}</option>`}).join('');
const fBatch=()=>`<div><label for="fb">ব্যাচ</label><select id="fb" data-f="batch">${opt(S.batches.map(b=>[b.id,b.name]),F.batch,'সব ব্যাচ')}</select></div>`;
const fTime=()=>`<div><label for="ft">সময়</label><select id="ft" data-f="time">${opt(times(),F.time,'সব সময়')}</select></div>`;
const monKeys=()=>{const s=new Set([curMon()]);for(const f of S.fees.values())s.add(f.fee_year+'|'+f.fee_month);for(let i=1;i<=12;i++){const m=new Date().getMonth()+i-6,d=new Date(new Date().getFullYear(),m,1);s.add(d.getFullYear()+'|'+MONTHS[d.getMonth()])}
  const v=k=>{const[y,m]=k.split('|');return y*12+MONTHS.indexOf(m)};return[...s].sort((a,b)=>v(b)-v(a))};
const fMon=()=>`<div><label for="fm">মাস</label><select id="fm" data-f="mon">${opt(monKeys().map(k=>[k,monBn(k)]),F.mon||curMon())}</select></div>`;
const byName=(a,b)=>coll.compare(a.name,b.name)||a.app_id-b.app_id;
const pool=()=>actives().filter(s=>(!F.batch||s.batches.includes(F.batch))&&(!F.time||s.time===F.time)).sort((a,b)=>(a.app_id||0)-(b.app_id||0));
const sub=s=>[batchTxt(s),s.time,s.mobile&&bn(s.mobile)].filter(Boolean).join(' · ');
const li=(s,right='',low='')=>`<div class="li"><span class="idn">${bn(s.app_id??'')}</span><a class="m" href="#s/${s.id}" style="color:inherit;text-decoration:none">${esc(s.name)}<small>${esc(sub(s))}</small>${low}</a>${right}</div>`;
const tbl=(head,rows)=>`<div class="tw" tabindex="0"><table><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table></div>`;
const search=q=>{q=en(q).trim().toLowerCase();if(!q)return[];const n=/^\d{1,4}$/.test(q);
  return[...S.students.values()].filter(s=>n?String(s.app_id)===q||s.mobile.includes(q)&&q.length>3:(s.name+' '+s.mobile+' '+s.code).toLowerCase().includes(q)).sort(byName)};

// Search box for list pages. Only #bd is redrawn while typing, so the phone keyboard is not disturbed.
let SQ='',view='';
const fQ=()=>`<div class="sq"><label for="sq">খুঁজুন</label><input id="sq" type="search" placeholder="নাম, মোবাইল বা আইডি" value="${esc(SQ)}" autocomplete="off" enterkeyhint="search"></div>`;
const seek=l=>{if(!SQ.trim())return l;const h=new Set(search(SQ).map(s=>s.id));return l.filter(s=>h.has(s.id))};
const found=()=>SQ.trim()?seek(actives()).sort(byName):pool(); // while searching: everyone, whatever batch or time is picked
const withQ=(t,top,body,after)=>({t,h:`${top}<div id="bd">${body()}</div>`,w:()=>{after&&after();const q=$('#sq');q.oninput=()=>{SQ=q.value;$('#bd').innerHTML=body();after&&after()};q.onfocus=()=>q.select()}});

/* ---------- home ---------- */
V.home=()=>{const k=curMon(),[y,m]=k.split('|'),a=actives();const c={paid:0,due:0,partial:0,none:0};a.forEach(s=>{const f=feeOf(s.id,m,y);c[f?f.status:'none']++});
  const td=ymd(new Date());let pr=0,ab=0;for(const r of S.att.values())if(r.att_date===td)r.status==='present'?pr++:ab++;
  return{t:'Biotech Home',h:`<div class="g2"><div><label for="yr">সাল</label><select id="yr">${opt(S.years.map(v=>[v,bn(v)]),S.year)}</select></div>
  <div><label for="q">খুঁজুন</label><input id="q" type="search" placeholder="নাম, মোবাইল বা আইডি" value="${esc(F.q)}" autocomplete="off"></div></div><div id="res" style="margin-top:10px"></div>
  <div class="menu" style="margin:14px 0"><a class="hot" href="#fast">দ্রুত হাজিরা</a><a class="hot" href="#pay">পেমেন্ট নিন</a><a class="hot" href="#quick">মার্ক দিন</a><a class="hot" href="#new">নতুন শিক্ষার্থী</a></div>
  <h2>${monBn(k)}</h2><div class="g3"><a class="stat" href="#students"><b>${bn(a.length)}</b>মোট শিক্ষার্থী</a>
  <button class="stat ok" data-a="fees" data-s="paid"><b>${bn(c.paid)}</b>Paid</button><button class="stat bad" data-a="fees" data-s="unpaid"><b>${bn(c.none+c.due)}</b>বাকি</button>
  <button class="stat wr" data-a="fees" data-s="partial"><b>${bn(c.partial)}</b>Partial</button><a class="stat ok" href="#att"><b>${bn(pr)}</b>আজ উপস্থিত</a><a class="stat bad" href="#att"><b>${bn(ab)}</b>আজ অনুপস্থিত</a></div>
  <p class="mut" style="font-size:.88rem">${S.at?'তথ্য আনা হয়েছে '+new Date(S.at).toLocaleString('bn-BD',{dateStyle:'medium',timeStyle:'short'}):'এই সালের তথ্য এখনো আনা হয়নি'} <button class="btn n s" data-a="reload">আবার আনুন</button></p>${careHome()}${backupNote()}`,
  w:()=>{const show=()=>{F.q=$('#q').value;const r=search(F.q).slice(0,60);$('#res').innerHTML=F.q.trim()?`<div class="list">${r.map(s=>li(s,s.status==='blocked'?'<span class="tag">আর্কাইভ</span>':'')).join('')||'<p class="empty">কাউকে পাওয়া যায়নি</p>'}</div>`:''};
    $('#q').oninput=show;show();$('#yr').onchange=e=>changeYear(+e.target.value)}}};
const backupNote=()=>{const l=S.conf.lastBackup;return S.students.size&&(!l||Date.now()-l>7*864e5)?`<p class="note">${l?'এক সপ্তাহের বেশি হলো':'এখনো'} ব্যাকআপ নেওয়া হয়নি। <a href="#export">এখন নিন</a></p>`:''};
H.fees=d=>{F.fst=d.s;F.mon='';go('pay')};
H.reload=async(d,b)=>{if(!needNet())return;b.disabled=true;await refresh()};
async function refresh(){try{await loadYear(S.year);redraw();toast('নতুন তথ্য এসেছে')}catch(e){redraw();toast('তথ্য আনা যায়নি: '+(e.message||''))}}
async function changeYear(y){F.batch=F.time='';F.mon='';await setConf({year:y});$('#v').innerHTML='<p class="empty">আনা হচ্ছে…</p>';try{await loadYear(y)}catch(e){toast('নতুন তথ্য আনা যায়নি')}render()}

/* ---------- students ---------- */
V.students=()=>withQ('শিক্ষার্থী',`<div class="row" style="margin-bottom:10px"><a class="btn" href="#new">+ নতুন শিক্ষার্থী</a><a class="btn n s" href="#master">পূর্ণ টেবিল</a><a class="btn n s" href="#dup">ডুপ্লিকেট</a></div>
  <div class="fl">${fQ()}${fBatch()}${fTime()}<div><label for="fa">দেখান</label><select id="fa" data-f="arch">${opt([['','চালু'],['1','আর্কাইভ']],F.arch||'')}</select></div></div>`,
  ()=>{const l=F.arch==='1'?seek([...S.students.values()].filter(s=>s.status==='blocked').sort(byName)):found();return`<p class="mut">${bn(l.length)} জন</p><div class="list">${l.map(s=>li(s)).join('')||NOB()}</div>`});
const NOB=()=>`<p class="empty">${SQ.trim()?'কাউকে পাওয়া যায়নি':'এই বাছাইয়ে কেউ নেই'}</p>`;
const waUrl=(m,t)=>`https://wa.me/88${m}?text=${encodeURIComponent(t)}`;
let ptab='pay';
V.s=id=>{const s=S.students.get(id);if(!s)return{t:'পাওয়া যায়নি',h:'<p class="empty">এই শিক্ষার্থী এই সালে নেই</p>'};
  const at=attOf(id),pr=at.filter(a=>a.status==='present').length,ro=s.status==='blocked';let b='';
  if(ptab==='pay'){const ks=[...new Set([...monKeys().slice(0,12),...feesOf(id).map(f=>f.fee_year+'|'+f.fee_month)])];const v=k=>{const[y,m]=k.split('|');return y*12+MONTHS.indexOf(m)};ks.sort((a,c)=>v(c)-v(a));
    b=`<div class="list">${ks.map(k=>{const[y,m]=k.split('|'),f=feeOf(id,m,y);return`<div class="li"><span class="m">${monBn(k)}${f?.status==='due'?'<small>বকেয়া লেখা আছে</small>':''}</span>${segFee(id,k)}</div>`}).join('')}</div>`}
  if(ptab==='att')b=`<p>উপস্থিত ${bn(pr)} দিন, অনুপস্থিত ${bn(at.length-pr)} দিন</p><div class="list">${at.map(a=>`<div class="li"><span class="m">${dmy(a.att_date)}</span>${segAtt(a.student_id,a.att_date)}</div>`).join('')||'<p class="empty">উপস্থিতির রেকর্ড নেই</p>'}</div>`;
  if(ptab==='mark')b=`<div class="list">${examList().map(x=>{const m=S.marks.get(id+'|'+x.id);return`<div class="li"><span class="m">${esc(x.name)}</span>${m?(m.present?`<span>${bn(m.marks??0)} / ${bn(x.max_marks)}${m.mcq!=null||m.cq!=null?`<small class="mut" style="display:block">MCQ ${bn(m.mcq??'-')} · CQ ${bn(m.cq??'-')}</small>`:''}</span>`:tag('absent')):'<span class="mut">নেই</span>'}<button class="btn n s" data-a="mark" data-s="${id}" data-x="${x.id}">বদলান</button></div>`}).join('')||'<p class="empty">কোনো পরীক্ষা নেই</p>'}</div>`;
  if(ptab==='file')b=fileTab(s);
  return{t:s.name,h:`<div class="card"><div class="row" style="flex-wrap:nowrap;align-items:flex-start"><div class="ph" id="ph">${esc([...s.name][0]||'')}</div><div style="flex:1"><h1>${esc(s.name)}</h1>
  <div class="mut">আইডি ${bn(s.app_id??'-')} · লগইন আইডি ${esc(s.code)}<br>${esc(batchTxt(s)||'ব্যাচ নেই')} · ${esc(s.time||'সময় নেই')}<br>${s.mobile?bn(s.mobile):'মোবাইল নেই'}</div>${ro?'<span class="tag">আর্কাইভ</span>':''}</div></div>
  <div class="row" style="margin-top:12px">${s.mobile?`<a class="btn s" href="tel:${s.mobile}">কল</a><button class="btn s" data-a="wa" data-s="${id}">মেসেজ</button>`:''}<a class="btn n s" href="#edit/${id}">তথ্য বদলান</a><button class="btn n s" data-a="opts" data-s="${id}">আরও কাজ</button></div></div>
  <div class="tabs">${[['pay','পেমেন্ট'],['att','উপস্থিতি'],['mark','পরীক্ষা'],['file','ফাইল']].map(([k,t])=>`<button data-a="ptab" data-k="${k}"${k===ptab?' class="on"':''}>${t}</button>`).join('')}</div>${b}`,
  w:()=>{if(s.photo&&navigator.onLine)sb.storage.from('student-photos').createSignedUrl(s.photo,3600).then(({data})=>{const p=$('#ph');if(data&&p&&location.hash==='#s/'+id){const i=new Image();i.className='ph';i.alt='';i.onload=()=>p.replaceWith(i);i.src=data.signedUrl}})}}};
H.ptab=d=>{ptab=d.k;redraw()};
H.fee=async d=>{const s=S.students.get(d.s),[y,m]=d.k.split('|'),f=feeOf(d.s,m,y);
  const r=await dlg(`<h2>${esc(s.name)}<br><span class="mut">${monBn(d.k)}</span></h2><div class="row"><button class="btn" data-r="paid">Paid</button><button class="btn n" data-r="due">বকেয়া</button></div>
  <label for="am">Partial হলে মোট কত টাকা দিয়েছে</label><div class="row" style="flex-wrap:nowrap"><input id="am" inputmode="numeric" value="${f&&f.status==='partial'&&f.amount_bdt!=null?f.amount_bdt:''}"><button class="btn n" id="pt" style="white-space:nowrap">Partial</button></div>
  <div class="row" style="margin-top:14px">${f?'<button class="btn g s" data-r="del">এন্ট্রি মুছুন</button>':''}<button class="btn n s" data-r="">বাতিল</button></div>`,
  (x,done)=>$('#pt',x).onclick=()=>{const v=en($('#am',x).value).trim();if(!/^\d{1,6}$/.test(v)||!+v){toast('টাকার পরিমাণ লিখুন');$('#am',x).focus();return}done('p'+v)});
  if(!r)return;await setFee(d.s,d.k,r);redraw()};
async function setFee(sid,k,r){const[y,m]=k.split('|'),key={student_id:sid,fee_month:m,fee_year:+y},label=S.students.get(sid).name+' — '+monBn(k);
  if(r==='del')return save([{t:'fee_payments',op:'del',k:key,label}]);
  return save([{t:'fee_payments',op:'up',k:key,v:r[0]==='p'&&r!=='paid'?{status:'partial',amount_bdt:+r.slice(1)}:{status:r,amount_bdt:null},label}])}
H.mark=async d=>{const s=S.students.get(d.s),x=S.exams.get(d.x),m=S.marks.get(d.s+'|'+d.x);
  const r=await dlg(`<h2>${esc(s.name)}<br><span class="mut">${esc(x.name)}</span></h2>${markIn(x,m)}<div class="row" style="margin-top:12px"><button class="btn" id="sv">সংরক্ষণ</button><button class="btn n" data-r="abs">অনুপস্থিত</button>${m?'<button class="btn g" data-r="del">মুছুন</button>':''}<button class="btn n" data-r="">বাতিল</button></div>`,
  (z,done)=>$('#sv',z).onclick=()=>{const v=readMark(z,x);if(v)done('v'+JSON.stringify(v))});
  if(!r)return;const k={student_id:d.s,exam_id:d.x},label=s.name+' — '+x.name;await save([r==='del'?{t:'exam_marks',op:'del',k,label}:{t:'exam_marks',op:'up',k,v:r==='abs'?{marks:null,present:false}:JSON.parse(r.slice(1)),label}]);redraw()};
const split=x=>x.mcq_max!=null&&x.cq_max!=null&&x.mcq_max>0&&x.cq_max>0;
const markIn=(x,m,big='')=>split(x)?`<div class="g2"><div><label for="mm">MCQ (${bn(x.mcq_max)})</label><input id="mm" class="${big}" inputmode="numeric" autocomplete="off" value="${m&&m.present?m.mcq??'':''}"></div><div><label for="mq">CQ (${bn(x.cq_max)})</label><input id="mq" class="${big}" inputmode="numeric" autocomplete="off" value="${m&&m.present?m.cq??'':''}"></div></div>${m&&m.present&&m.mcq==null&&m.cq==null?`<p class="mut">আগে মোট দেওয়া আছে ${bn(m.marks)}</p>`:''}`:`<label for="mk">নম্বর (মোট ${bn(x.max_marks)})</label><input id="mk" class="${big}" inputmode="numeric" enterkeyhint="next" autocomplete="off" value="${m&&m.present?m.marks??'':''}">`;
function readMark(z,x){if(!split(x)){const v=okMark($('#mk',z).value,x);return v==null?null:{marks:v,present:true,mcq:x.mcq_max===x.max_marks?v:null,cq:x.cq_max===x.max_marks?v:null}}
  const a=okMark($('#mm',z).value,{max_marks:x.mcq_max});if(a==null)return $('#mm',z).focus(),null;const b=okMark($('#mq',z).value,{max_marks:x.cq_max});if(b==null)return $('#mq',z).focus(),null;return{marks:a+b,present:true,mcq:a,cq:b}}
function okMark(v,x){v=en(v).trim();if(!/^\d{1,4}$/.test(v)){toast('শুধু সংখ্যা লিখুন');return null}if(+v>x.max_marks){toast('মোট নম্বর '+bn(x.max_marks)+', এর বেশি হবে না');return null}return+v}
H.opts=async d=>{const s=S.students.get(d.s),r=await dlg(`<h2>${esc(s.name)}</h2><div style="display:grid;gap:8px">
  <button class="btn n" data-r="pin">${s.mobile?'নতুন পিন দিন':'মোবাইল দিন, লগইন চালু করুন'}</button>${s.mobile?'<button class="btn n" data-r="mob">মোবাইল নম্বর বদলান</button>':''}<button class="btn n" data-r="photo">ছবি দিন</button>
  <button class="btn n" data-r="${s.status==='blocked'?'restore':'archive'}">${s.status==='blocked'?'আর্কাইভ থেকে ফেরান':'আর্কাইভ করুন (লগইন বন্ধ, তথ্য থাকবে)'}</button><button class="btn g" data-r="delete">পুরোপুরি মুছুন</button><button class="btn n" data-r="">বাতিল</button></div>`);
  if(!r||!needNet()||!await mayWrite())return;let leaveV=null;try{
    if(r==='photo')return pickPhoto(s);
    if(r==='pin'||r==='mob'){let mobile;if(r==='mob'||!s.mobile){mobile=await askMobile(s);if(!mobile)return}else if(!await ask(s.name+'-এর নতুন পিন তৈরি হবে। পুরোনো পিন আর কাজ করবে না।','নতুন পিন দিন'))return;
      const j=await callFn('admin-reset-pin',{action:mobile?'set_mobile':'reset_pin',student_id:s.id,...(mobile?{mobile}:{})});s.mobile=j.mobile;if(s.status==='pending')s.status='active';saveSnapSoon();redraw();return showPin(s,j)}
    if(r==='delete'){const c=await dlg(`<h2>${esc(s.name)}</h2><p>লগইন, পেমেন্ট, মার্ক, উপস্থিতি ও ছবি সব মুছে যাবে। আর ফেরানো যাবে না। শুধু বন্ধ রাখতে চাইলে আর্কাইভ করুন।</p><label for="dl">নিশ্চিত করতে আইডি <b>${s.app_id}</b> লিখুন</label><input id="dl" inputmode="numeric"><div class="row" style="margin-top:12px"><button class="btn" id="dy">মুছুন</button><button class="btn n" data-r="">বাতিল</button></div>`,(z,done)=>$('#dy',z).onclick=()=>en($('#dl',z).value).trim()===String(s.app_id)?done('y'):toast('আইডি মেলেনি'));if(c!=='y')return}
    else if(r==='archive'&&ck('leave')){leaveV=await askLeave(s);if(!leaveV)return}else if(!await ask(r==='archive'?`${s.name}-কে আর্কাইভ করবেন? লগইন বন্ধ হবে, তথ্য থাকবে।`:`${s.name}-কে আবার চালু করবেন?`))return;
    await callFn('admin-student-action',{action:r,student_id:s.id});
    if(r==='delete'){const mine=(await opsAll()).filter(o=>o.k.student_id===s.id);await idb('ops','readwrite',q=>mine.forEach(o=>q.delete(o.id)));S.ops=await opsAll();S.students.delete(s.id);S._ix=null;saveSnapSoon();toast('মুছে ফেলা হয়েছে');return go('students')}
    if(leaveV)await saveLeave(s.id,leaveV);if(r==='restore')await cameBack(s.id);
    s.status=r==='archive'?'blocked':'active';saveSnapSoon();redraw();toast('হয়ে গেছে')}catch(e){tell(e.message)}};
const askMobile=s=>dlg(`<h2>${esc(s.name)}</h2><p>মোবাইল বদলালে নতুন পিনও তৈরি হবে।</p><label for="nm">নতুন মোবাইল নম্বর</label><input id="nm" inputmode="numeric" placeholder="01XXXXXXXXX"><div class="row" style="margin-top:12px"><button class="btn" id="ny">সংরক্ষণ</button><button class="btn n" data-r="">বাতিল</button></div>`,
  (z,done)=>$('#ny',z).onclick=()=>{const m=en($('#nm',z).value).replace(/\D/g,'');MOBILE.test(m)?done(m):toast('১১ সংখ্যার সঠিক নম্বর দিন')});
const showPin=(s,j)=>dlg(`<h2>${esc(s.name)}: লগইন তথ্য</h2><div class="pin">আইডি: ${esc(j.student_code)}<br>মোবাইল: ${esc(s.mobile)}<br>পিন: ${esc(j.pin)}</div><p class="note">পিন শুধু এখনই দেখা যাচ্ছে। শিক্ষার্থীকে পাঠিয়ে দিন।</p><div class="row"><a class="btn" target="_blank" rel="noopener" href="${esc(waUrl(s.mobile,`Biotech Home লগইন\nআইডি: ${j.student_code}\nমোবাইল: ${s.mobile}\nপিন: ${j.pin}\nলগইন: https://biotechhome.github.io/biotech-home-web/login.html`))}">WhatsApp-এ পাঠান</a><button class="btn n" data-r="">বন্ধ করুন</button></div>`);
async function shrink(file){const b=await createImageBitmap(file,{imageOrientation:'from-image'}),k=Math.min(1,600/Math.max(b.width,b.height)),c=document.createElement('canvas');c.width=b.width*k;c.height=b.height*k;c.getContext('2d').drawImage(b,0,0,c.width,c.height);return new Promise(r=>c.toBlob(r,'image/jpeg',.85))}
async function putPhoto(id,file){const path=id+'/photo.jpg',r=await sb.storage.from('student-photos').upload(path,await shrink(file),{upsert:true,contentType:'image/jpeg'});if(r.error)throw r.error;return path}
function pickPhoto(s){const i=document.createElement('input');i.type='file';i.accept='image/*';i.onchange=async()=>{if(!i.files[0])return;try{const p=await putPhoto(s.id,i.files[0]);await patchProfile(s.id,{photo_path:p});s.photo=p;saveSnapSoon();redraw();toast('ছবি রাখা হয়েছে')}catch(e){tell('ছবি রাখা যায়নি: '+e.message)}};i.click()}
async function patchProfile(id,o){const r=await sb.from('profiles').update(o).eq('id',id).select('id');if(r.error)throw new Error(r.status===403||r.error.code==='42501'?'ডাটাবেজে এই অনুমতি এখনো দেওয়া হয়নি (0015_pwa.sql চালাতে হবে)।':r.error.message);if(!r.data.length)throw new Error('বদলটা রাখা যায়নি।')}

function clash(mobile,batches,skip){return[...S.students.values()].filter(s=>s.id!==skip&&s.mobile===mobile).map(s=>({s,hard:s.batches.some(b=>batches.includes(b))}))}
V.new=()=>({t:'নতুন শিক্ষার্থী',h:`<form class="card" id="nf"><label for="n1">নাম</label><input id="n1" maxlength="80" required autocomplete="off"><label for="n2">মোবাইল</label><input id="n2" inputmode="numeric" placeholder="01XXXXXXXXX" required>
  <label for="n9">অভিভাবকের মোবাইল</label><input id="n9" inputmode="numeric" placeholder="01XXXXXXXXX"><div class="g2"><div><label for="n10">অভিভাবকের নাম (চাইলে)</label><input id="n10" maxlength="80" autocomplete="off"></div><div><label for="n11">কলেজ (চাইলে)</label><input id="n11" maxlength="100" list="ncl"><datalist id="ncl">${colleges()}</datalist></div></div>${ck('refer')?'<label for="n12">কার মাধ্যমে এসেছে (আইডি, চাইলে)</label><input id="n12" inputmode="text" autocomplete="off" placeholder="যেমন ১২ বা 27-12">':''}
  <div class="g2"><div><label for="n3">ব্যাচ</label><select id="n3" required>${opt(S.batches.map(b=>[b.id,b.name]),F.batch,'বেছে নিন')}</select></div><div><label for="n4">সময়</label><select id="n4">${opt(times(),F.time,'বেছে নিন')}</select></div></div>
  <label for="n5">ছবি (চাইলে)</label><input id="n5" type="file" accept="image/*">
  <div class="g3" style="align-items:end"><div><label for="n6">পেমেন্ট (চাইলে)</label><select id="n6">${opt([['paid','পরিশোধ'],['due','বকেয়া'],['partial','আংশিক']],'','না')}</select></div><div><label for="n7">মাস</label><select id="n7">${opt(monKeys().map(k=>[k,monBn(k)]),curMon())}</select></div><div><label for="n8">টাকা (আংশিক)</label><input id="n8" inputmode="numeric"></div></div>
  <p class="mut">আইডি ও পিন নিজে থেকে তৈরি হবে। সাল: ${bn(S.year)}</p><button class="btn f" id="nb">যোগ করুন</button></form>`,
  w:()=>$('#nf').onsubmit=async e=>{e.preventDefault();if(!needNet()||!await mayWrite())return;const name=$('#n1').value.trim().replace(/\s+/g,' '),mobile=en($('#n2').value).replace(/\D/g,''),b=$('#n3').value,ti=$('#n4').value,ph=$('#n5').files[0],fs=$('#n6').value;
    if(name.length<2)return toast('নাম লিখুন');if(!MOBILE.test(mobile))return toast('১১ সংখ্যার সঠিক মোবাইল দিন');const gm=en($('#n9').value).replace(/\D/g,'').replace(/^88(?=01)/,'');if(gm&&!MOBILE.test(gm))return toast('অভিভাবকের ১১ সংখ্যার সঠিক নম্বর দিন'),$('#n9').focus();if(!gm&&!await ask('অভিভাবকের নম্বর দেওয়া হয়নি। এখন না দিলে পরে শিক্ষার্থীর ফাইলে দিতে হবে।','নম্বর ছাড়াই যোগ করুন','নম্বর দেব'))return;let rf=null;const rq=$('#n12')?.value.trim();if(rq){rf=await findRef(rq);if(!rf)return toast('রেফারেলের আইডিটি পাওয়া যায়নি'),$('#n12').focus()}let fee;
    if(fs){const[y,m]=$('#n7').value.split('|'),am=en($('#n8').value).trim();if(fs==='partial'&&!/^[1-9]\d{0,5}$/.test(am))return toast('আংশিক হলে টাকার পরিমাণ দিন');fee={month:m,year:+y,status:fs,...(fs==='partial'?{amount:+am}:{})}}
    const c=clash(mobile,[b]),hard=c.some(x=>x.hard);
    if(c.length&&!await ask(`এই মোবাইল নম্বরে আগে থেকেই আছে${hard?' (একই ব্যাচে)':''}: `+c.map(x=>x.s.name).join(', ')+(hard?'\n\nভাইবোন হলে যোগ করুন। একই জনকে দুবার লিখে থাকলে বাতিল করুন।':'\nতবুও যোগ করবেন?'),hard?'ভাইবোন, যোগ করুন':'যোগ করুন'))return;
    const btn=$('#nb');btn.disabled=true;btn.textContent='যোগ হচ্ছে…';
    try{const j=await callFn('admin-create-student',{session_year:S.year,full_name:name,mobile,batch_id:hard?null:b,class_time:ti,has_photo:!!ph,...(fee?{fee}:{})});let warn='';if(hard){const m=await sb.from('batch_members').insert({batch_id:b,student_id:j.id});if(m.error)(j.warnings=j.warnings||[]).push('batch')}
      if(ph)try{await putPhoto(j.id,ph)}catch(x){warn='ছবি রাখা যায়নি, প্রোফাইল থেকে আবার দিন।'}
      const s={id:j.id,code:j.student_code,app_id:+j.student_code.split('-')[1],name,mobile,status:'active',time:ti,photo:ph&&!warn?j.id+'/photo.jpg':'',batches:(j.warnings||[]).includes('batch')?[]:[b]};S.students.set(s.id,s);
      if(fee&&!(j.warnings||[]).includes('fee')){const r={student_id:s.id,fee_month:fee.month,fee_year:fee.year,status:fee.status,amount_bdt:fee.amount??null};S.fees.set(kOf('fee_payments',r),r)}
      S._ix=null;saveSnapSoon();try{await putInfo(s.id,{guardian_mobile:gm||null,guardian_name:$('#n10').value.trim()||null,college:$('#n11').value.trim()||null,joined_on:ymd(new Date()),...(rf?{referred_by:rf}:{})})}catch(x){warn+=' অভিভাবকের তথ্য রাখা যায়নি, ফাইল থেকে আবার দিন।'}if((j.warnings||[]).length)warn+=' ব্যাচ বা পেমেন্ট বসেনি, প্রোফাইলে দেখে দিন।';await showPin(s,j);if(warn)await tell(warn);go('s/'+s.id)}
    catch(x){btn.disabled=false;btn.textContent='যোগ করুন';tell(x.message)}}});
V.edit=id=>{const s=S.students.get(id);if(!s)return V.s(id);return{t:'তথ্য বদলান',h:`<form class="card" id="ef"><label for="e1">নাম</label><input id="e1" maxlength="80" value="${esc(s.name)}"><label for="e4">সময়</label><select id="e4">${opt(times(),s.time,'নেই')}</select>
  <label>ব্যাচ</label>${S.batches.map(b=>`<label style="color:inherit"><input type="checkbox" name="b" value="${b.id}"${s.batches.includes(b.id)?' checked':''}>${esc(b.name)}</label>`).join('')}
  <p class="mut">মোবাইল বদলাতে প্রোফাইলের "আরও কাজ" ব্যবহার করুন, কারণ এতে পিনও বদলায়।</p><button class="btn f">সংরক্ষণ</button></form>`,
  w:()=>$('#ef').onsubmit=async e=>{e.preventDefault();if(!needNet()||!await mayWrite())return;const name=$('#e1').value.trim().replace(/\s+/g,' '),ti=$('#e4').value,bs=$$('[name=b]:checked').map(x=>x.value);if(name.length<2)return toast('নাম লিখুন');
    if(s.mobile){const c=clash(s.mobile,bs,s.id).filter(x=>x.hard);if(c.length&&!await ask('এই ব্যাচে একই মোবাইল নম্বরে আছে: '+c.map(x=>x.s.name).join(', ')+'\nভাইবোন হলে চালিয়ে যান।','চালিয়ে যান'))return}
    try{if(name!==s.name)await patchProfile(id,{full_name:name});s.name=name;
      const add=bs.filter(b=>!s.batches.includes(b)),rm=s.batches.filter(b=>!bs.includes(b));
      if(add.length){const r=await sb.from('batch_members').upsert(add.map(b=>({batch_id:b,student_id:id})));if(r.error)throw r.error}for(const b of rm){const r=await sb.from('batch_members').delete().match({batch_id:b,student_id:id});if(r.error)throw r.error}s.batches=bs;
      if(ti!==s.time){await patchProfile(id,{class_time:ti||null});s.time=ti}saveSnapSoon();toast('সংরক্ষিত হয়েছে');history.back()}catch(x){saveSnapSoon();tell(x.message)}}}};
V.dup=()=>{const g=new Map(),nn=s=>s.name.toLowerCase().replace(/[\s.]+/g,' ').trim();const add=(k,s)=>{if(!g.has(k))g.set(k,[]);g.get(k).push(s)};
  actives().forEach(s=>{const b=batchTxt(s)+'|'+s.time;add('n|'+nn(s)+'|'+b,s);if(s.mobile)add('m|'+s.mobile+'|'+b,s)});
  const seen=new Set(),out=[];for(const[k,l]of g){if(l.length<2)continue;const id=l.map(s=>s.id).sort().join();if(seen.has(id))continue;seen.add(id);const n=new Set(l.map(nn)).size===1,m=new Set(l.map(s=>s.mobile)).size===1;out.push([n&&m?0:n?1:2,l])}
  out.sort((a,b)=>a[0]-b[0]);const T=['নাম ও মোবাইল দুটোই এক','একই নাম, মোবাইল আলাদা','একই মোবাইল, নাম আলাদা (ভাইবোন হতে পারে)'];
  return{t:'ডুপ্লিকেট',h:`<p class="mut">একই ব্যাচ ও সময়ে সম্ভাব্য ডুপ্লিকেট: ${bn(out.length)}টি</p>`+(out.map(([t,l])=>`<h2>${T[t]}</h2><div class="list">${l.map(s=>li(s)).join('')}</div>`).join('')||'<p class="empty">কোনো ডুপ্লিকেট নেই</p>')}};
let ms={k:'app_id',d:1};
const masterBody=()=>{const ks=[...new Set([...S.fees.values()].map(f=>f.fee_year+'|'+f.fee_month))],v=k=>{const[y,m]=k.split('|');return y*12+MONTHS.indexOf(m)};ks.sort((a,b)=>v(a)-v(b));
  const C=[['app_id','আইডি'],['name','নাম'],['mobile','মোবাইল'],['batch','ব্যাচ'],['time','সময়'],...ks.map(k=>[k,monBn(k)]),['att','উপস্থিতি %'],['avg','গড় নম্বর %']];
  let R=found().map(s=>{const a=attOf(s.id),m=marksOf(s.id).filter(x=>x.present),mx=m.reduce((t,x)=>t+S.exams.get(x.exam_id).max_marks,0),r={id:s.id,app_id:s.app_id,name:s.name,mobile:s.mobile,batch:batchTxt(s),time:s.time,att:a.length?Math.round(a.filter(x=>x.status==='present').length*100/a.length):null,avg:mx?Math.round(m.reduce((t,x)=>t+(x.marks||0),0)*100/mx):null};
    ks.forEach(k=>{const[y,mn]=k.split('|'),f=feeOf(s.id,mn,y);r[k]=f?ST[f.status]+(f.status==='partial'&&f.amount_bdt!=null?' '+f.amount_bdt:''):''});return r});
  
  R.sort((a,b)=>{const x=a[ms.k],y=b[ms.k];if(x==null||x==='')return y==null||y===''?0:1;if(y==null||y==='')return-1;return(typeof x==='number'?x-y:coll.compare(x,y))*ms.d});masterBody.data=[C,R];
  return`<div class="row" style="margin-bottom:8px"><span class="mut" style="flex:1">${bn(R.length)} জন। কলামের নামে চাপ দিলে সাজবে।</span><button class="btn n s" data-a="mcsv">CSV নামান</button></div>
  ${tbl(C.map(([k,t])=>`<th data-a="msort" data-k="${esc(k)}"${k==='name'?' class="st"':''}>${t}${ms.k===k?(ms.d>0?' ▲':' ▼'):''}</th>`).join(''),R.map(r=>`<tr>${C.map(([k])=>k==='name'?`<td class="st"><a href="#s/${r.id}">${esc(r.name)}</a></td>`:`<td>${esc(r[k]??'')}</td>`).join('')}</tr>`).join(''))}<p class="mut">সব সাল একসাথে দেখতে <a href="../students.html">ওয়েবসাইটের তালিকা</a> খুলুন।</p>`};
V.master=()=>withQ('পূর্ণ টেবিল',`${fQ()}<div class="fl">${fBatch()}${fTime()}</div>`,masterBody);
H.msort=d=>{ms={...ms,k:d.k,d:ms.k===d.k?-ms.d:1};redraw()};
const csv=rows=>'\ufeff'+rows.map(r=>r.map(v=>{v=String(v??'');if(/^[=+\-@\t\r]/.test(v))v="'"+v;return'"'+v.replace(/"/g,'""')+'"'}).join(',')).join('\r\n');
function download(name,text,type='text/csv'){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type:type+';charset=utf-8'}));a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),20000)}
H.mcsv=()=>{const[C,R]=masterBody.data;download(`biotech_home_${S.year}.csv`,csv([C.map(c=>c[1]),...R.map(r=>C.map(c=>r[c[0]]))]))};

/* ---------- attendance ---------- */
const segAtt=(sid,date)=>{const a=S.att.get(sid+'|'+date);return`<span class="seg" role="group" aria-label="উপস্থিতি"><button class="p${a?.status==='present'?' on':''}" data-a="at" data-s="${sid}" data-d="${date}" data-v="present" aria-label="উপস্থিত" aria-pressed="${a?.status==='present'}">P</button><button class="a${a?.status==='absent'?' on':''}" data-a="at" data-s="${sid}" data-d="${date}" data-v="absent" aria-label="অনুপস্থিত" aria-pressed="${a?.status==='absent'}">A</button></span>`};
const attOp=(sid,date,st)=>({t:'daily_attendance',op:st?'up':'del',k:{student_id:sid,att_date:date},v:st?{status:st}:null,label:S.students.get(sid).name+' — '+dmy(date)});
H.at=async(d,b)=>{const cur=S.att.get(d.s+'|'+d.d)?.status;if(!await save([attOp(d.s,d.d,cur===d.v?null:d.v)]))return;const n=S.att.get(d.s+'|'+d.d)?.status;$$('button',b.parentNode).forEach(x=>{const on=x.dataset.v===n;x.classList.toggle('on',on);x.setAttribute('aria-pressed',on)});attCount()};
function attCount(){const c=$('#ac');if(!c)return;let p=0,a=0;const l=pool();l.forEach(s=>{const r=S.att.get(s.id+'|'+F.date);if(r)r.status==='present'?p++:a++});c.textContent=`${bn(l.length)} জন · উপস্থিত ${bn(p)} · অনুপস্থিত ${bn(a)} · বাকি ${bn(l.length-p-a)}`}
V.att=()=>withQ('উপস্থিতি',`<div class="fl">${fQ()}<div><label for="fd">তারিখ</label><input id="fd" type="date" data-f="date" value="${F.date}" max="${ymd(new Date())}"></div>${fBatch()}${fTime()}</div>
  <a class="btn f" href="#fast" style="margin-bottom:10px">দ্রুত হাজিরা (শুধু অনুপস্থিতদের চাপুন)</a><div class="row" style="margin-bottom:10px"><button class="btn n s" data-a="scan">QR স্ক্যান</button><a class="btn n s" href="#month">মাসের খাতা</a><button class="btn n s" data-a="never">কখনো অনুপস্থিত নয়</button></div>`,
  ()=>{const l=found(),q=SQ.trim();return`${q?`<p class="mut">${bn(l.length)} জন পাওয়া গেছে</p>`:'<p class="mut" id="ac"></p>'}<div class="list">${l.map(s=>li(s,segAtt(s.id,F.date))).join('')||NOB()}</div>
  ${l.length&&!q?`<div class="bar"><button class="btn f" data-a="rest" data-v="present">বাকি সবাই উপস্থিত</button><button class="btn n f" data-a="rest" data-v="absent">বাকি সবাই অনুপস্থিত</button></div>`:''}`},attCount);
H.rest=async d=>{if(!F.date)return toast('তারিখ বেছে নিন');const l=pool().filter(s=>!S.att.has(s.id+'|'+F.date));if(!l.length)return toast('সবার উপস্থিতি দেওয়া আছে');
  if(!F.batch&&!F.time&&!await ask(`কোনো ব্যাচ বা সময় বাছা নেই। সব ব্যাচের ${bn(l.length)} জনকে ${ST[d.v]} করবেন?`))return;if(await save(l.map(s=>attOp(s.id,F.date,d.v)))){redraw();toast(`${bn(l.length)} জন ${ST[d.v]}`)}};
H.never=()=>{const l=pool().filter(s=>{const a=attOf(s.id);return a.length&&a.every(x=>x.status==='present')});dlg(`<h2>কখনো অনুপস্থিত হয়নি</h2><div class="list" style="max-height:50vh">${l.map(s=>`<div class="li"><span class="idn">${bn(s.app_id)}</span><span class="m">${esc(s.name)}<small>${bn(attOf(s.id).length)} দিন</small></span></div>`).join('')||'<p class="empty">এমন কেউ নেই</p>'}</div><button class="btn n" data-r="" style="margin-top:12px">বন্ধ করুন</button>`)};
V.month=()=>{F.am=F.am||F.date.slice(0,7);const ds=[...new Set([...S.att.values()].filter(a=>a.att_date.startsWith(F.am)).map(a=>a.att_date))].sort();
  return withQ('মাসের খাতা',`<div class="fl">${fQ()}<div><label for="am">মাস</label><input id="am" type="month" data-f="am" value="${F.am}"></div>${fBatch()}${fTime()}</div>`,()=>{const l=found();return ds.length?l.length?tbl(`<th class="st">নাম</th>${ds.map(d=>`<th class="c">${bn(+d.slice(8))}</th>`).join('')}<th class="num">উপস্থিত</th>`,
  l.map(s=>{let p=0;const c=ds.map(d=>{const a=S.att.get(s.id+'|'+d);if(a?.status==='present')p++;return`<td class="c">${a?`<span class="tag ${a.status}">${a.status==='present'?'P':'A'}</span>`:''}</td>`}).join('');return`<tr><td class="st"><a href="#s/${s.id}">${esc(s.name)}</a></td>${c}<td class="num">${bn(p)}</td></tr>`}).join(''))+`<p class="mut">কোনো দিনের উপস্থিতি বদলাতে উপস্থিতি পাতায় সেই তারিখ বেছে নিন।</p>`:NOB():'<p class="empty">এই মাসে উপস্থিতি নেওয়া হয়নি</p>'})};

/* ---------- payments ---------- */
const rateOf=s=>Cn().money?.rates?.[s?.batches[0]]||0;
// One tap = Paid, one tap + amount = Partial. Tapping the active button opens the change/delete box.
const segFee=(sid,k)=>{const[y,m]=k.split('|'),f=feeOf(sid,m,y),st=f?.status,n=S.students.get(sid).name,b=(c,a,on,t)=>`<button class="${c}${on?' on':''}" data-a="${a}" data-s="${sid}" data-k="${k}" aria-pressed="${on}" aria-label="${esc(n)}, ${monBn(k)}: ${t}">${t}</button>`;
  return`<span class="seg fee">${b('p','paid',st==='paid','Paid')}${b('w','part',st==='partial','Partial'+(st==='partial'&&f.amount_bdt!=null?' ৳'+bn(f.amount_bdt):''))}</span>`};
const mNo=k=>{const[y,m]=k.split('|');return y*12+MONTHS.indexOf(m)};
const owed=(s,k)=>{const fs=feesOf(s.id);if(!fs.length)return 0;let n=0;for(let i=mOrd(fs[0]);i<mNo(k);i++)if(feeOf(s.id,MONTHS[i%12],Math.floor(i/12))?.status!=='paid')n++;return n};
V.pay=()=>{const k=F.mon||curMon(),[y,m]=k.split('|');
  return withQ('পেমেন্ট',`<div class="fl">${fQ()}${fMon()}${fBatch()}${fTime()}</div>`,()=>{const q=SQ.trim(),l=found(),g={unpaid:[],partial:[],paid:[]};l.forEach(s=>{const f=feeOf(s.id,m,y);g[f?.status==='paid'?'paid':f?.status==='partial'?'partial':'unpaid'].push(s)});
  const cur=q||F.fst==='all'?l:g[F.fst]||g.unpaid;V.pay.cur=cur;
  return`${q?`<p class="mut">${bn(l.length)} জন পাওয়া গেছে, ${monBn(k)}</p>`:`<div class="tabs">${[['unpaid','বাকি',g.unpaid],['partial','Partial',g.partial],['paid','Paid',g.paid],['all','সবাই',l]].map(([a,t,x])=>`<button data-a="fst" data-k="${a}"${a===F.fst?' class="on"':''}>${t} ${bn(x.length)}</button>`).join('')}</div>
  ${cur.length&&F.fst!=='paid'?`<div class="row" style="margin-bottom:10px"><button class="btn n s" data-a="remind">এই ${bn(cur.length)} জনকে মেসেজ</button></div>`:''}`}
  <div class="list">${cur.map(s=>{const f=feeOf(s.id,m,y),r=rateOf(s),n=owed(s,k),x=[f?.status==='due'&&'বকেয়া লেখা আছে',f?.status==='partial'&&r>f.amount_bdt&&`আর বাকি ৳${bn(r-f.amount_bdt)}`,n&&`আগের ${bn(n)} মাস বাকি`].filter(Boolean).join(' · ');return li(s,segFee(s.id,k),x?`<small class="owe">${x}</small>`:'')}).join('')||(q?NOB():'<p class="empty">এই তালিকায় কেউ নেই</p>')}</div>`})};
H.fst=d=>{F.fst=d.k;render()};
const setFeeU=async(d,r,t)=>{const[y,m]=d.k.split('|'),f=feeOf(d.s,m,y),old=!f?'del':f.status==='partial'?'p'+(f.amount_bdt??0):f.status;if(!await setFee(d.s,d.k,r))return;redraw();
  toast(`${S.students.get(d.s).name}: ${monBn(d.k)} ${t}`,5000);if(S.me?.staff&&old==='del')return;const b=document.createElement('button');b.textContent='ফেরত নিন';b.onclick=async()=>{$('.toast')?.remove();if(await setFee(d.s,d.k,old)){redraw();toast('আগের অবস্থায় ফেরানো হয়েছে')}};$('.toast').append(b)};
H.paid=async d=>{const[y,m]=d.k.split('|');if(feeOf(d.s,m,y)?.status==='paid')return H.fee(d);await setFeeU(d,'paid','Paid')};
H.part=(d,b)=>{const L=b.closest('.li'),had=$('.pf',L);$$('.pf').forEach(e=>e.remove());if(had)return;const[y,m]=d.k.split('|'),f=feeOf(d.s,m,y),r=rateOf(S.students.get(d.s)),e=document.createElement('form');e.className='pf';
  e.innerHTML=`<label for="pa">মোট কত টাকা দিয়েছে${r?` (বেতন ৳${bn(r)})`:''}</label><input id="pa" inputmode="numeric" autocomplete="off" enterkeyhint="done" value="${f?.status==='partial'?f.amount_bdt??'':''}"><button class="btn">জমা</button>`;
  L.append(e);const i=$('#pa',e);i.focus();i.select();e.scrollIntoView({block:'nearest'});
  e.onsubmit=async ev=>{ev.preventDefault();const v=en(i.value).trim();if(!/^\d{1,6}$/.test(v)||!+v){toast('টাকার অংক লিখুন');return i.focus()}
    if(r&&+v>=r&&await ask(`৳${bn(+v)} পুরো বেতনের সমান বা বেশি। Paid হিসেবে জমা করবেন?`,'Paid করুন','না, Partial থাক'))return setFeeU(d,'paid','Paid');await setFeeU(d,'p'+ +v,'Partial ৳'+bn(+v))}};
H.remind=()=>{const k=F.mon||curMon();S.msg={ids:V.pay.cur.map(s=>s.id),text:`আসসালামু আলাইকুম {নাম}, তোমার ${monBn(k)} মাসের বেতন বাকি আছে। অনুগ্রহ করে দ্রুত পরিশোধ করো। — Biotech Home`,sent:{}};go('msg')};
