'use strict';
const $=id=>document.getElementById(id), palette=['#C4A5FF','#83D5FF','#F7BE78','#F5A6C9','#A8E6B0','#F5E58C'], colors=['Purple','Blue','Orange','Pink','Green','Yellow'], lightPalette=['#7041A8','#12658A','#99500C','#A83769','#277447','#78600B'], themes=['plain','white','red','blue','snow','gradient','cinematic'], key='lyricstudio.v1';
const PROTO_START=18.63, PROTO_END=33.63;
const clone=x=>JSON.parse(JSON.stringify(x)), esc=s=>String(s).replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const blank=()=>({zh:'新句子',py:'Xīn jùzi',mn:[[0,'Шинэ өгүүлбэр.']],start:0,end:3});
let scWidget=null,scReady=false,scLoading=false,scDuration=0,scLink='',scTitle='',scGeneration=0,scApiPromise=null,scTimer=null,scPosition=0,tapState=null,tapMarkBusy=false,scMeta=null,scAutoBusy=false,scAutoToken=0,scIdentity='',scVolume=100,scPreviousVolume=100,scPlaybackTimer=null;
const scCacheKey='lyricstudio.soundcloud.timings.v1', originalSoundCloudUrl='https://soundcloud.com/norinnorah/distance-capper-ft';
let view='create', audioName='', audioLoading=false, audioSourceUrl='', linkLoading=false, lastTiming=null, syncMessage='', syncError=false, lines=demo(), selected=19, title='Snow in my eyes', bg='snow', scale=100, duration=150,t=lines[selected].start, playing=false, frame=0, anchor=0, audio=null,audioUrl='',audioCtx=null,audioNode=null, exportDest=null, exportSession=null, waveData=null, cinematicMount=null, prototypePlay=false;
try{const p=JSON.parse(localStorage.getItem(key)); if(p&&Array.isArray(p.lines)&&p.lines.length){lines=p.lines;title=p.title||title;bg=themes.includes(p.bg)?p.bg:bg;scale=p.scale||100;selected=Math.min(p.selected||0,lines.length-1);t=lines[selected].start;duration=Math.max(...lines.map(l=>l.end));}}catch{}
const cvs=$('preview'),ctx=cvs.getContext('2d'), cvs3d=$('preview3d'), cvsCap=$('previewCapture'), W=1080,H=1920;
const PREVIEW_W=540, PREVIEW_H=960;
const cinematicActive=()=>bg==='cinematic';
const activeCanvas=()=>cinematicActive()&&cvs3d?cvs3d:cvs;
const flakes=Array.from({length:90},(_,i)=>({x:(i*113.71+151)%W,y:(i*167.93+72)%H,r:1.2+(i%6)*.85,s:6+(i%8)*4,a:.06+(i%5)*.035}));
const groups=(s)=>String(s).split('|').map(s=>s.trim());
function fmt(sec){let m=Math.floor(sec/60),s=Math.max(0,sec-m*60);return String(m).padStart(2,'0')+':'+s.toFixed(1).padStart(4,'0');}
function toast(msg){$('toast').textContent=msg;$('toast').classList.add('show');clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('toast').classList.remove('show'),3000)}
function save(){try{localStorage.setItem(key,JSON.stringify({title,lines,bg,scale,selected}))}catch{}}
function activeIndex(time){let n=lines.findIndex(l=>time>=l.start&&time<l.end);return n<0&&time===duration?lines.length-1:n}
function activePalette(){return bg==='white'?lightPalette:palette}
function background(time){
  if(bg==='plain'||bg==='white'){ctx.fillStyle=bg==='white'?'#FFFFFF':'#000000';ctx.fillRect(0,0,W,H);return;}
  const schemes={snow:['#242536','#141720','#0c0d13'],gradient:['#37274d','#20192b','#0c0d13'],red:['#651c34','#280a15','#100408'],blue:['#173e6d','#081a35','#020916']};
  const stops=schemes[bg]||schemes.snow;
  const g=ctx.createRadialGradient(W*.5,H*.36,0,W*.5,H*.45,H*.75);
  g.addColorStop(0,stops[0]);g.addColorStop(.6,stops[1]);g.addColorStop(1,stops[2]);ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
  if(bg==='snow'){for(const f of flakes){ctx.fillStyle='rgba(216,229,255,'+f.a+')';ctx.beginPath();ctx.arc((f.x+Math.sin(time*.3+f.x)*18+W)%W,(f.y+time*f.s)%H,f.r,0,Math.PI*2);ctx.fill()}}
  if(bg==='blue'){
    // Slow, understated rain in midnight blue: intentionally subtle so the study text stays legible.
    ctx.lineWidth=1.4;
    for(let i=0;i<53;i++){const f=flakes[i],x=(f.x+W-(time*3)%W)%W,y=(f.y+time*(24+f.s))%H;
      ctx.strokeStyle='rgba(126,176,228,'+(f.a*.7)+')';ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-7,y+18+(i%4)*4);ctx.stroke();}
  }
}
function updateThemeControls(){
  document.body.dataset.theme=bg;
  $('bgStyle').value=bg;
  if($('selectedThemeName'))$('selectedThemeName').textContent=({plain:'Black',white:'White',red:'Crimson',blue:'Blue emo',snow:'Snow',gradient:'Violet',cinematic:'Cinematic 3D'})[bg];
  if(cvs)cvs.hidden=cinematicActive();
  if(cvs3d)cvs3d.hidden=!cinematicActive();
  if($('playPrototype'))$('playPrototype').hidden=!cinematicActive();
  document.querySelectorAll('[data-theme]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.theme===bg)));
  document.querySelectorAll('.swatches i').forEach((el,i)=>el.style.background=activePalette()[i]);
}
function setTheme(value){
  if(!themes.includes(value))return;
  bg=value;updateThemeControls();renderGroups();renderGroupMap();draw(t);save();
}
function ensureCinematic(){
  if(!cinematicActive()||!cvs3d||!window.LyricCinematic)return Promise.resolve(false);
  if(window.LyricCinematic.isMounted()&&window.LyricCinematic.getCanvas()===cvs3d)return Promise.resolve(true);
  if(cinematicMount)return cinematicMount;
  cinematicMount=window.LyricCinematic.mount(cvs3d,{width:PREVIEW_W,height:PREVIEW_H,lines}).then(()=>{if(window.LyricCinematic.warmup)window.LyricCinematic.warmup(t,lines);cinematicMount=null;return true}).catch(err=>{cinematicMount=null;toast(err.message||'Cinematic 3D could not start.');return false});
  return cinematicMount;
}
function drawRow(parts,y,baseSize,font,weight='500',gap=14){if(!parts.length)return;let size=baseSize*scale/100;let measure=()=>{ctx.font=weight+' '+size+'px '+font;return parts.reduce((sum,p)=>sum+ctx.measureText(p[1]).width,0)+(parts.length-1)*gap;};let width=measure();if(width>W-132){size*=((W-132)/width);width=measure()}let x=(W-width)/2;ctx.textBaseline='middle';for(const [i,txt] of parts){ctx.fillStyle=activePalette()[((i%palette.length)+palette.length)%palette.length];ctx.fillText(txt,x,y);x+=ctx.measureText(txt).width+gap}}
function draw(time){
  if(cinematicActive()){
    if(window.LyricCinematic&&window.LyricCinematic.isMounted()){window.LyricCinematic.render(time,lines);return}
    ensureCinematic().then(ok=>{if(ok&&cinematicActive())window.LyricCinematic.render(t,lines)});
    return;
  }
  background(time);let a=tapState?(tapState.marks.length?tapState.marks.length-1:-1):activeIndex(time);if(a<0)return;let l=lines[a];let alpha=!tapState&&(playing||exportSession)?Math.max(.25,Math.min(1,(time-l.start)*9+.25,(l.end-time)*9+.25)):1;ctx.globalAlpha=alpha;drawRow(groups(l.zh).map((s,i)=>[i,s]),H*.442,94,'"Noto Sans SC","Noto Sans CJK SC","PingFang SC","Microsoft YaHei",sans-serif','600',10);drawRow(groups(l.py).map((s,i)=>[i,s]),H*.5,54,'"Noto Sans",Arial,sans-serif','500',20);drawRow(l.mn,H*.56,49,'"Noto Sans",Arial,sans-serif','500',16);ctx.globalAlpha=1
}
function calcDuration(){const audioDuration=scReady?scDuration:Number.isFinite(audio?.duration)?audio.duration:0;duration=Math.max(.5,audioDuration,...lines.map(l=>l.end));$('duration').textContent=fmt(duration);$('scrub').max=duration;if($('createDuration'))$('createDuration').textContent=fmt(duration).slice(0,-2)+' · 9:16';}
function renderList(){const q=$('search').value.trim().toLowerCase();$('lineList').innerHTML=lines.map((l,i)=>{let zh=l.zh.replaceAll('|',''),mn=l.mn.map(x=>x[1]).join(' ');if(q&&!([zh,l.py,mn].join(' ').toLowerCase().includes(q)))return '';return '<div role="button" tabindex="0" class="line-card '+(i===selected?'selected':'')+'" data-index="'+i+'"><span class="line-n">'+String(i+1).padStart(2,'0')+'</span><div><div class="line-zh">'+esc(zh)+'</div><div class="line-mn">'+esc(mn)+'</div><div class="line-time">'+fmt(l.start)+' – '+fmt(l.end)+'</div></div></div>'}).join('');$('lineCount').textContent=lines.length+(lines.length===1?' sentence':' sentences');$('timelineStatus').textContent=lines.length+(lines.length===1?' clip':' clips')}
function renderGroupMap(){
  let l=lines[selected],z=groups(l.zh),p=groups(l.py);
  $('groupMap').innerHTML=z.map((w,i)=>'<div class="word-map-chip" style="--word-color:'+activePalette()[i%palette.length]+'"><strong>'+esc(w)+'</strong><small>'+esc(p[i]||'Missing pinyin')+'</small></div>').join('');
  if(z.length!==p.length)$('groupMap').insertAdjacentHTML('beforeend','<p class="mapping-warning">Chinese and Pinyin should have the same number of groups.</p>');
}
function renderGroups(){
  let l=lines[selected];$('mnGroups').innerHTML=l.mn.map(([k,v],i)=>'<div class="mn-row"><select class="color-select" style="--swatch:'+activePalette()[k%6]+'" aria-label="Color of translation group '+(i+1)+'" data-color="'+i+'">'+colors.map((c,n)=>'<option value="'+n+'" '+(n===k?'selected':'')+'>'+c+'</option>').join('')+'</select><input class="mn-input" aria-label="Translation group '+(i+1)+'" data-mn="'+i+'" value="'+esc(v)+'"><span class="group-order"><button class="move-group" data-group="'+i+'" data-move="up" aria-label="Move translation group up" '+(i===0?'disabled':'')+'>⌃</button><button class="move-group" data-group="'+i+'" data-move="down" aria-label="Move translation group down" '+(i===l.mn.length-1?'disabled':'')+'>⌄</button></span><button class="remove-group" aria-label="Remove group" data-remove="'+i+'">×</button></div>').join('');
}
function renderEditor(){let l=lines[selected];$('selectedLabel').textContent='Sentence '+String(selected+1).padStart(2,'0');$('zhInput').value=l.zh;$('pyInput').value=l.py;$('startInput').value=Number(l.start.toFixed(2));$('endInput').value=Number(l.end.toFixed(2));renderGroups();renderGroupMap()}
function renderTimeline(){calcDuration();let wrap=$('trackScroll'),w=Math.max(wrap.clientWidth,Math.ceil(duration*12),300);$('trackContent').style.width=w+'px';let step=duration>180?20:duration>60?10:duration>20?5:2;$('ruler').innerHTML=Array.from({length:Math.ceil(duration/step)+1},(_,i)=>'<span class="tick" style="left:'+Math.min(100,i*step/duration*100)+'%">'+fmt(Math.min(i*step,duration)).slice(0,5)+'</span>').join('');$('clipTrack').innerHTML=lines.map((l,i)=>'<button class="clip '+(i===selected?'selected':'')+'" data-index="'+i+'" style="left:'+(l.start/duration*100)+'%;width:'+((l.end-l.start)/duration*100)+'%" title="'+esc(l.zh.replaceAll('|',''))+'">'+esc(l.zh.replaceAll('|',''))+'</button>').join('');drawWave();updateTime()}
function drawWave(){let c=$('waveform');c.hidden=!audio;$('audioEmpty').hidden=!!audio;$('audioEmpty').textContent=scReady?'SoundCloud playback reference · '+scTitle:'Upload an audio file to synchronize your lyrics';if(!audio)return;let width=Math.min(10000,$('trackContent').offsetWidth);c.width=width;const p=c.getContext('2d');p.fillStyle='#253e36';p.fillRect(0,5,width*Math.min(1,audio.duration/duration),32);if(waveData){p.fillStyle='#85bfac';let barWidth=3,n=Math.floor(width*audio.duration/duration/barWidth);for(let i=0;i<n;i++){let a=waveData[Math.min(waveData.length-1,Math.floor(i/n*waveData.length))];let h=Math.max(2,a*29);p.fillRect(i*barWidth,20-h/2,2,h)}}else{p.fillStyle='#85bfac';p.fillRect(0,19,width*audio.duration/duration,2)}}
function updateTime(){$('elapsed').textContent=fmt(t);$('scrub').value=t;$('playhead').style.left=(Math.min(t/duration,1)*100)+'%';draw(t)}
function renderAll(){renderList();renderEditor();renderTimeline();updateCreator();updateTapControls();save()}
function select(n,seek=true){if(!lines[n])return;selected=n;if(seek)seekTo(lines[n].start);renderList();renderEditor();renderTimeline();save();let node=$('lineList').querySelector('.selected');if(node)node.scrollIntoView({block:'nearest'});}
function seekTo(v){t=Math.max(0,Math.min(duration,Number(v)||0));if(audio){audio.currentTime=Math.min(t,audio.duration||t)}else if(scReady&&scWidget){scWidget.seekTo(Math.round(Math.min(t,scDuration)*1000));scPosition=t;}if(playing)anchor=performance.now()-t*1000;updateTime();}
function pause(){playing=false;prototypePlay=false;clearTimeout(scPlaybackTimer);cancelAnimationFrame(frame);if(audio)audio.pause();if(scWidget&&scReady)scWidget.pause();$('playBtn').textContent='▶';$('playBtn').title='Play preview';updateScPlayback()}
function tick(now){if(!playing)return;t=audio&&t<audio.duration&&!audio.ended?audio.currentTime:(now-anchor)/1000;if(prototypePlay&&t>=PROTO_END){t=PROTO_END;pause()}if(t>=duration){t=duration;pause()}let a=activeIndex(t);if(a>=0&&a!==selected){selected=a;renderList();renderEditor();document.querySelectorAll('.clip').forEach(n=>n.classList.toggle('selected',Number(n.dataset.index)===a));let node=$('lineList').querySelector('.selected');if(node)node.scrollIntoView({block:'nearest'})}updateTime();if(playing)frame=requestAnimationFrame(tick)}
async function play(){
 if(scLoading||scLink&&!scReady){toast(scLoading?'Wait for the SoundCloud player to load.':'SoundCloud audio is unavailable. Open the original source.');return;}
 if(scReady&&scWidget){if(t>=scDuration)seekTo(0);try{scWidget.setVolume(scVolume);scWidget.play();monitorScPlayback()}catch{toast('Tap the orange play button inside the SoundCloud player.')}return;}if(t>=duration)seekTo(0);playing=true;anchor=performance.now()-t*1000;$('playBtn').textContent='Ⅱ';$('playBtn').title='Pause preview';if(audio&&t<audio.duration){try{if(audioCtx)await audioCtx.resume();audio.currentTime=t;await audio.play()}catch(e){toast('Could not play audio; previewing text only.')}}frame=requestAnimationFrame(tick)}
function setTiming(start,end){let l=lines[selected];if(!Number.isFinite(start)||!Number.isFinite(end)||start<0||end<=start){toast('End must be later than start.');renderEditor();return}l.start=start;l.end=end;renderAll();seekTo(start)}
function resize(){if(cinematicActive()&&window.LyricCinematic&&window.LyricCinematic.isMounted()&&!exportSession)window.LyricCinematic.resize(PREVIEW_W,PREVIEW_H);if(view==='editor')renderTimeline();else draw(t)}
$('lineList').addEventListener('click',e=>{let n=e.target.closest('[data-index]');if(n){pause();select(Number(n.dataset.index))}});$('lineList').addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.target.click()}});
$('clipTrack').addEventListener('click',e=>{let n=e.target.closest('[data-index]');if(n){pause();select(Number(n.dataset.index))}});
$('ruler').addEventListener('click',e=>{let r=$('ruler').getBoundingClientRect();seekTo((e.clientX-r.left)/r.width*duration);let a=activeIndex(t);if(a>=0)select(a,false)});
$('search').addEventListener('input',renderList);
$('scrub').addEventListener('input',e=>{seekTo(e.target.value);let a=activeIndex(t);if(a>=0&&a!==selected)select(a,false)});
$('playBtn').onclick=()=>playing?pause():play();$('prevBtn').onclick=()=>{pause();select(Math.max(0,selected-1))};$('nextBtn').onclick=()=>{pause();select(Math.min(lines.length-1,selected+1))};
if($('playPrototype'))$('playPrototype').onclick=async()=>{if(!cinematicActive())setTheme('cinematic');pause();await ensureCinematic();if(window.LyricCinematic&&window.LyricCinematic.warmup)window.LyricCinematic.warmup(PROTO_START,lines);seekTo(PROTO_START);prototypePlay=true;play()};
$('zhInput').oninput=e=>{lines[selected].zh=e.target.value;renderList();renderGroupMap();draw(t);save()};$('pyInput').oninput=e=>{lines[selected].py=e.target.value;renderGroupMap();draw(t);save()};
$('mnGroups').addEventListener('input',e=>{let n=e.target;if(n.dataset.mn!==undefined){lines[selected].mn[Number(n.dataset.mn)][1]=n.value;renderList();draw(t);save()}});
$('mnGroups').addEventListener('change',e=>{let n=e.target;if(n.dataset.color!==undefined){lines[selected].mn[Number(n.dataset.color)][0]=Number(n.value);renderGroups();draw(t);save()}});
$('mnGroups').addEventListener('click',e=>{if(e.target.dataset.remove!==undefined){lines[selected].mn.splice(Number(e.target.dataset.remove),1);renderGroups();renderList();draw(t);save()}if(e.target.dataset.move){const a=lines[selected].mn,i=Number(e.target.dataset.group),j=i+(e.target.dataset.move==='up'?-1:1);if(j>=0&&j<a.length){[a[i],a[j]]=[a[j],a[i]];renderGroups();renderList();draw(t);save()}}});
$('addGroup').onclick=()=>{lines[selected].mn.push([lines[selected].mn.length%6,'']);renderGroups();save()};
$('startInput').onchange=()=>setTiming(Number($('startInput').value),Number($('endInput').value));$('endInput').onchange=$('startInput').onchange;
$('setStart').onclick=()=>setTiming(t,Math.max(t+.1,lines[selected].end));$('setEnd').onclick=()=>{if(t<=lines[selected].start){toast('Move the playhead past the clip start first.');return}setTiming(lines[selected].start,t)};
$('bgStyle').onchange=e=>setTheme(e.target.value);document.querySelectorAll('[data-theme]').forEach(b=>b.addEventListener('click',()=>setTheme(b.dataset.theme)));$('textSize').oninput=e=>{scale=Number(e.target.value);$('sizeValue').textContent=scale+'%';draw(t);save()};$('projectName').oninput=e=>{title=e.target.value;updateCreator();save()};
$('addBtn').onclick=()=>{pause();let start=Math.max(...lines.map(l=>l.end));lines.push({...blank(),start,end:start+3});renderAll();select(lines.length-1)};
$('deleteBtn').onclick=()=>{if(lines.length===1){toast('Keep at least one sentence.');return}pause();lines.splice(selected,1);selected=Math.min(selected,lines.length-1);renderAll();select(selected)};
$('autoTime').onclick=()=>{cancelTap(false);pause();const d=scReady?scDuration:audio?.duration||duration;lines.forEach((l,i)=>{l.start=i*d/lines.length;l.end=(i+1)*d/lines.length});renderAll();select(selected);toast('Even timing applied. Adjust each sentence to match the vocals.')};
$('fullscreenBtn').onclick=()=>{const dev=document.querySelector('.device');if(dev.requestFullscreen)dev.requestFullscreen().catch(()=>toast('Full screen not available.'));else if(dev.webkitRequestFullscreen)dev.webkitRequestFullscreen();else toast('Full screen is not supported on this browser.')};
async function loadAudio(file,source=''){pause();detachSoundCloud();audioName=file.name;audioSourceUrl=source;audioLoading=true;lastTiming=null;updateCreator();if(audioUrl)URL.revokeObjectURL(audioUrl);if(audioNode){try{audioNode.disconnect()}catch{}audioNode=null}audioUrl=URL.createObjectURL(file);audio=new Audio(audioUrl);audio.preload='metadata';waveData=null;$('audioStatus').textContent='Loading '+file.name;audio.onloadedmetadata=()=>{audioLoading=false;updateCreator();if(!Number.isFinite(audio.duration)){audioSourceUrl='';updateCreator();toast('Cannot read audio duration. Try MP3 or M4A.');return}calcDuration();renderTimeline();$('audioStatus').textContent=file.name+' · '+fmt(audio.duration);updateCreator();toast(source?'Linked audio loaded. Import LRC or SRT timing.':'Audio loaded. Use even timing or adjust lyrics.')};audio.onerror=()=>{toast('Unable to read this audio file.');audio=null;audioName='';audioSourceUrl='';audioLoading=false;renderTimeline();$('audioStatus').textContent='Audio failed to load';updateCreator()};try{let AC=window.AudioContext||window.webkitAudioContext;if(AC){audioCtx=audioCtx||new AC();let data=await file.arrayBuffer(),decoded=await audioCtx.decodeAudioData(data),samples=decoded.getChannelData(0),n=1600,step=Math.max(1,Math.floor(samples.length/n));waveData=Array.from({length:n},(_,i)=>{let peak=0;for(let j=i*step;j<Math.min((i+1)*step,samples.length);j+=8)peak=Math.max(peak,Math.abs(samples[j]));return peak});drawWave()}}catch{}}
$('audioFile').onchange=e=>{let f=e.target.files[0];if(f)loadAudio(f);e.target.value=''};
function download(blob,name){let href=URL.createObjectURL(blob),a=document.createElement('a');a.href=href;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(href),30000)}
const filename=()=>title.trim().replace(/[\/:*?"<>|]/g,'-')||'lyric-studio';
$('saveProject').onclick=()=>{download(new Blob([JSON.stringify({title,lines,bg,scale},null,2)],{type:'application/json'}),filename()+'.json');toast('Project saved. Audio is not included.')};
function validate(raw){if(!Array.isArray(raw)||!raw.length||raw.length>1000)throw Error('Expected a non-empty array of up to 1000 lyric lines.');return raw.map((l,i)=>{if(Array.isArray(l)){l={zh:l[0],py:l[1],mn:l[2]}}if(!l||typeof l.zh!=='string'||typeof l.py!=='string'||!Array.isArray(l.mn)||!l.mn.every(a=>Array.isArray(a)&&a.length===2&&Number.isInteger(a[0])&&a[0]>=0&&typeof a[1]==='string'))throw Error('Invalid line '+(i+1)+': expected zh, py and mn color groups.');if(groups(l.zh).length!==groups(l.py).length)throw Error('Line '+(i+1)+' has unequal Chinese and Pinyin word groups.');let start=Number(l.start),end=Number(l.end);if(!Number.isFinite(start)||!Number.isFinite(end)||start<0||end<=start){start=i*3;end=start+3}return{zh:l.zh,py:l.py,mn:l.mn.map(([k,v])=>[k%6,v]),start,end}})}
function loadProject(p){let incoming=validate(p.lines||p);pause();cancelTap(false);lastTiming=null;lines=incoming;title=p.title||'New lyric project';bg=themes.includes(p.bg)?p.bg:'snow';scale=Math.max(70,Math.min(125,Number(p.scale)||100));selected=0;t=0;$('projectName').value=title;updateThemeControls();$('textSize').value=scale;$('sizeValue').textContent=scale+'%';renderAll();select(0);switchTab('lines');toast('Project loaded. Re-upload audio if needed.')}
$('projectFile').onchange=async e=>{try{const f=e.target.files[0];if(f)loadProject(JSON.parse(await f.text()))}catch(err){toast(err.message)}e.target.value=''};
function switchTab(tab){document.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));$('linesTab').hidden=tab!=='lines';$('aiTab').hidden=tab!=='ai'}
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>switchTab(b.dataset.tab));
$('copyPrompt').onclick=async()=>{let lyrics=$('rawLyrics').value.trim();if(!lyrics){toast('Paste Chinese lyrics first.');return}let prompt='Translate the supplied Chinese lyrics into natural Mongolian line by line. Preserve all original lines and repetitions. Generate accurate tone-mark Pinyin. For each line, segment Chinese into meaningful word groups separated with |, and Pinyin into exactly the same groups, also separated with |. Give Mongolian as an array of [zero-based Chinese group index, Mongolian phrase] in NATURAL Mongolian word order. Split phrases when needed; repeat group indices when meaning is split. Use at most six groups per line. Output only valid JSON array, no markdown or explanations. Example: [{"zh":"可是|雪啊|飘进|双眼","py":"Kěshì|xuě a|piāo jìn|shuāng yǎn","mn":[[0,"Гэвч"],[1,"цас"],[3,"хоёр нүд рүү минь"],[2,"хийсэн орно."]]}]. Lyrics:\n'+lyrics;try{await navigator.clipboard.writeText(prompt);toast('Prompt copied! Open ChatGPT and paste it.')}catch{$('importText').value=prompt;$('importText').select();toast('Select and copy the prompt below.')}};
$('importBtn').onclick=()=>{try{let raw=$('importText').value.trim().replace(/^\x60\x60\x60(?:json)?\s*/i,'').replace(/\s*\x60\x60\x60$/,'');loadProject({title:'New lyric project',lines:JSON.parse(raw)})}catch(err){toast('Import failed: '+err.message)}};
$('newBtn').onclick=()=>$('newDialog').showModal();$('closeNew').onclick=()=>$('newDialog').close();function resetAudio(){detachSoundCloud();if(audio){audio.pause();audio=null}if(audioNode){try{audioNode.disconnect()}catch{}audioNode=null}if(audioUrl)URL.revokeObjectURL(audioUrl);audioUrl='';waveData=null;audioName='';audioSourceUrl='';audioLoading=false;lastTiming=null;$('audioStatus').textContent='No audio added';renderTimeline();updateCreator()}
$('blankProject').onclick=()=>{resetAudio();loadProject({title:'Untitled Reel',lines:[blank()]});$('newDialog').close();setView('editor');switchTab('ai')};$('restoreDemo').onclick=()=>{resetAudio();loadProject({title:'Snow in my eyes',lines:demo()});$('newDialog').close();setView('create')};
function recordedExt(mime,fallback){const m=String(mime||'').toLowerCase();if(m.includes('avc')||m.includes('h264')||m.includes('mp4a'))return 'mp4';if(m.includes('webm')||m.includes('vp9')||m.includes('vp8'))return 'webm';return fallback||'webm'}
function mediaFormat(){const canvas=cvs;if(window.MediaRecorder&&canvas&&canvas.captureStream){let opts=[['video/mp4;codecs=avc1.42001f,mp4a.40.2','mp4'],['video/mp4;codecs=avc1','mp4'],['video/webm;codecs=vp9,opus','webm'],['video/webm;codecs=vp8,opus','webm'],['video/webm;codecs=vp9','webm'],['video/webm;codecs=vp8','webm'],['video/webm','webm']];const found=opts.find(([mime])=>MediaRecorder.isTypeSupported(mime));if(found)return found}if(window.VideoEncoder&&window.VideoFrame&&window.LyricWebm)return ['video/webm;codecs=vp9','webm'];return null}
function exportInfo(){let f=mediaFormat();$('formatInfo').textContent=f?f[1].toUpperCase()+' · 1080 × 1920':'Video export unavailable';$('exportDetails').textContent=f?(f[1]==='mp4'?'MP4 is ready to import into CapCut.':'This browser records WebM. Convert to MP4 if CapCut requires it.')+' Render time is about '+fmt(duration)+'. '+(cinematicActive()?'Cinematic 3D exports a 1080 × 1920 WebM. ':'')+(audio&&!cinematicActive()?'Audio will be included.':scReady||cinematicActive()?'SoundCloud is a playback reference; the video will export without its audio.':'No audio uploaded; video will be silent.')+' Use 15s cinematic prototype for 18.63–33.63 at 1080 × 1920.':'Use a browser with Canvas capture and MediaRecorder support, such as Chrome or Edge.';$('startExport').disabled=!f;if($('exportPrototype'))$('exportPrototype').disabled=!f;$('exportProgress').hidden=true;$('exportState').textContent='Keep this tab open until rendering finishes.'}
$('exportBtn').onclick=()=>{pause();exportInfo();$('exportDialog').showModal()};
async function encodeCinematicClip(from,until){
  const fps=30,frames=Math.max(1,Math.round((until-from)*fps)),encoded=[];
  window.LyricCinematic.resize(W,H);
  if(window.LyricCinematic.warmup)window.LyricCinematic.warmup(from,lines);
  if(cvsCap){cvsCap.width=W;cvsCap.height=H}
  let codec='vp09.00.10.08',codecId='V_VP9';
  if(window.VideoEncoder&&VideoEncoder.isConfigSupported){
    const vp9=await VideoEncoder.isConfigSupported({codec,width:W,height:H,bitrate:6000000,framerate:fps});
    if(!vp9||!vp9.supported){codec='vp8';codecId='V_VP8';const vp8=await VideoEncoder.isConfigSupported({codec,width:W,height:H,bitrate:6000000,framerate:fps});if(!vp8||!vp8.supported)throw Error('This browser cannot encode 1080 × 1920 WebM.');}
  }
  const encoder=new VideoEncoder({output:chunk=>{const data=new Uint8Array(chunk.byteLength);chunk.copyTo(data);encoded.push({data,timestamp:chunk.timestamp/1e6,keyFrame:chunk.type==='key'})},error:err=>{throw err}});
  encoder.configure({codec,width:W,height:H,bitrate:6000000,framerate:fps});
  try{
    for(let i=0;i<frames;i++){
      if(!exportSession||exportSession.cancelled)break;
      const time=Math.min(until-1/fps,from+i/fps);t=time;window.LyricCinematic.render(time,lines);
      if(!window.LyricCinematic.copyFrame(cvsCap))throw Error('Could not copy the cinematic frame.');
      const frame=new VideoFrame(cvsCap,{timestamp:Math.round(i*1e6/fps),duration:Math.round(1e6/fps)});
      encoder.encode(frame,{keyFrame:i%fps===0});frame.close();
      $('exportProgress').value=(i+1)/frames;$('exportState').textContent='Rendering '+fmt(time)+' / '+fmt(until);
      if(encoder.encodeQueueSize>6)await new Promise(r=>setTimeout(r,0));
      else if(i%3===0)await new Promise(r=>requestAnimationFrame(r));
    }
    await encoder.flush();
  }finally{try{encoder.close()}catch{}}
  if(!encoded.length)throw Error('No cinematic frames were encoded.');
  const bytes=window.LyricWebm.muxWebm({width:W,height:H,fps,durationMs:(until-from)*1000,frames:encoded,codecId});
  return new Blob([bytes],{type:'video/webm'});
}
async function renderExport(range){const format=mediaFormat();if(!format||exportSession)return;cancelTap(false);pause();let prev=t,prevBg=bg,stream=null,rec=null,cancelled=false;
const proto=!!(range&&range.prototype);const from=proto?PROTO_START:0;const until=proto?PROTO_END:duration;const span=Math.max(.1,until-from);
if(proto&&!cinematicActive())setTheme('cinematic');
if(cinematicActive()){const ok=await ensureCinematic();if(!ok){toast('Cinematic 3D is not ready to export.');if(proto&&prevBg!==bg)setTheme(prevBg);return}}
$('startExport').disabled=true;if($('exportPrototype'))$('exportPrototype').disabled=true;$('exportProgress').hidden=false;$('exportProgress').value=0;$('cancelExport').textContent='Cancel rendering';$('closeExport').disabled=true;$('exportState').textContent='Preparing video…';
const restorePreview=()=>{if(cinematicActive()&&window.LyricCinematic&&window.LyricCinematic.isMounted())window.LyricCinematic.resize(PREVIEW_W,PREVIEW_H)};
if(cinematicActive()&&window.VideoEncoder&&window.VideoFrame&&window.LyricWebm&&cvsCap){
  exportSession={raf:0,cancelled:false,cancel:()=>{if(exportSession)exportSession.cancelled=true}};
  try{
    const blob=await encodeCinematicClip(from,until);
    const wasCancelled=exportSession&&exportSession.cancelled;
    exportSession=null;restorePreview();$('startExport').disabled=false;if($('exportPrototype'))$('exportPrototype').disabled=false;$('closeExport').disabled=false;$('cancelExport').textContent='Close';if(proto&&prevBg!==bg)setTheme(prevBg);seekTo(prev);
    if(wasCancelled){$('exportState').textContent='Rendering cancelled.';$('exportProgress').hidden=true}
    else{download(blob,filename()+(proto?'-cinematic-15s':'')+'.webm');$('exportProgress').value=1;$('exportState').textContent='Video rendered and downloaded.';toast('Video ready!')}
  }catch(err){exportSession=null;restorePreview();$('startExport').disabled=false;if($('exportPrototype'))$('exportPrototype').disabled=false;$('closeExport').disabled=false;$('cancelExport').textContent='Close';if(proto&&prevBg!==bg)setTheme(prevBg);$('exportState').textContent='Export error: '+err.message;toast('Export could not start.')}
  return;
}
try{if(cinematicActive()){window.LyricCinematic.resize(W,H);window.LyricCinematic.render(from,lines);window.LyricCinematic.copyFrame(cvsCap)}stream=(cinematicActive()&&cvsCap?cvsCap:cvs).captureStream(30);if(audio&&!cinematicActive()){let AC=window.AudioContext||window.webkitAudioContext;if(!AC)throw Error('This browser does not support audio export.');audioCtx=audioCtx||new AC();await audioCtx.resume();if(!audioNode){audioNode=audioCtx.createMediaElementSource(audio);audioNode.connect(audioCtx.destination)}exportDest=audioCtx.createMediaStreamDestination();audioNode.connect(exportDest);exportDest.stream.getAudioTracks().forEach(track=>stream.addTrack(track))}rec=new MediaRecorder(stream,{mimeType:format[0],videoBitsPerSecond:6000000,audioBitsPerSecond:160000});const chunks=[];rec.ondataavailable=e=>{if(e.data&&e.data.size)chunks.push(e.data)};const finish=(wasCancelled=false)=>{if(!exportSession)return;cancelled=wasCancelled;cancelAnimationFrame(exportSession.raf);if(audio)audio.pause();if(rec.state!=='inactive')rec.stop();else cleanup()};const cleanup=()=>{if(exportDest&&audioNode){try{audioNode.disconnect(exportDest)}catch{}exportDest=null}stream.getTracks().forEach(x=>x.stop());exportSession=null;restorePreview();$('startExport').disabled=false;if($('exportPrototype'))$('exportPrototype').disabled=false;$('closeExport').disabled=false;$('cancelExport').textContent='Close';if(proto&&prevBg!==bg)setTheme(prevBg);seekTo(prev);if(cancelled){$('exportState').textContent='Rendering cancelled.';$('exportProgress').hidden=true}else if(chunks.length){let mime=rec.mimeType||format[0];let blob=new Blob(chunks,{type:mime});download(blob,filename()+(proto?'-cinematic-15s':'')+'.'+recordedExt(mime,format[1]));$('exportProgress').value=1;$('exportState').textContent='Video rendered and downloaded.';toast('Video ready!')}else{$('exportState').textContent='No video was produced. Try another browser.'}};rec.onstop=cleanup;rec.onerror=()=>{cancelled=true;finish(true);toast('Recording failed. Try a shorter project.')};exportSession={raf:0,cancel:()=>finish(true)};t=from;draw(from);if(cinematicActive())window.LyricCinematic.copyFrame(cvsCap);rec.start(1000);if(audio&&!cinematicActive()){audio.currentTime=Math.min(from,audio.duration||from);await audio.play()}const start=performance.now();$('exportState').textContent='Rendering… keep this tab open.';function render(now){if(!exportSession)return;let sec=(now-start)/1000;t=Math.min(until,from+sec);draw(t);if(cinematicActive())window.LyricCinematic.copyFrame(cvsCap);$('exportProgress').value=Math.min(1,sec/span);$('exportState').textContent='Rendering '+fmt(t)+' / '+fmt(until);if(sec>=span){finish(false);return}exportSession.raf=requestAnimationFrame(render)}exportSession.raf=requestAnimationFrame(render)}catch(err){if(exportSession?.cancel)exportSession.cancel();else{stream?.getTracks().forEach(x=>x.stop());if(audioNode&&exportDest){try{audioNode.disconnect(exportDest)}catch{}exportDest=null}$('startExport').disabled=false;if($('exportPrototype'))$('exportPrototype').disabled=false;$('closeExport').disabled=false;$('cancelExport').textContent='Close';if(proto&&prevBg!==bg)setTheme(prevBg);restorePreview()}$('exportState').textContent='Export error: '+err.message;toast('Export could not start.')}}
$('startExport').onclick=()=>renderExport();
if($('exportPrototype'))$('exportPrototype').onclick=()=>renderExport({prototype:true});
$('cancelExport').onclick=()=>{if(exportSession)exportSession.cancel();else $('exportDialog').close()};
$('closeExport').onclick=()=>$('exportDialog').close();$('exportDialog').addEventListener('cancel',e=>{if(exportSession){e.preventDefault();exportSession.cancel()}});
function updateCreator(){
  if(!$('createAudioBadge'))return;
  const hasAudio=scReady||!!audio&&!audioLoading&&Number.isFinite(audio.duration);
  $('createAudioBadge').textContent=scLoading?'Connecting…':scReady?'SoundCloud linked':audioLoading?'Loading…':hasAudio?'Audio added':'Not added';
  $('createAudioBadge').classList.toggle('ready',hasAudio);
  $('uploadHeading').textContent=scReady?scTitle:audioLoading?(audioName||'Loading song'):hasAudio?audioName:'Drop your song here';
  $('uploadSub').textContent=scReady?fmt(scDuration)+' · SoundCloud reference':hasAudio?fmt(audio.duration)+' · Audio loaded':audioLoading?'Reading audio…':'MP3, M4A, WAV or MP4';
  $('uploadAction').textContent=hasAudio?'Replace':'Browse';
  $('createAudioControls').hidden=!hasAudio;
  $('createLyricBadge').textContent=lines.length+(lines.length===1?' sentence':' sentences');
  $('createLyricsNote').textContent=title==='Snow in my eyes'&&!hasAudio?'Your example song is loaded. Add its audio or import new lyrics.':hasAudio?'Review the timestamps in the editor to match the vocals.':'Add song audio or render a silent lyric video.';
  $('createDuration').textContent=fmt(duration).slice(0,-2)+' · 9:16';
  updateSyncUI();
}
function setView(next){
  if(!['create','editor'].includes(next))return;
  view=next;document.body.dataset.view=next;
  document.querySelectorAll('[data-view]').forEach(b=>{if(b.tagName==='BUTTON')b.setAttribute('aria-pressed',String(b.dataset.view===next))});
  let picker=document.querySelector('.theme-picker');
  $(next==='create'?'themeCreateSlot':'themeEditSlot').appendChild(picker);
  if(next==='editor'){renderAll();requestAnimationFrame(()=>{renderTimeline();let node=$('lineList').querySelector('.selected');if(node)node.scrollIntoView({block:'nearest'});$('trackScroll').scrollLeft=Math.max(0,t/duration*$('trackContent').offsetWidth-$('trackScroll').clientWidth/2)})}
  else{updateCreator();updateThemeControls();draw(t)}
}
document.querySelectorAll('.view-nav button').forEach(b=>b.onclick=()=>setView(b.dataset.view));
$('uploadSong').onclick=()=>$('audioFile').click();$('editorAudio').onclick=()=>$('audioFile').click();$('editorOpen').onclick=()=>$('projectFile').click();$('openProjectCreate').onclick=()=>$('projectFile').click();$('saveProjectCreate').onclick=()=>$('saveProject').click();
$('uploadSong').addEventListener('dragover',e=>{e.preventDefault();e.currentTarget.classList.add('drag-over')});
$('uploadSong').addEventListener('dragleave',e=>e.currentTarget.classList.remove('drag-over'));
$('uploadSong').addEventListener('drop',e=>{e.preventDefault();e.currentTarget.classList.remove('drag-over');let f=e.dataTransfer.files[0];if(f)loadAudio(f)});
$('fitSong').onclick=()=>$('autoTime').click();$('removeSong').onclick=()=>{pause();resetAudio();toast('Audio removed.')};
$('editLyricsCreate').onclick=()=>{setView('editor');switchTab('lines')};
$('translateCreate').onclick=()=>{setView('editor');switchTab('ai')};
$('editTimelineCreate').onclick=()=>{setView('editor');switchTab('lines');requestAnimationFrame(()=>document.querySelector('.timeline').scrollIntoView({block:'nearest',behavior:'smooth'}))};
$('renderCreate').onclick=()=>$('exportBtn').click();
const lyricKey=()=>SongSync.transcript(lines);const currentSourceKey=()=>scLink||audioSourceUrl;
function setLinkStatus(message,error=false){$('linkStatus').textContent=message;$('linkStatus').classList.toggle('error',error)}
function setSyncStatus(message,error=false){syncMessage=message;syncError=error;updateSyncUI()}
function updateSyncUI(){
  const usable=scReady?!scAutoBusy&&!tapState&&!!scMeta:!linkLoading&&!audioLoading;
  $('autoSync').disabled=!usable;$('autoSyncEditor').disabled=!usable;
  $('autoSync').textContent=scReady?(scAutoBusy?'Matching…':'Auto-sync lyrics'):'Import timed lyrics';
  $('autoSyncEditor').textContent=scReady?(scAutoBusy?'Matching…':'Auto-sync'):'Import LRC / SRT';
  $('syncHint').textContent=scReady?'Find saved timings or match your recording with the timed-lyrics catalog. If unavailable, import an LRC / SRT.':'Import a matching subtitle file, or edit timing on the timeline. Cloud AI vocal alignment requires a separate backend and is not available on GitHub Pages.';
  $('syncStatus').hidden=!syncMessage;$('syncStatus').textContent=syncMessage;$('syncStatus').classList.toggle('error',syncError);
  $('editorSyncStatus').textContent=syncMessage||'Click a clip to edit · Click ruler to seek';
  $('undoSync').hidden=!lastTiming||lastTiming.lyricKey!==lyricKey()||lastTiming.url!==currentSourceKey();
  $('loadSongLink').disabled=linkLoading;$('loadSongLink').textContent=linkLoading?'Loading…':'Load link';
}
async function loadSongLink(){
  if(linkLoading)return;
  $('openReference').hidden=true;let u;try{u=SongSync.sourceUrl($('songLink').value)}catch(e){setLinkStatus(e.message,true);return}
  if(['soundcloud.com','www.soundcloud.com','m.soundcloud.com','on.soundcloud.com'].includes(u.hostname.toLowerCase())){await loadSoundCloud(u);return;}
  if(SongSync.isShare(u)){
    $('openReference').href=u.href;$('openReference').hidden=false;
    setLinkStatus('This is a platform share page, not an audio file. Open the source, then upload a permitted audio file or use a direct media URL.',true);return;
  }
  linkLoading=true;updateSyncUI();setLinkStatus('Reading media file…');
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),45000);
  try{
    const response=await fetch(u.href,{credentials:'omit',referrerPolicy:'no-referrer',signal:controller.signal});
    if(!response.ok)throw Error('The link returned HTTP '+response.status+'. Check that the file is public.');
    const finalUrl=SongSync.sourceUrl(response.url||u.href);
    if(SongSync.isShare(finalUrl))throw Error('The link redirects to a platform share page.');
    const type=(response.headers.get('content-type')||'').split(';')[0].trim();
    if(!SongSync.mediaType(type,finalUrl))throw Error('The link does not point directly to a supported audio or video file.');
    const max=80*1024*1024,total=Number(response.headers.get('content-length')||0);if(total>max)throw Error('The linked file exceeds the 80 MB limit.');
    let chunks=[],bytes=0;
    if(response.body?.getReader){const reader=response.body.getReader();while(true){const r=await reader.read();if(r.done)break;bytes+=r.value.byteLength;if(bytes>max){await reader.cancel();throw Error('The linked file exceeds the 80 MB limit.')}chunks.push(r.value)}}
    else{const b=await response.blob();bytes=b.size;if(bytes>max)throw Error('The linked file exceeds the 80 MB limit.');chunks=[b]}
    if(!bytes)throw Error('The link returned an empty file.');
    let name=finalUrl.pathname.split('/').filter(Boolean).pop()||'linked-song';
    try{name=decodeURIComponent(name)}catch{}
    const blob=new Blob(chunks,{type:type||'application/octet-stream'});
    const file=new File([blob],name,{type:blob.type});
    setLinkStatus('Media loaded. Import timed lyrics or adjust the timeline.');
    setSyncStatus('');await loadAudio(file,u.href);
  }catch(e){let m=e?.name==='AbortError'?'The link took too long to load. Try a direct file or upload audio.':e.message==='Failed to fetch'||e instanceof TypeError?'This host blocks direct file access in the browser. Upload the audio file or use another public media URL.':e.message;setLinkStatus(m,true)}
  finally{clearTimeout(timer);linkLoading=false;updateSyncUI()}
}
$('loadSongLink').onclick=loadSongLink;
$('songLink').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();loadSongLink()}});
$('autoSync').onclick=$('autoSyncEditor').onclick=()=>scReady?autoSyncSoundCloud():$('scLrcFile').click();
$('undoSync').onclick=()=>{if(!lastTiming||lastTiming.lyricKey!==lyricKey()||lastTiming.url!==currentSourceKey())return;pause();lines.forEach((l,i)=>Object.assign(l,lastTiming.timings[i]));lastTiming=null;renderAll();select(selected);if(scReady){try{localStorage.setItem(scCacheKey,JSON.stringify(readScCache().filter(x=>x?.identity!==scIdentity||x?.lyrics!==lyricKey())))}catch{}setScAutoStatus('Previous timestamps restored; saved timing for this recording removed.');updateTapControls()}else setSyncStatus('Previous timestamps restored.');toast('Alignment undone.')};
function detachSoundCloud(){
  scGeneration++;clearTimeout(scTimer);clearTimeout(scPlaybackTimer);if(scWidget){try{scWidget.pause();const ev=window.SC?.Widget?.Events||{};for(const k of ['READY','PLAY','PAUSE','PLAY_PROGRESS','SEEK','FINISH','ERROR'])if(ev[k])scWidget.unbind(ev[k])}catch{}}
  scWidget=null;scReady=false;scLoading=false;scDuration=0;scPosition=0;scLink='';scTitle='';tapState=null;tapMarkBusy=false;scMeta=null;scAutoBusy=false;scAutoToken++;scIdentity='';
  $('scFrame').removeAttribute('src');$('soundCloudPanel').hidden=true;document.body.dataset.soundcloud='false';updateTapControls();updateScPlayback();
}
function loadWidgetApi(){
  if(window.SC?.Widget)return Promise.resolve(window.SC.Widget);
  if(scApiPromise)return scApiPromise;
  scApiPromise=new Promise((resolve,reject)=>{let script=document.createElement('script');script.src='https://w.soundcloud.com/player/api.js';script.async=true;
    const timer=setTimeout(()=>reject(Error('SoundCloud player connection timed out. Open the original link if embedding is blocked.')),15000);script.onload=()=>{clearTimeout(timer);window.SC?.Widget?resolve(window.SC.Widget):reject(Error('SoundCloud player API did not initialize.'))};
    script.onerror=()=>{clearTimeout(timer);reject(Error('SoundCloud player script could not load. Open the original link if embedding is blocked.'))};
    document.head.appendChild(script);
  }).catch(e=>{scApiPromise=null;throw e});return scApiPromise;
}
function updateScPlayback(){
 if(!$('scPlay'))return;
 $('scPlay').disabled=!scReady;$('scFirstLyric').disabled=!scReady||!lines.length;$('scMute').disabled=!scReady;$('scVolume').disabled=!scReady;
 $('scPlay').textContent=playing?'Ⅱ Pause song':'▶ Play song';
 $('scMute').textContent=scVolume===0?'Unmute':'Mute';$('scMute').setAttribute('aria-label',scVolume===0?'Unmute audio':'Mute audio');
 $('scVolume').value=scVolume;$('scVolumeValue').textContent=scVolume+'%';
}
function setScVolume(v){
 scVolume=Math.max(0,Math.min(100,Number(v)||0));if(scVolume>0)scPreviousVolume=scVolume;
 if(scReady&&scWidget){try{scWidget.setVolume(scVolume)}catch{}}
 updateScPlayback();
}
function monitorScPlayback(){
 clearTimeout(scPlaybackTimer);const from=scPosition,generation=scGeneration;
 $('scPlaybackNote').textContent='Playing through SoundCloud. Adjust device media volume if needed.';
 scPlaybackTimer=setTimeout(()=>{
  if(generation!==scGeneration||!scReady)return;
  if(Math.abs(scPosition-from)<.2&&(!playing||scPosition<scDuration-.2))$('scPlaybackNote').textContent='Playback has not advanced. Tap the orange play button in the SoundCloud player, or open the source in a separate tab.';
 },5500);
}
$('scPlay').onclick=()=>playing?pause():play();
$('scFirstLyric').onclick=()=>{if(scReady&&lines.length){seekTo(lines[0].start);select(0,false)}};
$('scVolume').oninput=e=>setScVolume(e.target.value);
$('scMute').onclick=()=>setScVolume(scVolume===0?scPreviousVolume||100:0);
function showScPosition(seconds){
  if(!scReady||exportSession)return;
  scPosition=Math.max(0,Math.min(scDuration,Number(seconds)||0));t=scPosition;
  if(prototypePlay&&t>=PROTO_END){t=PROTO_END;pause();updateTime();return}
  if(!tapState){let a=activeIndex(t);if(a>=0&&a!==selected){selected=a;renderList();renderEditor();document.querySelectorAll('.clip').forEach(n=>n.classList.toggle('selected',Number(n.dataset.index)===a));let node=$('lineList').querySelector('.selected');if(node)node.scrollIntoView({block:'nearest'})}}
  updateTime();
}
async function loadSoundCloud(u){
 if(linkLoading)return;linkLoading=true;scLoading=true;updateSyncUI();updateCreator();setLinkStatus('Connecting to the official SoundCloud player…');
 try{
   const data=PagesApi.resolveSoundCloud(u.href);
   const player=new URL(data.playerUrl);if(player.protocol!=='https:'||player.hostname!=='w.soundcloud.com'||player.pathname!=='/player/')throw Error('Invalid SoundCloud player response.');
   pause();resetAudio();lastTiming=null;scLoading=true;scLink=u.href;scTitle=data.title||'SoundCloud track';scPosition=0;scMeta=null;scIdentity=LrcSync.trackIdentity(data.source);$('scAutoStatus').textContent='Waiting for track metadata…';setSyncStatus('');
   const generation=++scGeneration;$('soundCloudPanel').hidden=false;document.body.dataset.soundcloud='true';$('scTitle').textContent=scTitle;$('scSource').href=data.source||u.href;$('scArtistDownload').hidden=data.source!=='https://soundcloud.com/djmylok1989/capper-feat-distance-mylok-remix';$('scStatus').textContent='Loading track…';
   $('scFrame').src=player.href;updateCreator();updateTapControls();
   const Widget=await loadWidgetApi();if(generation!==scGeneration)return;
   const widget=Widget($('scFrame'));scWidget=widget;const E=Widget.Events;
   const live=()=>generation===scGeneration&&scWidget===widget;
   const fail=msg=>{if(!live())return;clearTimeout(scTimer);scLoading=false;scReady=false;playing=false;cancelTap(false);updateScPlayback();$('playBtn').textContent='▶';$('scStatus').textContent=msg;setLinkStatus(msg,true);updateCreator();updateTapControls();};
   scTimer=setTimeout(()=>fail('SoundCloud did not report a playable track. Use Open source or try its full track URL.'),18000);
   widget.bind(E.READY,()=>{if(!live()||scReady)return;widget.getSounds(sounds=>{if(!live())return;if(Array.isArray(sounds)&&sounds.length>1){widget.pause();fail('Choose an individual SoundCloud track rather than a playlist.');return}widget.getDuration(ms=>{if(!live())return;if(!Number.isFinite(ms)||ms<=0){fail('SoundCloud did not return a track duration.');return}clearTimeout(scTimer);scLoading=false;scReady=true;scDuration=ms/1000;setScVolume(scVolume);updateScPlayback();scPosition=0;t=0;widget.getCurrentSound(sound=>{if(!live())return;if(sound?.title)scTitle=String(sound.title).slice(0,200);$('scTitle').textContent=scTitle;$('audioStatus').textContent='SoundCloud · '+scTitle;
     const isKnown=data.source==='https://soundcloud.com/djmylok1989/capper-feat-distance-mylok-remix';
     const isOriginal=data.source===originalSoundCloudUrl||String(sound?.id)==='1480081882';
     scIdentity=LrcSync.trackIdentity(data.source,sound?.id)||scIdentity;
     scMeta=isOriginal?{title:'雪 Distance',artists:['Capper feat. 罗言','Capper','Nor.']}:LrcSync.metadata(isKnown&&!sound?.title?'Capper Feat. 羅言 - 雪 Distance (MylOK Remix)':scTitle,sound?.user?.username||(isKnown?'MylOK (Official)':''),sound?.publisher_metadata?.artist);
     updateCreator();updateTapControls();drawWave();autoSyncSoundCloud();});$('scStatus').textContent=fmt(scDuration)+' · Ready to play';setLinkStatus('SoundCloud linked. Looking for exact timed lyrics automatically.');renderTimeline();updateCreator();updateTapControls();updateTime()})})});
   widget.bind(E.PLAY,()=>{if(!live())return;playing=true;cancelAnimationFrame(frame);$('playBtn').textContent='Ⅱ';$('playBtn').title='Pause preview';$('scStatus').textContent='Playing SoundCloud track';setScVolume(scVolume);updateScPlayback();monitorScPlayback()});
   widget.bind(E.PAUSE,()=>{if(!live())return;playing=false;$('playBtn').textContent='▶';$('playBtn').title='Play preview';$('scStatus').textContent='Paused';clearTimeout(scPlaybackTimer);updateScPlayback()});
   widget.bind(E.PLAY_PROGRESS,info=>{if(live()&&Number.isFinite(info.currentPosition))showScPosition(info.currentPosition/1000)});
   widget.bind(E.SEEK,info=>{if(live()&&Number.isFinite(info.currentPosition))showScPosition(info.currentPosition/1000)});
   widget.bind(E.FINISH,()=>{if(!live())return;playing=false;$('playBtn').textContent='▶';$('scStatus').textContent='Track finished';clearTimeout(scPlaybackTimer);updateScPlayback();showScPosition(scDuration);if(tapState&&tapState.marks.length===lines.length)finishTap(scDuration)});
   widget.bind(E.ERROR,()=>fail('This SoundCloud track could not be played in the embedded player. Open source to check its availability.'));
 }catch(e){scLoading=false;setLinkStatus(e.message,true);$('scStatus').textContent=e.message;updateCreator()}
 finally{linkLoading=false;updateSyncUI();updateTapControls()}
}
function updateTapControls(){
  const active=!!tapState;$('tapStart').hidden=active;$('tapStart').disabled=!scReady||!lines.length||scAutoBusy;$('scAutoSync').disabled=!scReady||!scMeta||scAutoBusy||active;$('scAutoSync').textContent=scAutoBusy?'Matching…':'Auto-sync';$('scImportLrc').disabled=!scReady||scAutoBusy||active;
  $('tapMark').hidden=!active;$('tapMark').disabled=tapMarkBusy;$('tapCancel').hidden=!active;
  if(active){const n=tapState.marks.length;$('tapTitle').textContent=n===lines.length?'Finish the final line':'Mark lyric '+(n+1)+' / '+lines.length;$('tapText').textContent=n===lines.length?'Tap when the last sentence ends.':lines[n].zh.replaceAll('|','');$('tapMark').textContent=n===lines.length?'Finish last line':n===0?'Mark first line':'Mark next line'}
  else{$('tapTitle').textContent='Tap sync';$('tapText').textContent='Play the song and tap at each lyric’s start.'}
}
function setScAutoStatus(msg,error=false){$('scAutoStatus').textContent=msg;$('scAutoStatus').classList.toggle('error',error);setSyncStatus(msg,error);setLinkStatus(msg,error)}
function originalTextMatches(){return lyricKey()===SongSync.transcript(demo())}
function originalDurationMatches(d){return Number.isFinite(d)&&Math.abs(d-166)<=3}
function originalMetadataMatches(){return originalTextMatches()&&originalDurationMatches(scDuration)&&LrcSync.isOriginalRecording(scIdentity,scMeta,scDuration)}
function isSuppliedTiming(timings){return timings.length===originalStarts.length&&timings.every((x,i)=>Math.abs(x.start-originalStarts[i])<.005)}
function timedStatus(message,error=false){$('timedImportStatus').textContent=message;$('timedImportStatus').classList.toggle('error',error);if(error)toast(message)}
function applyImportedTimings(timings,label){
 if(isSuppliedTiming(timings)&&((scReady&&!originalDurationMatches(scDuration))||(audio&&Number.isFinite(audio.duration)&&!originalDurationMatches(audio.duration))))throw Error('Your file is for the original 2:46 recording, not the loaded '+fmt(scReady?scDuration:audio.duration)+' version. Choose matching audio or a remix-specific subtitle file.');
 if(scReady){applyScTimings(timings,label);timedStatus(label+' · '+timings.length+' lines');return;}
 pause();lastTiming={url:currentSourceKey(),lyricKey:lyricKey(),timings:lines.map(l=>({start:l.start,end:l.end}))};lines.forEach((l,i)=>Object.assign(l,timings[i]));renderAll();select(0);timedStatus(label+' · '+timings.length+' lines');setSyncStatus(label+' · '+timings.length+' lines.');
}
$('useOriginalTiming').onclick=()=>{
 try{if(!originalTextMatches())throw Error('The uploaded subtitles match the 50-line original lyrics only. Restore the example lyrics first.');applyImportedTimings(originalTimings(),'Your original subtitles (2:46)');}catch(e){timedStatus(e.message,true);if(scReady)setScAutoStatus(e.message,true)}
};
$('importTimedCreate').onclick=()=>$('scLrcFile').click();
function readScCache(){try{return JSON.parse(localStorage.getItem(scCacheKey))||[]}catch{return []}}
function saveScCache(timings,label){try{const cache=LrcSync.remember(readScCache(),scIdentity,lyricKey(),scDuration,timings,label);localStorage.setItem(scCacheKey,JSON.stringify(cache))}catch{}}

