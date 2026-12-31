'use strict';
const config={"salt":"/8y8GNgEAmVfviyP6zwdMBQAmhUVX0n9","iv":"kkliqbif1IorlahD","digest":"084d26eb947e000910719af7bcf2feb052b442ccc8b5153b040dfd46f2ce0a28","tag":"084d26eb947e000910719a","parts":["e06f9211171391cfd7a07e8613803766542144d65bb71e54370bcd3bc0f3cb81","c637251893972617fd50aa3edc280a05121ef24545bd5bcd6e56a8e446d0c69c","6bbc8cd0ffc90becfec867a8a3f6c98d8abc80a9caa81998efbd45f14da3bd6b","09da42113c0cdf9944be47fc6e09972e4b1d4d69e10caf08e11488578df55046","e710beebf6e6bcadc0b1d0fafcda0524ab6446b9c1c8580fe65e1a88448d138e","998297d671f1e4a5f4af511f30b65dc8d83878e1b9ee0104c691b84a83adced2","c89ac69b1ab37abc45a05e56db6be6274d937f131e15576c530de1f598725d0f","5e30ed516e3b8b9f7a467e864f41e49f48f9acde81ca35950d36bf13c5a8f903"],"check":"2vNChraZXQSF3iWYZIbj6ld2RTs4XDGIf88AeF7cCds=","nonce":"+ZA6JBSPM4HyI0+M"};
const $=id=>document.getElementById(id), utf=new TextEncoder();
const unpack=s=>Uint8Array.from(atob(s),x=>x.charCodeAt(0));
const keyPath='/offline/'+config.tag;
const db='gs-local-v1', errPass='密码不对，请重新输入。';
let busy=false,installPrompt,locked=true;
function message(text,bad=false){$('message').className=bad?'bad':'';$('message').textContent=text}
function indicator(ok){$('offline').textContent=ok?'离线就绪':navigator.onLine?'首次需联网':'设备已断网'}
async function setUp(){
 if(!('serviceWorker' in navigator)||!('caches' in window))return false;
 try{
  await navigator.serviceWorker.register('/sw.js',{scope:'/',updateViaCache:'none'});
  await navigator.serviceWorker.ready;
  return true;
 }catch{return false}
}
const ready=setUp();
const statusReady=()=>Promise.race([ready,new Promise(resolve=>setTimeout(()=>resolve(false),8500))]);
async function cached(){
 try{return await (await caches.open(db)).match(keyPath)}catch{return null}
}
async function status(){
 const ok=!!(await cached())&&await statusReady();
 indicator(ok);
 activation.hidden=ok||!!invite;
 if(!busy&&locked&&!$('message').classList.contains('bad')){
  if(!ok&&!invite&&navigator.onLine)message('请先粘贴私密链接。已添加到桌面的笔记也需首次激活。');
  else if(ok)message('已保存加密笔记，断网也可输入密码复习。');
  else if(!navigator.onLine)message('本机还没有离线包，请先联网解锁一次。');
 }
}
addEventListener('online',status);addEventListener('offline',status);
addEventListener('beforeinstallprompt',event=>{
 event.preventDefault();installPrompt=event;$('install').hidden=false
});
$('install').onclick=async()=>{
 if(installPrompt){await installPrompt.prompt();await installPrompt.userChoice;installPrompt=null}
 $('install').hidden=true;$('help').open=true
};
addEventListener('appinstalled',()=>{$('install').hidden=true;message('添加后请从桌面图标打开，联网解锁一次。')});
if(matchMedia('(display-mode: standalone)').matches||navigator.standalone)$('help').parentElement.hidden=true;
$('show').onclick=()=>{
 const hide=$('password').type==='text';
 $('password').type=hide?'password':'text';
 $('show').textContent=hide?'显示':'隐藏';
 $('show').setAttribute('aria-pressed',String(!hide))
};
async function makeKeys(password){
 const alg={name:'PBKDF2',hash:'SHA-256',salt:unpack(config.salt),iterations:600000};
 const seed=await crypto.subtle.importKey('raw',utf.encode(password),'PBKDF2',false,['deriveBits']);
 const raw=new Uint8Array(await crypto.subtle.deriveBits(alg,seed,256));
 const master=await crypto.subtle.importKey('raw',raw,'HKDF',false,['deriveBits']);
 raw.fill(0);
 const derive=label=>crypto.subtle.deriveBits({name:'HKDF',hash:'SHA-256',salt:alg.salt,info:utf.encode(label)},master,256);
 const proof=btoa(String.fromCharCode(...new Uint8Array(await derive('gs-access'))));
 const aes=await crypto.subtle.importKey('raw',await derive('gs-content'),'AES-GCM',false,['decrypt']);
 return {aes,proof}
}
const activation=$('activation'),secretField=$('privateLink');
function readKey(str){
 const match=str.trim().match(/(?:^|#k=)([a-zA-Z0-9_-]{43})$/);
 return match?unpack(match[1].replaceAll('-','+').replaceAll('_','/')+'='):null
}
let invite=readKey(location.hash);
function useLink(){
 invite=readKey(location.hash)||invite;
 if(invite){activation.hidden=true;message('已识别私密链接，输入密码即可打开。')}
}
useLink();
addEventListener('hashchange',useLink);
async function getPart(i){
 const path='/pack/'+String(i).padStart(2,'0')+'-'+config.parts[i].slice(0,12)+'.bin';
 for(let attempt=0;attempt<3;attempt++){
  const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),30000);
  try{
   const r=await fetch(path,{cache:attempt?'reload':'default',credentials:'omit',referrerPolicy:'no-referrer',signal:ctl.signal});
   if(r.ok){
    const bytes=await r.arrayBuffer();
    if(await valid(bytes,config.parts[i]))return new Uint8Array(bytes)
   }
  }catch{}finally{clearTimeout(timer)}
  await new Promise(r=>setTimeout(r,(attempt+1)*480))
 }
 throw Error('课程下载中断，请检查网络后重试。')
}
async function download(proof){
 const access=readKey(secretField.value)||invite;
 if(!access){activation.hidden=false;throw Error('首次请粘贴完整私密链接或重新扫码。')}
 const hmac=await crypto.subtle.importKey('raw',access,{name:'HMAC',hash:'SHA-256'},false,['verify']);
 const proofHash=await crypto.subtle.digest('SHA-256',utf.encode(proof));
 if(!await crypto.subtle.verify('HMAC',hmac,unpack(config.check),proofHash))throw Error('密码或私密链接不对，请重新输入。');
 if(!navigator.onLine)throw Error('首次解锁需要联网，请检查网络。');
 invite=access;
 message('验证成功，正在下载离线包…');
 let idx=0,count=0;
 const parts=new Array(config.parts.length);
 async function next(){
  while(idx<parts.length){
   const n=idx++;
   parts[n]=await getPart(n);
   message('正在下载加密笔记　'+(++count)+' / '+parts.length)
  }
 }
 await Promise.all([next(),next(),next()]);
 const outer=await crypto.subtle.importKey('raw',access,'AES-GCM',false,['decrypt']);
 const cipher=await new Blob(parts).arrayBuffer();
 const result=await crypto.subtle.decrypt({name:'AES-GCM',iv:unpack(config.nonce)},outer,cipher);
 secretField.value='';activation.hidden=true;
 return result
}

