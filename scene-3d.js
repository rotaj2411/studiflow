(() => {
'use strict';
const scenes=new Map();
const themes={academic:{bg:0xe1f3e7,accent:0x15803d,base:0xb8dbbd,icon:'🎓'},flowers:{bg:0xfce7f3,accent:0xec4899,base:0xf8b4d9,icon:'🌸'},galaxy:{bg:0x16183d,accent:0xa78bfa,base:0x4338ca,icon:'🪐'}};
const avatars=[['grad_emerald','🎓','סטודנט','طالب','Student'],['book_pink','📚','קורא','قارئ','Reader'],['star_gold','⭐','כוכב','نجمة','Star'],['rocket_blue','🚀','חוקר','مستكشف','Explorer']];
const AVATARS_3D=avatars.map(([id,icon,he,ar,en])=>({id,icon,label:{he,ar,en}}));
function renderAvatar3D(id,size=42){return '<span style="display:inline-grid;place-items:center;width:'+Number(size)+'px;height:'+Number(size)+'px;font-size:'+Math.round(size*.72)+'px">'+(AVATARS_3D.find(a=>a.id===id)||AVATARS_3D[0]).icon+'</span>'}
function disposeScene(key){scenes.get(key)?.();scenes.delete(key)}
function mount(key,id,theme,kind,onClick,count=0){
 disposeScene(key);
 const el=document.getElementById(id);if(!el)return {};
 const p=themes[theme]||themes.academic;
 el.replaceChildren();
 const fallback=()=>{
  const flowers=Array.from({length:Math.min(24,count)},(_,i)=>{
    const x=160+(Math.sin(i*2.4)*Math.min(60,8+Math.sqrt(i)*13)),y=43+(i%5)*12;
    return '<path d="M160 139Q'+x+' 105 '+x+' '+y+'" stroke="#4d8258" stroke-width="3" fill="none"/><g transform="translate('+x+' '+y+')">'+Array.from({length:7},(_,j)=>'<ellipse rx="9" ry="17" cy="-8" fill="url(#petal)" transform="rotate('+j*360/7+')"/>').join('')+'<circle r="5" fill="#e7bb64"/></g>';
  }).join('');
  const flowerBag='<svg role="img" aria-label="Flower bag" viewBox="0 0 320 210" style="height:100%;width:100%"><defs><radialGradient id="petal"><stop stop-color="#ffe4ed"/><stop offset="1" stop-color="#bd3c6c"/></radialGradient><linearGradient id="bag" x2="1" y2="1"><stop stop-color="#f8d6bd"/><stop offset="1" stop-color="#b98070"/></linearGradient></defs><ellipse cx="160" cy="190" rx="95" ry="9" fill="#8f526326"/>'+flowers+'<path d="M91 118L112 185H212L229 118Z" fill="url(#bag)" stroke="#aa7366"/><path d="M123 122C123 71 197 71 197 122" fill="none" stroke="#9d6b59" stroke-width="6"/><path d="M151 149L160 141 169 149 160 158Z" fill="#c95078"/></svg>';
  if(kind==='reward'&&theme==='flowers')el.innerHTML=flowerBag;
  else el.innerHTML='<div style="display:grid;place-items:center;height:100%;min-height:90px;border-radius:16px;font-size:clamp(34px,10vw,90px)">'+(kind==='reward'?(theme==='galaxy'?'⭐':'🏆'):kind==='buddy'?'🎓':kind==='fact'?'📚':p.icon)+'</div>';
  if(onClick)el.onclick=onClick;
  return {triggerReaction:()=>{},celebrateReward:()=>{if(!matchMedia('(prefers-reduced-motion: reduce)').matches)el.animate([{transform:'scale(.94)'},{transform:'scale(1)'}],{duration:650});}};
 };
 if(!window.THREE)return fallback();
 const T=window.THREE;let renderer;
 try{renderer=new T.WebGLRenderer({antialias:true,alpha:false});}catch{return fallback()}
 const scene=new T.Scene();scene.background=new T.Color(p.bg);
 const camera=new T.PerspectiveCamera(45,1,.1,100);camera.position.set(5,4,7);camera.lookAt(0,.6,0);
 renderer.setPixelRatio(Math.min(devicePixelRatio||1,2));el.appendChild(renderer.domElement);
 scene.add(new T.HemisphereLight(0xffffff,0x777799,1.6));const sun=new T.DirectionalLight(0xffffff,2);sun.position.set(4,6,3);scene.add(sun);
 const group=new T.Group();scene.add(group);
 const blooms=[]; let celebration=0;
 const mesh=(geometry,color,x,y,z,parent=group)=>{const m=new T.Mesh(geometry,new T.MeshStandardMaterial({color,roughness:.65}));m.position.set(x,y,z);parent.add(m);return m};
 mesh(new T.CylinderGeometry(2.5,2.75,.35,48),p.base,0,-.28,0);
 if(kind==='reward'){
  if(theme==='flowers'){
    // Sculpted paper gift bag with a hollow mouth, folded sides and ribbon handles.
    const bag=new T.Group();group.add(bag);
    const paper=0xe7b5a1, side=0xc99085;
    mesh(new T.BoxGeometry(1.62,1.2,.075),paper,0,.65,.53,bag);
    mesh(new T.BoxGeometry(1.62,1.2,.075),paper,0,.65,-.53,bag);
    for(const x of [-.79,.79])mesh(new T.BoxGeometry(.075,1.2,1.05),side,x,.65,0,bag);
    mesh(new T.BoxGeometry(1.62,.09,1.1),side,0,.08,0,bag);
    for(const z of [-.56,.56]){
      const curve=new T.CatmullRomCurve3([new T.Vector3(-.48,1.09,z),new T.Vector3(-.42,1.58,z),new T.Vector3(0,1.75,z),new T.Vector3(.42,1.58,z),new T.Vector3(.48,1.09,z)]);
      mesh(new T.TubeGeometry(curve,40,.045,12,false),0xa66d64,0,0,0,bag);
    }
    const colors=[0xc73b70,0xe99bb7,0xf1c9cb,0xa65a98,0xd95d89,0xffead6];
    for(let i=0;i<Math.min(24,count);i++){
      const a=i*2.39996,r=.13+Math.sqrt(i)*.12,x=Math.cos(a)*r,z=Math.sin(a)*r*.7,h=1.8+(i%5)*.14;
      const stem=mesh(new T.CylinderGeometry(.022,.028,h-.3,10),0x36724c,x,(h+.3)/2,z);
      stem.rotation.z=(i%3-1)*.045;
      for(const sign of [-1,1]){
        const leaf=mesh(new T.SphereGeometry(.2,18,12),0x4b8158,x+sign*.12,h-.53,z);
        leaf.scale.set(1,.18,.46);leaf.rotation.z=sign*.55;
      }
      const bloom=new T.Group();bloom.position.set(x,h,z);group.add(bloom);blooms.push(bloom);
      for(let layer=0;layer<3;layer++)for(let j=0;j<7;j++){
        const angle=j*Math.PI*2/7+layer*.35,radius=.12+layer*.075;
        const petal=mesh(new T.SphereGeometry(1,20,14),colors[i%colors.length],Math.cos(angle)*radius,.06+layer*.008,Math.sin(angle)*radius,bloom);
        petal.scale.set(.20-layer*.022,.055,.105);petal.rotation.y=-angle;petal.rotation.z=.32-layer*.09;
      }
      mesh(new T.SphereGeometry(.092,20,14),0xdeb45b,0,.11,0,bloom);
    }
  }else if(theme==='galaxy'){
    for(let i=0;i<Math.min(15,count);i++){const star=new T.Shape();for(let j=0;j<10;j++){const a=j*Math.PI/5,r=j%2?.16:.34;const x=Math.cos(a)*r,y=Math.sin(a)*r;j?star.lineTo(x,y):star.moveTo(x,y)}star.closePath();mesh(new T.ExtrudeGeometry(star,{depth:.12,bevelEnabled:true,bevelSize:.035,bevelThickness:.03}),0xfde047,(i%5-2)*.72,.35+Math.floor(i/5)*.7,0);}
  }else{
    for(let i=0;i<Math.min(12,count);i++){const x=(i%4-1.5)*.8,y=.15+Math.floor(i/4)*.8;mesh(new T.CylinderGeometry(.27,.14,.35,24,1,true),0xeab308,x,y+.42,0);for(const sign of [-1,1]){const handle=mesh(new T.TorusGeometry(.14,.035,8,24),0xf2bc43,x+sign*.25,y+.43,0);handle.scale.set(.75,1.1,1);}mesh(new T.CylinderGeometry(.05,.05,.22,12),0xca8a04,x,y+.15,0);mesh(new T.BoxGeometry(.35,.1,.3),0x705228,x,y,0);}
  }
 }else if(theme==='galaxy'){
  mesh(new T.SphereGeometry(.72,32,24),0xfbbf24,0,1,0);
  for(let i=0;i<4;i++){const r=1.05+i*.35;const orbit=new T.Group();group.add(orbit);orbit.rotation.y=i*1.3;mesh(new T.SphereGeometry(.16+i*.055,24,16),[0x60a5fa,0xf472b6,0x34d399,0xa78bfa][i],r,.8,0,orbit);const ring=mesh(new T.TorusGeometry(r,.012,6,72),0x9ca3af,0,.8,0);ring.rotation.x=Math.PI/2;}
 }else if(theme==='flowers'){
  for(let i=0;i<9;i++){const angle=i*2.4,r=.4+Math.sqrt(i)*.55,x=Math.cos(angle)*r,z=Math.sin(angle)*r,h=.6+(i%3)*.2;mesh(new T.CylinderGeometry(.035,.045,h,8),0x15803d,x,h/2,z);for(let j=0;j<6;j++)mesh(new T.SphereGeometry(.19,16,12),[0xec4899,0xf59e0b,0x9333ea][i%3],x+Math.cos(j*Math.PI/3)*.22,h,z+Math.sin(j*Math.PI/3)*.22);mesh(new T.SphereGeometry(.16,16,12),0xfde047,x,h+.08,z);}
 }else{
  for(let i=0;i<4;i++){const b=mesh(new T.BoxGeometry(1.4,.2,.9),[0x15803d,0xeab308,0x2563eb,0xf472b6][i],-.6,.12+i*.23,0);b.rotation.y=i*.12;mesh(new T.BoxGeometry(1.24,.11,.91),0xfff7de,-.6,.12+i*.23,0);}
  mesh(new T.SphereGeometry(.55,32,24),0xffceaa,.9,.65,0);mesh(new T.BoxGeometry(.95,.11,.95),0x14532d,.9,1.22,0).rotation.y=Math.PI/4;mesh(new T.CylinderGeometry(.38,.48,.5,32),0x15803d,.9,.2,0);
 }
 let frame=0,stopped=false;const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 const resize=()=>{const w=Math.max(1,el.clientWidth),h=Math.max(90,el.clientHeight);renderer.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix();renderer.render(scene,camera)};
 const observer=new ResizeObserver(resize);observer.observe(el);resize();
 const tick=()=>{if(stopped||!el.isConnected){disposeScene(key);return;}group.rotation.y+=.004; if(celebration){const progress=Math.min(1,(performance.now()-celebration)/1000);const last=blooms[blooms.length-1];if(last){last.scale.setScalar(.15+.85*progress);last.position.y=last.userData.destination+1.3*(1-progress);}else group.scale.setScalar(1+.08*Math.sin(progress*Math.PI));if(progress===1)celebration=0;}renderer.render(scene,camera);frame=requestAnimationFrame(tick)};if(!reduced)frame=requestAnimationFrame(tick);
 let reaction=()=>{group.rotation.y+=Math.PI/3;renderer.render(scene,camera)};
 const click=()=>{reaction();onClick?.()};renderer.domElement.addEventListener('click',click);
 scenes.set(key,()=>{stopped=true;cancelAnimationFrame(frame);observer.disconnect();scene.traverse(o=>{o.geometry?.dispose();o.material?.dispose()});renderer.dispose();renderer.domElement.remove()});
 return {triggerReaction:reaction,celebrateReward:()=>{if(reduced){reaction();return;}const last=blooms[blooms.length-1];if(last)last.userData.destination=last.position.y;celebration=performance.now();}};
}
const sound={isPlaying:false,activeMode:null,volume:.45,ctx:null,ensureCtx(){if(!this.ctx){const C=window.AudioContext||window.webkitAudioContext;if(C)this.ctx=new C()}this.ctx?.resume().catch(()=>{})},setVolume(v){this.volume=Math.max(0,Math.min(1,Number(v)||0));if(this.gain)this.gain.gain.value=this.volume*.15},start(mode){this.stop();this.ensureCtx();if(!this.ctx||mode==='mute')return;const c=this.ctx,b=c.createBuffer(1,c.sampleRate*2,c.sampleRate),d=b.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;this.node=c.createBufferSource();this.node.buffer=b;this.node.loop=true;const f=c.createBiquadFilter();f.type='lowpass';f.frequency.value=mode==='wind'?350:1600;this.gain=c.createGain();this.gain.gain.value=this.volume*.15;this.node.connect(f).connect(this.gain).connect(c.destination);this.node.start();this.isPlaying=true;this.activeMode=mode},stop(){try{this.node?.stop()}catch{}this.node=null;this.isPlaying=false;this.activeMode=null}};
window.StudiFlow3D={AVATARS_3D,renderAvatar3D,disposeScene,BreakSoundEngine:sound,mountLanding3D:(id,t)=>mount('landing',id,t,'landing'),mountMotivationBuddy3D:(id,t,cb)=>mount('buddy',id,t,'buddy',cb),mountFactIcon3D:(id)=>mount('fact',id,'academic','fact'),mountReward3D:(id,t,count)=>mount('reward',id,t,'reward',null,count)};
})();

