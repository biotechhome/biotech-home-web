'use strict';
// Data layer: Supabase is the source of truth; IndexedDB holds a snapshot and an outbox.
const SUPABASE_URL='https://sxwqmghmpineouxhjwdw.supabase.co';
const SUPABASE_KEY='sb_publishable_7I-iPhzPnTEW2y2GtEA3oQ_xPcbNjuR'; // public key; RLS protects the data
const sb=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY,{auth:{persistSession:true,autoRefreshToken:true}});
const MONTHS=['January','February','March','April','May','June','July','August','September','October','November','December'];
const BNM=['জানুয়ারি','ফেব্রুয়ারি','মার্চ','এপ্রিল','মে','জুন','জুলাই','আগস্ট','সেপ্টেম্বর','অক্টোবর','নভেম্বর','ডিসেম্বর'];
const MOBILE=/^01[3-9][0-9]{8}$/;
const bn=v=>String(v).replace(/[0-9]/g,d=>'০১২৩৪৫৬৭৮৯'[d]);
const en=v=>String(v??'').replace(/[০-৯]/g,d=>'০১২৩৪৫৬৭৮৯'.indexOf(d));
const pad=n=>String(n).padStart(2,'0');
const ymd=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const coll=new Intl.Collator('bn',{numeric:true,sensitivity:'base'});

