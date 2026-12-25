const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const code=['demo.js','sync.js','lrc.js','pages-api.js'].map(f=>fs.readFileSync(f,'utf8')).join('\n')+'\n({demo,originalTimings,SongSync,LrcSync,PagesApi});';
const make=(fetch=async()=>{throw Error('offline')})=>vm.runInNewContext(code,{URL,AbortSignal,fetch});
const lib=make();
test('50 original timing clips remain complete and correctly ordered',()=>{
 const lines=lib.demo();assert.equal(lines.length,50);assert.equal(lines[0].start,18.63);assert.equal(lines.at(-1).start,160.79);assert(lib.LrcSync.validTimings(lib.originalTimings(),50,166));
});
test('full original and known remix short links use official playback widget',()=>{
 let p=lib.PagesApi.resolveSoundCloud('https://soundcloud.com/norinnorah/distance-capper-ft');
 assert.equal(new URL(p.playerUrl).hostname,'w.soundcloud.com');assert.equal(new URL(p.playerUrl).searchParams.get('url'),p.source);
 assert.equal(new URL(p.playerUrl).searchParams.get('auto_play'),'false');
 p=lib.PagesApi.resolveSoundCloud('https://on.soundcloud.com/zmml1wBLV5AIY4Xt4T');
 assert.equal(p.source,'https://soundcloud.com/djmylok1989/capper-feat-distance-mylok-remix');
 assert.throws(()=>lib.PagesApi.resolveSoundCloud('https://example.org/track'));
});
test('version check rejects the wrong remix length',()=>{
 assert(lib.LrcSync.isOriginalRecording('soundcloud-track:1480081882',{},166));
 assert(!lib.LrcSync.isOriginalRecording('soundcloud-track:1480081882',{},251));
 assert(!lib.LrcSync.isOriginalRecording('soundcloud-track:1519558351',{title:'雪 Distance (MylOK Remix)',artists:['Capper']},166));
});
test('LRC / SRT formats both preserve exact timing',()=>{
 const lyrics=['你好','再见'];
 assert.equal(JSON.stringify(lib.LrcSync.timings(lyrics,'[00:01.00]你好\n[00:03.00]再见',10)),JSON.stringify([{start:1,end:3},{start:3,end:7}]));
 assert.equal(JSON.stringify(lib.LrcSync.timings(lyrics,'1\n00:00:01,000 --> 00:00:02,000\n你好\n\n2\n00:00:03,000 --> 00:00:04,000\n再见',10)),JSON.stringify([{start:1,end:2},{start:3,end:4}]));
});
test('catalog matching sends title only and rejects the wrong duration',async()=>{
 let requested;const mock=make(async(url,opts)=>{requested={url,opts};return {ok:true,json:async()=>[{trackName:'Snow',artistName:'Artist',id:1,duration:20,syncedLyrics:'[00:01.00]你好\n[00:03.00]再见'}]}});
 let r=await mock.PagesApi.matchTimedLyrics({title:'Snow',artists:['Artist'],duration:20,lyrics:['你好','再见']});
 assert.equal(r.timings.length,2);assert.equal(new URL(requested.url).searchParams.get('track_name'),'Snow');assert.equal(new URL(requested.url).searchParams.size,1);assert.equal(requested.opts.credentials,'omit');
 await assert.rejects(()=>mock.PagesApi.matchTimedLyrics({title:'Snow',artists:['Artist'],duration:25,lyrics:['你好','再见']}),/No complete/);
});
test('catalog network errors are handled without false sync',async()=>{await assert.rejects(()=>lib.PagesApi.matchTimedLyrics({title:'Snow',artists:['Artist'],duration:20,lyrics:['你好','再见']}),/catalog is unavailable/)});
test('Pages markup references local relative assets and retains control IDs',()=>{
 const html=fs.readFileSync('index.html','utf8');
 for(const file of ['style.css','demo.js','sync.js','lrc.js','pages-api.js','engine/glyphs.js','engine/worlds.js','engine/camera.js','engine/postfx.js','engine/choreography.js','engine/cinematic.js','engine/webm.js','app.js'])assert(html.includes('"'+file+'"'));
 for(const id of ['preview','preview3d','previewCapture','songLink','autoSync','scFrame','scVolume','scFirstLyric','scLrcFile','exportBtn','exportPrototype','playPrototype','importTimedCreate','useOriginalTiming'])assert(html.includes('id="'+id+'"'));
 assert(html.includes('data-theme="cinematic"'));
 assert(html.includes('Noto+Sans+SC'));
 assert(html.includes('family=Noto+Sans'));
 assert(!html.includes('scAuthorizedPanel'));assert(!fs.readFileSync('app.js','utf8').includes("fetch('/api/"));
});
test('Pages markup vendors Three.js, postprocessing addons, and GSAP with relative paths',()=>{
 const html=fs.readFileSync('index.html','utf8');
 assert(html.includes('type="importmap"'));
 assert(html.includes('"./vendor/three/build/three.module.js"'));
 assert(html.includes('"./vendor/three/examples/jsm/"'));
 for(const file of ['vendor/gsap.min.js','vendor/load.js'])assert(html.includes('"'+file+'"'));
 assert(!/https?:\/\/[^"'>\s]*(cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com|esm\.sh|cdn\.skypack\.dev)/i.test(html));
 assert(!/https?:\/\/[^"'>\s]*(three(\.module)?(\.min)?\.js|gsap(\.min)?\.js)/i.test(html));
 for(const file of ['vendor/gsap.min.js','vendor/load.js','vendor/three/LICENSE','vendor/three/build/three.module.js','vendor/three/build/three.core.js','vendor/three/examples/jsm/postprocessing/EffectComposer.js','vendor/three/examples/jsm/postprocessing/RenderPass.js','vendor/three/examples/jsm/postprocessing/UnrealBloomPass.js','vendor/three/examples/jsm/postprocessing/BokehPass.js','vendor/three/examples/jsm/postprocessing/OutputPass.js','vendor/three/examples/jsm/postprocessing/AfterimagePass.js','vendor/three/examples/jsm/shaders/CopyShader.js','vendor/three/examples/jsm/shaders/BokehShader.js','vendor/three/examples/jsm/shaders/LuminosityHighPassShader.js'])assert(fs.existsSync(file),file);
 assert(fs.readFileSync('vendor/three/build/three.module.js','utf8').includes("./three.core.js"));
 const load=fs.readFileSync('vendor/load.js','utf8');
 assert(load.includes("from 'three'"));
 assert(load.includes("three/addons/postprocessing/EffectComposer.js"));
 assert(load.includes("three/addons/postprocessing/UnrealBloomPass.js"));
 assert(load.includes("three/addons/postprocessing/BokehPass.js"));
 assert(!/https?:\/\//.test(load));
});
