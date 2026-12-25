'use strict';
const cursorMode=location.hostname==='127.0.0.1'&&document.documentElement.dataset.cursor==='1';
const repo='Alvah999/lyricStudio',base='https://api.github.com/repos/'+repo+'/actions/',workflow='workflows/studio-office.yml/',web='https://github.com/'+repo+'/actions/runs/';
let authKey='',clip=[],track=null,current=Number(localStorage.getItem('studio.job'))||0,pollTimer,liveStart=0,matchJob='',remaining=0,prev=-1;
const say=(id,msg)=>$(id).textContent=msg;
const panel=live=>{$('briefing').hidden=live;$('activity').hidden=!live;$('create').classList.toggle('on',!live);$('watch').classList.toggle('on',live)};
$('create').onclick=()=>panel(false);$('watch').onclick=()=>{panel(true);recent()};
document.querySelectorAll('.close').forEach(b=>b.onclick=()=>b.closest('dialog').close());
$('connect').onclick=()=>$('auth').showModal();
if(cursorMode){
 $('connect').classList.add('connected');say('connection','Cursor · GitHub CLI');
 $('connect').onclick=()=>{panel(true);recent()};
}
function failure(status,headers,detail='',method='GET'){
 const wait=Number(headers.get('retry-after'))||0;
 const reset=Number(headers.get('x-ratelimit-reset'))||0;
 const limited=status===429||status===403&&(headers.get('x-ratelimit-remaining')==='0'||wait||/rate limit/i.test(detail));
 const seconds=Math.max(1,wait||Math.ceil(reset-Date.now()/1000)>0&&Math.ceil(reset-Date.now()/1000)||65);
 const action=cursorMode?'Run gh auth status and restart the Cursor task.':'Reconnect using a fine-grained token for Alvah999/lyricStudio.';
 const err=Error(limited?'GitHub rate limit reached. '+(method==='GET'?'Retrying in ':'Try again in ')+seconds+'s.':
 status===401?'GitHub sign-in expired. '+action:
 status===403?'GitHub denied '+(method==='GET'?'read':'write')+' access. '+action+' Check Actions read and write permissions.':
 status===404?'GitHub could not find the Studio workflow or this run. Check repository access.':
 status===422?'GitHub rejected the project. Check the workflow inputs and project size.':
 'GitHub request failed ('+status+').');
 err.retry=limited?seconds*1000:status>=500?15000:0;
 return err
}
async function api(path,method='GET',body,token=authKey){
 const headers={Accept:'application/vnd.github+json'};
 if(cursorMode)headers['X-Studio']='local-v1';
 else if(token)headers.Authorization='Bearer '+token;
 if(body)headers['Content-Type']='application/json';
 let res;
 try{res=await fetch((cursorMode?'/office-api/':base)+path,{method,headers,body:body?JSON.stringify(body):undefined,cache:'no-store',redirect:'error',credentials:'omit'})}
 catch{throw failure(503,new Headers(),'',method)}
 if(!res.ok){
 const data=await res.json().catch(()=>({}));
 throw failure(res.status,res.headers,data.message,method)
 }
 return res.status===204||res.status===202?{}:res.json()
}
$('login').onclick=async()=>{
 let k=$('token').value.trim();$('token').value='';
 if(!k.startsWith('github_pat_'))return say('authMsg','Use a fine-grained GitHub token.');
 try{await api(workflow+'runs?per_page=1','GET',null,k);authKey=k;$('connect').classList.add('connected');say('connection','GitHub connected');say('authMsg','');$('auth').close();if(clip.length&&!$('review').open)$('review').showModal()}
 catch(e){say('authMsg',e.message)}
};
$('disconnect').onclick=()=>{authKey='';$('token').value='';$('connect').classList.remove('connected');say('connection','Connect GitHub');$('auth').close()};
$('auth').onclose=()=>{$('token').value=''};
$('song').onchange=()=>{
 const f=$('song').files[0];if(!f)return;
 if(track)URL.revokeObjectURL(track);
 track=URL.createObjectURL(f);$('player').src=track;$('player').hidden=false;say('sname',f.name);say('duration','Reading audio…');$('start').value=0;clip=[];
 $('player').onloadedmetadata=()=>{let d=$('player').duration;say('duration',Math.floor(d/60)+':'+String(Math.floor(d%60)).padStart(2,'0')+' · local audio');$('start').max=Math.max(0,d-30)};
 $('player').onerror=()=>say('duration','Unsupported audio. Try MP3 or WAV.')
};
$('start').onchange=()=>{if(track)$('player').currentTime=+$('start').value};
$('lyrics').onchange=()=>{const f=$('lyrics').files[0];say('lname',f?.name||'Add LRC, SRT or Studio JSON');$('remove').hidden=!f;clip=[]};
$('remove').onclick=()=>{$('lyrics').value='';$('lyrics').onchange()};
async function transcribe(start){
 say('notice','Loading Whisper for on-device transcription. The first run downloads model files.');
 const ac=new AudioContext();let audio;
 try{audio=await ac.decodeAudioData(await $('song').files[0].arrayBuffer())}finally{await ac.close()}
 const offline=new OfflineAudioContext(1,480000,16000),node=offline.createBufferSource();
 node.buffer=audio;node.connect(offline.destination);node.start(0,start,30);
 const samples=(await offline.startRendering()).getChannelData(0).slice();
 return new Promise((resolve,reject)=>{
 const worker=new Worker('./whisper.js',{type:'module'});
 const finish=()=>{clearTimeout(timer);worker.terminate()};
 const timer=setTimeout(()=>{finish();reject(Error('Transcription timed out. Try importing LRC.'))},300000);
 worker.onerror=()=>{finish();reject(Error('Could not load Whisper. Import a timed lyric file or try another browser.'))};
 worker.onmessage=({data})=>{finish();if(data.error)reject(Error(data.error));else resolve(data.rows)};
 worker.postMessage(samples,[samples.buffer])
 })
}
function windowed(rows,start){
 return rows.map((l,i)=>({start:+l.start-start,end:+(l.end??rows[i+1]?.start??(+l.start+5))-start,zh:l.zh??l.text,...(l.mn?{py:l.py,mn:l.mn}:{})}))
 .filter(l=>l.end>0&&l.start<30&&l.zh?.trim()).map(l=>({...l,start:Math.max(0,l.start),end:Math.min(30,l.end)})).filter(l=>l.end-l.start>=.08)
}
function checkCues(rows){
 if(!rows.length||rows.length>40)throw Error('Select a clip containing 1–40 cues.');
 let stop=0;
 for(const l of rows){
 if(!l.zh.trim()||l.zh.length>100||l.start<stop||!(l.end-l.start>=.08&&l.end<=30))throw Error('Review blank, long or overlapping lines. Try a corrected LRC.');
 stop=l.end}
}
function review(rows){
 checkCues(rows);clip=rows;const box=$('words');box.replaceChildren();
 rows.forEach(l=>{let label=document.createElement('label');label.textContent=l.start.toFixed(2)+' – '+l.end.toFixed(2)+' s';
 let input=document.createElement('input');input.value=l.zh;input.maxLength=100;input.readOnly=!!l.mn;input.oninput=()=>l.zh=input.value;label.append(input);box.append(label);
 if(l.mn){const msg=document.createElement('small');msg.textContent=l.py+' / '+l.mn.map(m=>m[1]).join(' ');label.append(msg)}});
 say('briefCopy',$('brief').value);$('consent').checked=false;$('send').disabled=true;say('notice','');say('sendMsg','');$('review').showModal()
}
$('consent').onchange=()=>$('send').disabled=!$('consent').checked;
$('briefing').onsubmit=async e=>{
 e.preventDefault();$('prepare').disabled=true;clip=[];say('notice','');
 try{
 const file=$('lyrics').files[0],start=+$('start').value;
 if(!track&&!file)throw Error('Choose a song or timed lyrics first.');
 if(track&& !($('player').duration>=start+30))throw Error('Choose 30 seconds of playable audio.');
 if(file){if(file.size>500000)throw Error('Lyrics file too large.');
 let text=await file.text();let rows=/\.json$/i.test(file.name)?JSON.parse(text).lines:LrcSync.parse(text);
 review(windowed(rows,start))}
 else review(windowed(await transcribe(start),0))
 }catch(e){say('notice',e.message)}finally{$('prepare').disabled=false}
};
$('demo').onclick=()=>{const words=['雪停了','河水在发光','我们回家吧'];review(Array.from({length:15},(_,i)=>({zh:words[i%3],start:i*2,end:i*2+2})))};
$('send').onclick=async()=>{
 if(!$('consent').checked)return;
 if(!authKey&&!cursorMode){$('review').close();$('auth').showModal();return}
 $('send').disabled=true;
 try{
 checkCues(clip);
 const job=crypto.randomUUID().slice(0,12);
 const project=JSON.stringify({lines:clip,brief:$('brief').value});
 if(new TextEncoder().encode(project).length>58000)throw Error('Project too large.');
 const response=await api(workflow+'dispatches','POST',{ref:'main',inputs:{job,project}});
 liveStart=+$('start').value;matchJob='Studio / '+job;remaining=30;current=response.workflow_run_id||0;localStorage.setItem('studio.pending',matchJob);localStorage.removeItem('studio.job');$('run').hidden=true;$('cancel').hidden=true;
 prev=-1;clip=[];$('review').close();panel(true);$('result').hidden=true;$('preview').hidden=true;$('mp4').hidden=true;$('steps').replaceChildren();say('headline','Queued');say('progress','Waiting for a runner…');poll()
 }catch(e){say('sendMsg',e.message)}finally{$('send').disabled=!$('consent').checked}
};
const names=['Director','Lyrics','Timing','Story','World','Animation','Editor','Render','Delivery'];
function stage(s){return s?.conclusion==='success'?'Done':s?.conclusion==='skipped'?'Skipped':s?.conclusion?'Failed':s?.status==='in_progress'?'Working':'Waiting'}
function show(steps,status){
 $('steps').replaceChildren();let active=-1;
 names.forEach((name,i)=>{
 let st=stage(steps.find(s=>s.name===name));if(i<7)states[i]=st;
 if(st==='Working'||(st==='Failed'&&active<0))active=i;
 const b=document.createElement('button'),small=document.createElement('small');small.textContent=st;b.textContent=(i<7?team[i][1]+' · ':'')+name;b.append(small);
 b.onclick=()=>inspect(Math.min(6,i));$('steps').append(b)
 });
 if(active>=7)states[6]=stage(steps.find(s=>s.name===names[active]));
 inspect(active>=0&&active!==prev?Math.min(6,active):selected);prev=active;
 say('online',status==='completed'?'Run complete':active<0?'Preparing':names[active]+' active')
}
let serial=0,downloaded='',backoff=0;
async function retrieve(id,token){
 const response=await fetch('/office-api/cut/'+id,{headers:{'X-Studio':'local-v1'}});
 if(!response.ok)throw failure(response.status,response.headers);
 const blob=await response.blob();
 if(token!==serial)return;
 if(downloaded)URL.revokeObjectURL(downloaded);
 downloaded=URL.createObjectURL(blob);
 $('mp4').href=downloaded;$('mp4').hidden=false;
 $('video').src=downloaded;$('preview').hidden=false;$('manual').hidden=true;
 if(track&&$('mix').selectedIndex===1)syncPreview();
 else {$('video').onplay=null;$('video').onpause=null;$('video').onseeked=null}
 say('progress','Verified silent cut · MP4 ready to save')
}
function retryRead(err,fn){
 if(!err.retry)return false;
 clearTimeout(pollTimer);
 const delay=Math.min(2147000000,Math.max(err.retry,Math.min(120000,3000*2**Math.min(6,backoff++))));
 pollTimer=setTimeout(fn,delay);return true
}