/* ---------- IndexedDB ---------- */
const DB=new Promise((ok,no)=>{const r=indexedDB.open('bh-teacher',1);
  r.onupgradeneeded=()=>{r.result.createObjectStore('kv');r.result.createObjectStore('ops',{keyPath:'id',autoIncrement:true})};
  r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
async function idb(store,mode,fn){const db=await DB;return new Promise((ok,no)=>{const tx=db.transaction(store,mode);const q=fn(tx.objectStore(store));
  tx.oncomplete=()=>ok(q&&q.result);tx.onerror=()=>no(tx.error);tx.onabort=()=>no(tx.error)})}
const kvGet=k=>idb('kv','readonly',s=>s.get(k)),kvSet=(k,v)=>idb('kv','readwrite',s=>s.put(v,k)),kvDel=k=>idb('kv','readwrite',s=>s.delete(k));
const opsAll=()=>idb('ops','readonly',s=>s.getAll());

/* ---------- state ---------- */
const T={
  fee_payments:{keys:['student_id','fee_month','fee_year'],vals:['status','amount_bdt'],store:'fees'},
  daily_attendance:{keys:['student_id','att_date'],vals:['status'],store:'att'},
  exam_marks:{keys:['student_id','exam_id'],vals:['marks','present','mcq','cq'],store:'marks'},
  exams:{keys:['id'],vals:['session_year','app_id','name','max_marks','exam_date','chapter','mcq_max','cq_max'],store:'exams'}};
const S={year:0,years:[],me:null,online:navigator.onLine,students:new Map(),batches:[],fees:new Map(),att:new Map(),marks:new Map(),exams:new Map(),at:0,ops:[],conf:{}};
const kOf=(t,k)=>T[t].keys.map(x=>k[x]).join('|');
const pick=(o,ks)=>Object.fromEntries(ks.map(k=>[k,o[k]??null]));
const same=(a,b)=>JSON.stringify(a??null)===JSON.stringify(b??null);

async function pageAll(make){ // every page, stable order supplied by the caller
  const N=1000;const a=await make({count:'exact'}).range(0,N-1);if(a.error)throw a.error;
  const out=a.data.slice(),tot=a.count||0,jobs=[];
  for(let f=N;f<tot;f+=N)jobs.push(f);
  for(let i=0;i<jobs.length;i+=5){const rs=await Promise.all(jobs.slice(i,i+5).map(f=>make({}).range(f,f+N-1)));
    for(const r of rs){if(r.error)throw r.error;out.push(...r.data)}}
  return out}

async function fetchYear(y){
  if(S.me?.staff){const r=await sb.rpc('staff_year',{p_year:y});if(r.error)throw r.error;return{year:y,at:Date.now(),care:null,...r.data}}
  const [ps,bs,fe,at,ex,mk,care]=await Promise.all([
    pageAll(o=>sb.from('profiles').select('id,student_code,app_id,full_name,mobile,status,class_time,photo_path,batch_members(batch_id)',o).eq('role','student').eq('session_year',y).order('id')),
    pageAll(o=>sb.from('batches').select('id,name,session_year,is_active',o).eq('session_year',y).order('id')),
    pageAll(o=>sb.from('fee_payments').select('student_id,fee_month,fee_year,status,amount_bdt,profiles!inner(session_year)',o).eq('profiles.session_year',y).order('id')),
    pageAll(o=>sb.from('daily_attendance').select('student_id,att_date,status,profiles!inner(session_year)',o).eq('profiles.session_year',y).order('student_id').order('att_date')),
    pageAll(o=>sb.from('exams').select('id,session_year,app_id,name,max_marks,exam_date,chapter,mcq_max,cq_max',o).eq('session_year',y).order('id')),
    pageAll(o=>sb.from('exam_marks').select('student_id,exam_id,marks,present,mcq,cq,exams!inner(session_year)',o).eq('exams.session_year',y).order('student_id').order('exam_id')),
    careFetch(y).catch(e=>(console.warn('care',e.message),null))]);
  const strip=(t,r)=>({...pick(r,T[t].keys),...pick(r,T[t].vals)});
  return{year:y,at:Date.now(),care,
    students:ps.map(p=>({id:p.id,code:p.student_code||'',app_id:p.app_id,name:p.full_name,mobile:p.mobile||'',status:p.status,time:p.class_time||'',photo:p.photo_path||'',batches:(p.batch_members||[]).map(b=>b.batch_id)})),
    batches:bs,fees:fe.map(r=>strip('fee_payments',r)),att:at.map(r=>strip('daily_attendance',r)),exams:ex.map(r=>strip('exams',r)),marks:mk.map(r=>strip('exam_marks',r))}}
function useSnap(d){S.care=d.care||(S.year===d.year?S.care:null);S.year=d.year;S.at=d.at;S.students=new Map(d.students.map(s=>[s.id,s]));S.batches=d.batches;
  S.fees=new Map(d.fees.map(r=>[kOf('fee_payments',r),r]));S.att=new Map(d.att.map(r=>[kOf('daily_attendance',r),r]));
  S.exams=new Map(d.exams.map(r=>[r.id,r]));S.marks=new Map(d.marks.map(r=>[kOf('exam_marks',r),r]));
  S.ops.filter(o=>o.year===S.year).forEach(applyLocal);S._ix=null}
const toSnap=()=>({care:S.care,year:S.year,at:S.at,students:[...S.students.values()],batches:S.batches,fees:[...S.fees.values()],att:[...S.att.values()],exams:[...S.exams.values()],marks:[...S.marks.values()]});
let snapT;const saveSnapSoon=()=>{clearTimeout(snapT);snapT=setTimeout(()=>kvSet('snap:'+S.year,toSnap()),400)};
async function loadYear(y,{net=true}={}){ // cached copy first, then the network copy
  S.ops=await opsAll();const c=await kvGet('snap:'+y);
  if(c)useSnap(c);else{S.year=y;S.at=0;['students','fees','att','marks','exams'].forEach(k=>S[k]=new Map());S.batches=[];S._ix=null}
  if(net&&navigator.onLine){const d=await fetchYear(y);S.ops=await opsAll();if(S.year===y||!S.year){useSnap(d);await kvSet('snap:'+y,toSnap())}}
  return S.at>0}

/* ---------- fast lookups ---------- */
function ix(){if(S._ix)return S._ix;const g=m=>{const o=new Map();for(const r of m.values()){let a=o.get(r.student_id);if(!a)o.set(r.student_id,a=[]);a.push(r)}return o};
  return S._ix={fees:g(S.fees),att:g(S.att),marks:g(S.marks)}}
const feeOf=(sid,m,y)=>S.fees.get(sid+'|'+m+'|'+y);
const mOrd=r=>r.fee_year*12+MONTHS.indexOf(r.fee_month);
const feesOf=s=>(ix().fees.get(s)||[]).slice().sort((a,b)=>mOrd(a)-mOrd(b));
const attOf=s=>(ix().att.get(s)||[]).slice().sort((a,b)=>a.att_date<b.att_date?1:-1);
const marksOf=s=>(ix().marks.get(s)||[]).filter(m=>S.exams.has(m.exam_id)).sort((a,b)=>S.exams.get(a.exam_id).app_id-S.exams.get(b.exam_id).app_id);
const bName=id=>(S.batches.find(b=>b.id===id)||{}).name||'';
const batchTxt=s=>s.batches.map(bName).filter(Boolean).join(', ');
const examList=()=>[...S.exams.values()].sort((a,b)=>b.app_id-a.app_id);
const actives=()=>[...S.students.values()].filter(s=>s.status!=='blocked');
const times=()=>{const d=['২টা','৩টা','৪টা','৫টা','৬টা','৭টা','৮টা'];return[...new Set([...d,...(S.conf.times||[]),...[...S.students.values()].map(s=>s.time).filter(Boolean)])].sort((a,b)=>coll.compare(en(a),en(b)))};

/* ---------- outbox ---------- */
function applyLocal(o){const m=S[T[o.t].store],k=kOf(o.t,o.k);if(o.op==='del')m.delete(k);else m.set(k,{...o.k,...o.v});S._ix=null}
// list: [{t,op,k,v,label}]  Saves locally first, then sends.
async function save(list){
  if(S.me?.staff&&list.some(n=>n.op==='del')){toast('সহকারী কিছু মুছতে পারেন না');return false}
  if(!await window.mayWrite())return false;
  const have=await opsAll(),now=Date.now();
  await idb('ops','readwrite',st=>{for(const n of list){
    const kk=kOf(n.t,n.k),cur=S[T[n.t].store].get(kk);const old=have.find(h=>h.t===n.t&&kOf(h.t,h.k)===kk);
    const v=n.op==='del'?null:pick(n.v,T[n.t].vals);
    if(!old&&n.op!=='del'&&cur&&same(pick(cur,T[n.t].vals),v))continue;
    const row={t:n.t,op:n.op,k:pick(n.k,T[n.t].keys),v,label:n.label||'',year:S.year,at:now+Math.random(),
      prev:old?old.prev:(cur?pick(cur,T[n.t].vals):null),off:old?old.off:!navigator.onLine};
    if(old)row.id=old.id;st.put(row);applyLocal(row)}});
  S.ops=await opsAll();saveSnapSoon();window.onSync&&onSync();flush();return true}

let busy=false,again=false;
async function flush(){
  if(busy){again=true;return}if(!navigator.onLine)return;busy=true;window.onSync&&onSync();
  try{const run=async()=>{for(;;){
      const all=(await opsAll()).filter(o=>!o.err&&!o.conflict);if(!all.length)break;
      const f=all[0],grp=[];for(const o of all){if(o.t!==f.t||o.op!==f.op||!!o.off!==!!f.off||grp.length>=200)break;grp.push(o)}
      if(!await sendGroup(grp))break}};
    if(navigator.locks)await navigator.locks.request('bh-flush',run);else await run();
    if(!(await opsAll()).length){S.lastSync=Date.now();kvSet('lastSync',S.lastSync)}
  }catch(e){console.warn('flush',e.message)}
  S.ops=await opsAll();busy=false;window.onSync&&onSync();if(again){again=false;flush()}}
const isNet=r=>!r.status||/fetch|network|load failed/i.test(r.error?.message||'');
async function putOp(o,x){await idb('ops','readwrite',s=>s.put({...o,...x}))}
async function doneOps(g){const now=await opsAll();await idb('ops','readwrite',s=>{for(const o of g){const c=now.find(n=>n.id===o.id);
  if(c&&c.at===o.at)s.delete(o.id);else if(c)s.put({...c,prev:o.v,off:false})}})} // edited while sending: keep the newer edit
async function sendGroup(g){const def=T[g[0].t];
  if(g[0].off){ // written offline: has the server row changed since?
    const ids=[...new Set(g.map(o=>o.k[def.keys[0]]))],srv=new Map();
    for(let i=0;i<ids.length;i+=40){const part=ids.slice(i,i+40);
      try{(await pageAll(o=>{let q=sb.from(g[0].t).select([...def.keys,...def.vals].join(','),o).in(def.keys[0],part);def.keys.forEach(k=>q=q.order(k));return q})).forEach(r=>srv.set(kOf(g[0].t,r),pick(r,def.vals)))}
      catch(e){return false}}
    const ok=[];for(const o of g){const s=srv.get(kOf(o.t,o.k))||null;
      if(same(s,o.prev)||same(s,o.v))ok.push(o);else await putOp(o,{conflict:true,server:s})}
    if(!ok.length)return true;g=ok}
  const r=await write(g);if(!r.error){await doneOps(g);return true}
  if(isNet(r)||r.status===401)return false;
  for(const o of g){const q=g.length===1?r:await write([o]);if(!q.error)await doneOps([o]);else if(isNet(q)||q.status===401)return false;else await putOp(o,{err:q.error.message||'error'})}
  return true}
async function write(g){const def=T[g[0].t];
  if(g[0].op==='del'){for(const o of g){const r=await sb.from(o.t).delete().match(o.k);if(r.error)return r}return{}}
  return sb.from(g[0].t).upsert(g.map(o=>({...o.k,...o.v})),{onConflict:def.keys.join(',')})}
async function resolveOp(id,mine){const o=(await opsAll()).find(x=>x.id===id);if(!o)return;
  if(mine){const{err,conflict,server,...r}=o;await idb('ops','readwrite',s=>s.put({...r,prev:conflict?server:o.prev,off:false}))}
  else{await idb('ops','readwrite',s=>s.delete(id));if(o.year===S.year){const v=o.conflict?o.server:o.prev;applyLocal(v?{...o,op:'up',v}:{...o,op:'del'});saveSnapSoon()}}
  S.ops=await opsAll();onSync();flush()}

/* ---------- edge functions ---------- */
async function callFn(name,body){const{data:{session}}=await sb.auth.getSession();if(!session)throw new Error('আবার লগইন করুন।');
  let r;try{r=await fetch(SUPABASE_URL+'/functions/v1/'+name,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+session.access_token,apikey:SUPABASE_KEY},body:JSON.stringify(body)})}
  catch(e){throw new Error('ইন্টারনেট সংযোগে সমস্যা। আবার চেষ্টা করুন।')}
  const j=await r.json().catch(()=>({}));if(!r.ok){const e=new Error(FNERR[j.error]||j.error||'কাজটি হয়নি।');e.code=r.status;e.raw=j.error;throw e}return j}
