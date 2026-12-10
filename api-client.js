(() => {
'use strict';
// Static demo only; no real credentials or shared accounts. Configure a verified server
// before enabling production authentication.
const key='studiflow_demo_v1';
let active=null; const read=()=>JSON.parse(localStorage.getItem(key)||'{}');
const write=v=>localStorage.setItem(key,JSON.stringify(v));
const message=()=>({he:'פעולה זו דורשת שרת מחובר. גרסת ההדגמה מקומית בלבד.',ar:'هذه العملية تحتاج خادماً متصلاً. النسخة التجريبية محلية فقط.',en:'This feature requires a connected server. The demo is local only.'}[document.documentElement.lang]||'Server required');
const reject=async()=>{throw new Error(message())};
function record(){const all=read(),entry=all[active];if(!entry)throw new Error(message());return {all,entry}}
function snapshot(){const {entry}=record(); return {user:entry.user,state:entry.state}}
function save(fn){const {all,entry}=record();fn(entry);write(all)}
const demoAPI={
 async demo(){active='demo';const all=read();if(!all.demo){all.demo={user:{fullName:'Demo Student',username:'demo',avatarId:'grad_emerald',studyStage:'university',studyDetails:{},language:document.documentElement.lang||'he',theme:'academic'},state:{},files:[]};write(all)}sessionStorage.setItem('sf_demo_active','1');return snapshot()},
 async me(){if(sessionStorage.getItem('sf_demo_active')==='1')return this.demo();return null},
 register:reject,login:reject,forgotPassword:reject,resetPassword:reject,
 logout(){active=null;sessionStorage.removeItem('sf_demo_active')},
 async updateProfile(patch){save(e=>Object.assign(e.user,patch));return snapshot()},
 async saveState(state){if(active)save(e=>e.state=JSON.parse(JSON.stringify(state)))},
 async listFiles(){return record().entry.files||[]},
 async saveFile(file){save(e=>{e.files=(e.files||[]).filter(f=>f.id!==file.id);e.files.push(file)})},
 async deleteFile(id){save(e=>e.files=(e.files||[]).filter(f=>f.id!==id))},
 aiChat:reject,aiExplain:reject
};
const endpoint = async (path, body) => {
 const res=await fetch('/api/'+path,{method:body===undefined?'GET':'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});
 const data=await res.json().catch(()=>null);
 if(!res.ok)throw new Error(data?.error||'SERVER_UNAVAILABLE');
 return data;
};
let demoMode=false;
const remote={
 register:body=>endpoint('register',body),login:(username,password)=>endpoint('login',{username,password}),
 me:()=>endpoint('me'),logout:()=>endpoint('logout',{}),
 updateProfile:body=>endpoint('profile',body),saveState:body=>endpoint('state',body),listFiles:()=>endpoint('files/list',{}),saveFile:body=>endpoint('files/save',body),deleteFile:id=>endpoint('files/delete',{id}),aiChat:body=>endpoint('ai',body),aiExplain:body=>endpoint('ai',body),
 forgotPassword:reject,resetPassword:reject
};
window.StudiFlowAPI={...remote,async demo(){demoMode=true;return demoAPI.demo()},async me(){if(sessionStorage.getItem('sf_demo_active')==='1'){demoMode=true;return demoAPI.me()}return remote.me().catch(()=>null)}};
for(const k of ['updateProfile','saveState','listFiles','saveFile','deleteFile','aiChat','aiExplain','logout'])window.StudiFlowAPI[k]=(...args)=>{const service=demoMode?demoAPI:remote;const result=service[k](...args);if(k==='logout')demoMode=false;return result};
})();