async function poll(){
 const token=++serial;clearTimeout(pollTimer);
 try{
 if(!current&&matchJob){const data=await api(workflow+'runs?event=workflow_dispatch&per_page=30');if(token!==serial)return;
 current=data.workflow_runs.find(r=>r.display_title===matchJob)?.id||0;
 if(!current){if(--remaining>0){pollTimer=setTimeout(poll,5000);return}throw Error('Job not listed yet. Check recent runs.')}}
 if(!current)return;
 const id=current;localStorage.removeItem('studio.pending');localStorage.setItem('studio.job',id);$('run').href=web+id;$('run').hidden=false;
 const data=await api('runs/'+id+'/jobs');if(token!==serial)return;
 backoff=0;const job=data.jobs.find(j=>j.name==='studio');if(!job){pollTimer=setTimeout(poll,cursorMode||authKey?7000:70000);return}
 show(job.steps||[],job.status);
 const end=job.status==='completed',ok=job.conclusion==='success';
 $('cancel').hidden=end||!authKey;
 say('headline',ok?'Your cut is ready':end?'Production '+job.conclusion:prev===7?'Rendering 900 frames':prev>=0?names[prev]+' in progress':'Preparing the studio');
 say('progress',ok?'Silent MP4 · 30 seconds · 1080 × 1920':end?'Open the workflow for the failed step or cancellation details.':'Run #'+id+' · Updated '+new Date().toLocaleTimeString());
 if(ok){
 const d=await api('runs/'+id+'/artifacts');if(token!==serial)return;
 const a=d.artifacts.find(v=>!v.expired&&v.name==='Studio-cut');$('result').hidden=!a;
 if(a){$('result').href=web+id+'/artifacts/'+a.id;if(cursorMode){say('progress','Retrieving the MP4 from GitHub…');await retrieve(id,token);return}$('preview').hidden=!(track&&$('mix').selectedIndex===1)}
 else say('progress','No active download. Artifacts expire after one day.')}
 if(!end)pollTimer=setTimeout(poll,authKey||cursorMode?6500:70000)
 }catch(e){if(token!==serial)return;say('progress',e.message+(retryRead(e,poll)?' Monitoring resumes automatically.':' Open Live activity to retry.'))}
}
async function recent(){
 try{const d=await api(workflow+'runs?per_page=6');$('recent').replaceChildren();
 for(const r of d.workflow_runs){
 const b=document.createElement('button');b.textContent=r.display_title+' · '+(r.conclusion||r.status);b.onclick=()=>{current=r.id;prev=-1;$('mp4').hidden=true;$('preview').hidden=$('result').hidden=true;poll()};$('recent').append(b)}
 if(current)poll()
 }catch(e){say('recent',e.message);if(!current)retryRead(e,recent)}
}
$('cancel').onclick=async()=>{if(current&&confirm('Cancel this cloud production?'))try{await api('runs/'+current+'/cancel','POST');poll()}catch(e){say('progress',e.message)}};
$('videoFile').onchange=()=>{let v=$('video'),a=$('player'),f=$('videoFile').files[0];if(!f)return;if(v.src)URL.revokeObjectURL(v.src);v.src=URL.createObjectURL(f);syncPreview()};
function syncPreview(){const v=$('video'),a=$('player');v.onplay=()=>{a.currentTime=liveStart+v.currentTime;a.play()};v.onpause=()=>a.pause();v.onseeked=()=>a.currentTime=liveStart+v.currentTime};
if(current){panel(true);recent()}
else if(localStorage.getItem('studio.pending')){matchJob=localStorage.getItem('studio.pending');remaining=30;panel(true);poll()}