const FNERR={'This session is not set up':'এই সাল এখনো খোলা হয়নি (আরও → নতুন সাল)।','This student number already exists':'এই আইডি আগে থেকেই আছে।','Invalid mobile number':'মোবাইল নম্বর সঠিক নয়।','Admins only':'শুধু অ্যাডমিন এই কাজ করতে পারেন।','Invalid or expired session':'আবার লগইন করুন।'};

/* ---------- login ---------- */
async function whoami(){ // {me} | {offline:true} | {}
  const cached=await kvGet('me');
  if(!navigator.onLine)return cached?{me:cached,offline:true}:{};
  try{const r=await Promise.race([sb.auth.getSession(),new Promise((_,n)=>setTimeout(()=>n(new Error('timeout')),9000))]);
    const s=r.data.session;if(!s)return cached&&r.error&&isNet({error:r.error})?{me:cached,offline:true}:{};
    const p=await sb.from('profiles').select('id,full_name,role,status').eq('id',s.user.id).maybeSingle();
    if(p.error)return cached&&cached.id===s.user.id&&isNet(p)?{me:cached,offline:true}:{};
    if(!p.data||p.data.role!=='admin'||p.data.status!=='active'){const q=await sb.rpc('my_staff');if(q.error&&isNet(q)&&cached?.id===s.user.id&&cached.staff)return{me:cached,offline:true};if(!q.data)return{denied:true};const me={...p.data,staff:q.data.kind};await kvSet('years',q.data.years);await kvSet('me',me);return{me}}
    await kvSet('me',p.data);return{me:p.data}}
  catch(e){return cached?{me:cached,offline:true}:{}}}