async function entry(password){
 if(!window.crypto?.subtle||typeof DecompressionStream==='undefined')throw Error('请使用新版 Safari 或 Chrome，通过安全链接打开。');
 message('正在解锁…');
 const {aes,proof}=await makeKeys(password);
 let local=await cached();
 let bytes=local?await local.arrayBuffer():await download(proof);
 if(!await valid(bytes)){
  if(local&&navigator.onLine)bytes=await download(proof);
  if(!await valid(bytes))throw Error('离线包不完整，请检查网络后重新解锁。');
  local=null
 }
 let data;
 try{data=await crypto.subtle.decrypt({name:'AES-GCM',iv:unpack(config.iv)},aes,bytes)}
 catch{throw Error(errPass)}
 const stream=new Response(data).body.pipeThrough(new DecompressionStream('gzip'));
 const html=await new Response(stream).text();
 let saved=!!local;
 if(!local){
  message('正在保存离线笔记…');
  try{
   const storage=await caches.open(db);
   await storage.put(keyPath,new Response(bytes,{headers:{'Content-Type':'application/octet-stream'}}));
   saved=!!await storage.match(keyPath);
   if(saved)for(const req of await storage.keys())if(!req.url.endsWith(keyPath))await storage.delete(req);
  }catch{saved=false}
 }
 const offline=saved&&await statusReady();
 indicator(offline);if(offline&&invite){history.replaceState(null,'','/');invite=null;secretField.value=''}
 const frame=document.createElement('iframe');frame.id='course';frame.title='骨伤科随身笔记';
 frame.addEventListener('load',()=>{
  const doc=frame.contentDocument;
  if(!doc?.getElementById('lock'))return;
  doc.getElementById('lock').onclick=lock;
  const tag=doc.getElementById('savedState');
  tag.textContent=offline?'离线就绪':'离线未就绪';
  tag.style.color=offline?'#236053':'#ac3d31';
  tag.title=offline?'已缓存到本设备':'请在常规浏览器联网打开并允许存储';
  if(!offline)frame.contentWindow.toast?.('暂未存好离线包，请保持联网，检查浏览器权限及可用空间。')
 });
 frame.srcdoc=html;$('reader').replaceChildren(frame);
 $('gate').hidden=true;$('reader').hidden=false;locked=false;
 window.scrollTo(0,0)
}
async function valid(buf,digest=config.digest){
 const hex=[...new Uint8Array(await crypto.subtle.digest('SHA-256',buf))].map(n=>n.toString(16).padStart(2,'0')).join('');
 return hex===digest
}
function lock(){
 $('reader').replaceChildren();$('reader').hidden=true;$('gate').hidden=false;
 $('password').value='';locked=true;message('已锁定，输入密码继续复习。');window.scrollTo(0,0)
}
addEventListener('pagehide',()=>{if(!locked)lock()});
$('unlock').onsubmit=async e=>{
 e.preventDefault();if(busy)return;busy=true;
 const pw=$('password').value;
 $('password').value='';$('password').type='password';$('show').textContent='显示';$('show').setAttribute('aria-pressed','false');
 $('submit').disabled=true;$('password').disabled=true;
 try{await entry(pw)}
 catch(e){message(/[\u4e00-\u9fa5]/.test(e.message)?e.message:'打开失败，请检查网络或更新浏览器再试。',true)}
 finally{busy=false;$('submit').disabled=false;$('password').disabled=false}
};

status();
