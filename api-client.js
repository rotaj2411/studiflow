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
window.StudiFlowAPI={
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
})();