async function wipeLocal(){await idb('kv','readwrite',s=>s.clear());await idb('ops','readwrite',s=>s.clear())}

/* ---------- Google Sheet (same format as the old app) ---------- */
function pivot(snaps){const ms=new Set(),es=new Set(),ds=new Set(),rows=[];
  const all=[];for(const d of snaps){const ex=new Map(d.exams.map(e=>[e.id,e])),bt=new Map(d.batches.map(b=>[b.id,b.name])),by=new Map(d.students.map(s=>[s.id,{y:d.year,s,p:{},e:{},a:{}}]));
    d.fees.forEach(f=>{const r=by.get(f.student_id);if(!r)return;ms.add(f.fee_month);const c=f.status[0].toUpperCase()+f.status.slice(1);r.p[f.fee_month]=c+(f.status==='partial'&&f.amount_bdt!=null?` (৳${f.amount_bdt})`:'')});
    d.marks.forEach(m=>{const r=by.get(m.student_id),e=ex.get(m.exam_id);if(!r||!e)return;es.add(e.name);r.e[e.name]=m.present?`${m.marks}/${e.max_marks}`:'Absent'});
    d.att.forEach(a=>{const r=by.get(a.student_id);if(!r)return;ds.add(a.att_date);r.a[a.att_date]=a.status==='present'?'Present':'Absent'});
    const l=[...by.values()].sort((a,b)=>a.s.name<b.s.name?-1:a.s.name>b.s.name?1:0);l.forEach(r=>r.b=r.s.batches.map(i=>bt.get(i)).filter(Boolean).join(', '));all.push(...l)}
  const M=MONTHS.filter(m=>ms.has(m)),E=[...es].sort(),D=[...ds].sort();
  for(const r of all)rows.push([r.y,r.s.app_id,r.s.name,r.s.mobile,r.b,r.s.time,...M.map(m=>r.p[m]||''),...E.map(e=>r.e[e]||''),...D.map(x=>r.a[x]||''),Object.values(r.a).filter(v=>v==='Present').length]);
  return{headers:['সাল','আইডি','নাম','মোবাইল','ব্যাচ','সময়',...M.map(m=>'পেমেন্ট: '+m),...E.map(e=>'পরীক্ষা: '+e),...D.map(d=>'উপস্থিতি: '+d),'মোট উপস্থিত দিন'],rows}}
async function sheetCall(body){const u=S.conf.sheetUrl;if(!u)throw new Error('আগে Google Sheet-এর লিংক দিন (আরও → Google Sheet)।');
  let r;try{r=await fetch(u,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify(body)})}catch(e){throw new Error('Google Sheet-এ পৌঁছানো যায়নি।')}
  const t=(await r.text()).trim();let j;try{j=JSON.parse(t)}catch(e){throw new Error('Google Sheet ঠিক উত্তর দেয়নি। Apps Script-এ "Who has access" অবশ্যই "Anyone" থাকতে হবে।')}
  if(j.ok===false)throw new Error(j.error||'Google Sheet কাজটি নেয়নি।');return j}
