// Shared by course.html and classroom.html. The real checks are on the server; this file only talks to them.
const DEV=(()=>{try{let d=localStorage.getItem('bh-dev');if(!/^[A-Za-z0-9-]{20,64}$/.test(d||'')){d=crypto.randomUUID();localStorage.setItem('bh-dev',d)}return d}catch(_){return crypto.randomUUID()}})();
const DEVL=(()=>{const u=navigator.userAgent;const b=/Edg\//.test(u)?'Edge':/OPR\//.test(u)?'Opera':/SamsungBrowser/.test(u)?'Samsung Internet':/Firefox/.test(u)?'Firefox':/Chrome/.test(u)?'Chrome':/Safari/.test(u)?'Safari':'Browser';
 const o=/Android/.test(u)?'Android':/iPhone|iPad/.test(u)?'iPhone':/Windows/.test(u)?'Windows':/Mac/.test(u)?'Mac':'Linux';return b+' · '+o})();
const GATE={need_device:'এই ব্রাউজারে দেখা যাচ্ছে না। Chrome দিয়ে আবার খুলুন।',device_limit:'আপনার আইডিতে যতগুলো ডিভাইস চলে, সব পূর্ণ হয়ে গেছে। নতুন ফোন বা কম্পিউটার যোগ করতে শিক্ষককে জানান।',
 busy:'আপনার আইডি দিয়ে এখন অন্য একটি ডিভাইসে দেখা হচ্ছে। একসাথে একটি ডিভাইসেই দেখা যায়।',blocked:'এই ডিভাইস বা আইডির অনুমতি বন্ধ আছে। শিক্ষকের সাথে যোগাযোগ করুন।',
 too_fast:'খুব দ্রুত অনেক পাতা খোলা হয়েছে। ১০ মিনিট পরে আবার চেষ্টা করুন।',no_access:'এই কোর্সে আপনার ভর্তি নেই বা মেয়াদ শেষ।',strict:'এই কনটেন্টটি নতুন নিয়মে তোলা হচ্ছে। শীঘ্রই এখানে পাওয়া যাবে।',
 no_vdo:'ভিডিওটি এখনো চালু হয়নি। শিক্ষককে জানান।',vdo_error:'ভিডিও খোলা যাচ্ছে না। একটু পরে আবার চেষ্টা করুন।',early:'ক্লাস শুরুর ১০ মিনিট আগে ঢোকা যাবে।',over:'এই ক্লাস শেষ হয়ে গেছে।',off:'লাইভ ক্লাস এখন বন্ধ আছে।',no_link:'ক্লাসের লিংক এখনো দেওয়া হয়নি। একটু পরে আবার চেষ্টা করুন।',not_found:'ক্লাসটি পাওয়া যায়নি বা বাতিল হয়েছে।',login:'আবার লগইন করুন।'};
const bnN=n=>Number(n).toLocaleString('bn-BD');
const el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e};
const bnT=d=>{d=new Date(d);const h=d.getHours(),p=h<4?'রাত':h<6?'ভোর':h<12?'সকাল':h<16?'দুপুর':h<18?'বিকাল':h<20?'সন্ধ্যা':'রাত';return p+' '+(h%12||12).toLocaleString('bn-BD')+':'+String(d.getMinutes()).padStart(2,'0').replace(/\d/g,x=>'০১২৩৪৫৬৭৮৯'[x])};
const when=d=>new Date(d).toLocaleDateString('bn-BD',{weekday:'long',day:'numeric',month:'long'})+', '+bnT(d);
sb.auth.getSession().then(({data:{session}})=>{const a=document.querySelector('#navauth a');if(session&&a){a.href='classroom.html';a.textContent='আমার ক্লাসরুম'}});
