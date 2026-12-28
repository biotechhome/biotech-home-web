'use strict';
function loginPage(msg=''){$('#top').hidden=$('#nav').hidden=true;$('#v').innerHTML=`<form class="card login" id="lf"><img src="../assets/logo-clear.png" alt="Biotech Home"><h1 style="text-align:center">শিক্ষক ও সহকারী লগইন</h1>${msg?`<p class="note e">${esc(msg)}</p>`:''}<label for="em">ইমেইল (সহকারী হলে মোবাইল নম্বর)</label><input id="em" type="text" autocapitalize="off" autocomplete="username" required><label for="pw">পাসওয়ার্ড</label><input id="pw" type="password" autocomplete="current-password" required><button class="btn f" style="margin-top:14px" id="lb">লগইন</button></form>`;
  $('#lf').onsubmit=async e=>{e.preventDefault();const b=$('#lb');b.disabled=true;const{error}=await sb.auth.signInWithPassword({email:(v=>MOBILE.test(v)?v+'@m.biotechhome.invalid':v)(en($('#em').value).trim()),password:$('#pw').value});if(error)return loginPage(/invalid login/i.test(error.message)?'ইমেইল, মোবাইল বা পাসওয়ার্ড মেলেনি।':'লগইন হয়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন।');start()}}
async function start(){
  S.conf=await kvGet('conf')||{};S.ops=await opsAll();const w=await whoami();
  if(w.denied){return loginPage('এই অ্যাপ শুধু শিক্ষক ও তাঁর সহকারীর জন্য।')}
  if(!w.me)return loginPage();S.me=w.me;document.body.classList.toggle('staff',!!S.me.staff);document.body.classList.toggle('evaluator',S.me.staff==='evaluator');S.offline=!!w.offline;lockScreen();
  let ys=[];if(!w.offline&&!S.me.staff){const r=await sb.from('batches').select('session_year').not('session_year','is',null).limit(1000);if(!r.error){ys=r.data.map(x=>x.session_year);await kvSet('years',ys)}}
  if(!ys.length)ys=await kvGet('years')||[];const d=new Date(),next=d.getFullYear()+(d.getMonth()>5?1:0);S.years=[...new Set([...ys,...(S.conf.xyears||[])])].sort();if(!S.years.length)S.years=[next];
  const y=S.years.includes(S.conf.year)?S.conf.year:S.years.find(v=>v>=next)||S.years.at(-1);
  await loadYear(y,{net:false});if(S.at)render();else $('#v').innerHTML='<p class="empty">প্রথমবার তথ্য আনা হচ্ছে…</p>';
  if(!w.offline){try{await loadYear(y);if(!$('dialog[open]')&&!$('form.card:not(.login)'))render()}catch(e){if(!S.at)render();toast('নতুন তথ্য আনা যায়নি')}flush();
    if(!S.me.staff&&S.conf.sheetAuto&&S.conf.sheetAt&&Date.now()-S.conf.sheetAt>20*36e5&&!S.ops.length)sheetPush(true).catch(e=>toast('Sheet-এ পাঠানো যায়নি: '+e.message))}
  else if(!S.at)render()}
$('#back').onclick=()=>history.length>1?history.back():go('home');
$('#sync').onclick=()=>S.ops.length?go('ops'):H.reload({},$('#sync'));
addEventListener('hashchange',()=>{if(!S.me)return;scrollTo(0,0);render()});
addEventListener('online',()=>{onSync();if(S.offline)start();else flush()});addEventListener('offline',()=>onSync());
let hid=0;document.addEventListener('visibilitychange',()=>{if(document.hidden)hid=Date.now();else{if(hid&&Date.now()-hid>6e4)lockScreen();if(S.me)flush()}});
if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js',{scope:'./'}).catch(()=>{});
navigator.storage?.persist?.();
start().catch(e=>{$('#v').innerHTML=`<p class="empty">চালু হয়নি: ${esc(e.message)}</p>`});