function applyScTimings(timings,label,cache=true){
 if(!LrcSync.validTimings(timings,lines.length,scDuration))throw Error('The returned timing is invalid. Previous timing was preserved.');
 lastTiming={url:scLink,lyricKey:lyricKey(),timings:lines.map(l=>({start:l.start,end:l.end}))};lines.forEach((l,i)=>Object.assign(l,timings[i]));if(cache)saveScCache(timings,label);renderAll();select(Math.max(0,activeIndex(t)),false);setScAutoStatus(label+' · '+lines.length+' / '+lines.length+' lines synchronized. Preview to verify.');toast('All lyrics synchronized. Color and translations preserved.');
}
async function autoSyncSoundCloud(){
 if(!scReady||!scMeta||scAutoBusy||tapState)return;
 const saved=LrcSync.cached(readScCache(),scIdentity,lyricKey(),scDuration,lines.length);
 if(saved&&!(isSuppliedTiming(saved.timings)&&!originalDurationMatches(scDuration))){applyScTimings(saved.timings,'Saved exact-recording timing',false);return}
 if(originalMetadataMatches()){applyScTimings(originalTimings(),'Your supplied original timestamps');timedStatus('All 50 lines aligned to your file • first lyric 00:18.63.');$('scPlaybackNote').textContent='Start with Play song; the first lyric begins at 00:18.63. Use First lyric to skip the intro.';return}
 if(originalTextMatches()&&!originalDurationMatches(scDuration)&&/mylok.*remix/i.test(scMeta.title)){timedStatus('The uploaded timings are for the 2:46 original. This MylOK remix is '+fmt(scDuration)+'; it needs different timings.');}
 if(!scMeta.artists.length){setScAutoStatus('No artist metadata available. Import a matching subtitle file.',true);updateTapControls();return}
 const token=++scAutoToken,source=scLink,key=lyricKey(),lyrics=lines.map(l=>l.zh),d=scDuration;
 scAutoBusy=true;updateTapControls();setScAutoStatus('Searching for timestamps for '+scMeta.title+'…');
 try{
  const result=await PagesApi.matchTimedLyrics({title:scMeta.title,artists:scMeta.artists,duration:d,lyrics});
  if(token!==scAutoToken||source!==scLink)return;
  if(key!==lyricKey()||Math.abs(scDuration-d)>.1)throw Error('Your lyrics or track changed during the search. Run Auto-sync again.');
  if(result.status!=='success')throw Error((originalTextMatches()&&!originalDurationMatches(scDuration)&&/mylok.*remix/i.test(scMeta.title)?'Your supplied file is for the 2:46 original, not this '+fmt(scDuration)+' remix. ':'')+(result.message||'No matching timed lyrics found.'));
  applyScTimings(result.timings,'Matched '+result.title+' • '+result.source);
 }catch(e){if(token===scAutoToken){const mismatch=originalTextMatches()&&!originalDurationMatches(scDuration)&&/mylok.*remix/i.test(scMeta?.title||'');setScAutoStatus((mismatch?'The provided file matches the 2:46 original, not this remix. ':'')+e.message,true)}}
 finally{if(token===scAutoToken){scAutoBusy=false;updateTapControls();updateCreator()}}
}
$('scAutoSync').onclick=autoSyncSoundCloud;
$('scImportLrc').onclick=()=>$('scLrcFile').click();
$('scLrcFile').onchange=async e=>{
 const file=e.target.files?.[0];e.target.value='';if(!file||scAutoBusy||tapState)return;const token=++scAutoToken,source=currentSourceKey(),key=lyricKey();
 try{if(file.size>200000)throw Error('Subtitle file is too large.');const text=await file.text();if(token!==scAutoToken||source!==currentSourceKey()||key!==lyricKey())return;
 const rows=LrcSync.parse(text);const d=scReady?scDuration:audio&&Number.isFinite(audio.duration)?audio.duration:Math.max(...rows.map(r=>r.end??r.start+4));const next=LrcSync.timings(lines,text,d);
 applyImportedTimings(next,'Imported timed lyrics: '+file.name);
 }catch(e){if(token===scAutoToken){timedStatus(e.message,true);if(scReady)setScAutoStatus(e.message,true)}}
};
function startTap(){
 if(!scReady||!scWidget||!lines.length||scAutoBusy)return;pause();tapState={key:lyricKey(),url:scLink,marks:[],old:lines.map(l=>({start:l.start,end:l.end}))};tapMarkBusy=false;seekTo(0);updateTapControls();draw(0);scWidget.play();toast('Tap when each lyric begins.');
}
function cancelTap(notify=true){if(!tapState)return;tapState=null;tapMarkBusy=false;updateTapControls();draw(t);if(notify){pause();toast('Cancelled. Previous lyric timings were kept.');}}
function finishTap(end){
 if(!tapState)return;const p=tapState,starts=p.marks;if(p.key!==lyricKey()||p.url!==scLink||starts.length!==lines.length||end<=starts.at(-1)+.04){toast('Complete all lyric marks in order before finishing.');return}
 lastTiming={url:scLink,lyricKey:p.key,timings:p.old};lines.forEach((l,i)=>{l.start=starts[i];l.end=i+1<starts.length?starts[i+1]:Math.min(end,scDuration)});
 tapState=null;tapMarkBusy=false;pause();renderAll();select(0);updateTapControls();setSyncStatus('Tap sync saved for '+lines.length+' lyrics. Review the SoundCloud preview.');toast('SoundCloud lyric timing saved.');
}
function markTap(){
 if(!tapState||!scReady||!scWidget||tapMarkBusy)return;const p=tapState;if(p.key!==lyricKey()||p.url!==scLink){cancelTap();return}
 tapMarkBusy=true;updateTapControls();scWidget.getPosition(ms=>{tapMarkBusy=false;if(tapState!==p)return;const seconds=Math.round(Math.min(scDuration,Math.max(0,Number(ms)/1000))*1000)/1000;if(!Number.isFinite(seconds)){toast('Player position is not available. Try again.');updateTapControls();return}if(p.marks.length&&seconds<=p.marks.at(-1)+.04){toast('Play a little further before the next mark.');updateTapControls();return}if(p.marks.length===lines.length){finishTap(seconds);updateTapControls();return}if(seconds>=scDuration-.04){toast('The song has ended. Seek earlier and restart tap sync.');updateTapControls();return}p.marks.push(seconds);selected=p.marks.length-1;renderList();renderEditor();updateTapControls();showScPosition(seconds);});
}
$('scClose').onclick=()=>{pause();resetAudio();setLinkStatus('SoundCloud player removed. Paste a song link or upload audio.');setSyncStatus('');};$('tapStart').onclick=startTap;$('tapMark').onclick=markTap;$('tapCancel').onclick=()=>cancelTap();
window.addEventListener('resize',resize);
$('projectName').value=title;updateThemeControls();$('textSize').value=scale;$('sizeValue').textContent=scale+'%';renderAll();setView('create');requestAnimationFrame(()=>{let node=$('lineList').querySelector('.selected');if(node)node.scrollIntoView({block:'nearest'});$('trackScroll').scrollLeft=Math.max(0,t/duration*$('trackContent').offsetWidth-$('trackScroll').clientWidth/2)});

// Open the selected original reference automatically for the matching supplied project.
if(originalTextMatches()&&$('songLink').value===originalSoundCloudUrl){loadSongLink();}
