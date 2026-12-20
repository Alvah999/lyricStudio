'use strict';
// Timed-text matching: never processes or downloads the SoundCloud stream.
const LrcSync=(()=>{
 const clean=s=>String(s??'').normalize('NFKC').toLowerCase().replace(/羅/g,'罗').replace(/[^\p{L}\p{N}]/gu,'');
 const title=s=>String(s??'').replace(/\[\s*free download\s*\]/ig,'').trim();
 const artist=s=>String(s??'').replace(/\(\s*official\s*\)/ig,'').trim();
 const words=s=>clean(s).replace(/可是雪啊飘进双眼/g,'可是雪飘进双眼');
 function metadata(raw,uploader,publisher=''){
   const whole=title(raw),split=whole.match(/^(.+?)\s+[-–—]\s+(.+)$/);
   const t=split?split[2]:whole;
   const artists=[artist(publisher),artist(split?.[1]),artist(uploader)].filter(Boolean);
   return {title:t,artists:[...new Set(artists)],query:t};
 }
 function parse(text){
   if(typeof text!=='string'||text.length>200000)throw Error('Invalid or oversized LRC file.');
   // Real SRT files use explicit start/end cue times. Some lyric sites use
   // an .srt extension for LRC contents, so detect by content, not filename.
   if(/\d{2}:\d{2}:\d{2}[,.]\d{3}\s*-->/.test(text)){
     const clock=m=>Number(m[1])*3600+Number(m[2])*60+Number(m[3])+Number(m[4])/1000;
     const rows=[];
     for(const cue of text.trim().split(/\r?\n\s*\r?\n/)){
       const lines=cue.split(/\r?\n/);const at=lines.findIndex(l=>l.includes('-->'));if(at<0)continue;
       const match=lines[at].match(/(\d{2}):(\d{2}):(\d{2})[,.](\d{3})\s*-->\s*(\d{2}):(\d{2}):(\d{2})[,.](\d{3})/);
       if(!match)throw Error('Invalid SRT cue time.');
       const start=clock(match.slice(0,5)),end=clock(['',...match.slice(5,9)]),text=lines.slice(at+1).join(' ').replace(/<[^>]*>/g,'').trim();
       if(!words(text))continue;if(end<=start)throw Error('Invalid SRT cue duration.');
       rows.push({start,end,text,normalized:words(text)});
     }
     if(!rows.length||rows.length>2000)throw Error('No usable SRT cues found.');
     return rows.sort((a,b)=>a.start-b.start);
   }
   const off=Number(text.match(/^\[offset:\s*(-?\d+)\s*\]/im)?.[1]||0)/1000;
   if(!Number.isFinite(off)||Math.abs(off)>30)throw Error('Invalid LRC time offset.');
   const rows=[];
   for(const line of text.split(/\r?\n/)){
      const tags=[...line.matchAll(/\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g)];
      if(!tags.length)continue;
      const text=line.slice(tags.at(-1).index+tags.at(-1)[0].length).replace(/<\d{1,3}:\d{2}(?:[.:]\d{1,3})?>/g,'').trim();
      if(!words(text))continue;
      for(const m of tags){const seconds=Number(m[2]);if(seconds>=60)throw Error('Invalid timestamp in LRC.');rows.push({start:Math.round((60*Number(m[1])+seconds+Number('0.'+(m[3]||'0'))+off)*1000)/1000,text,normalized:words(text)})}
   }
   rows.sort((a,b)=>a.start-b.start);
   if(!rows.length||rows.length>2000)throw Error('No usable timed lyrics found.');
   return rows;
 }
 // Only apply a complete contiguous sequence with unambiguous repeated choruses.
 // Credit lines outside the song are tolerated; different arrangements are rejected.
 function timings(lyrics,lrc,duration){
   if(!Array.isArray(lyrics)||!lyrics.length||lyrics.length>500||!Number.isFinite(duration)||duration<=0)throw Error('Load the song and lyrics first.');
   const wanted=lyrics.map(v=>words(typeof v==='string'?v:v.zh));
   if(wanted.some(x=>!x))throw Error('Every line needs Chinese lyrics.');
   const rows=parse(lrc),matches=[];
   for(let i=0;i<=rows.length-wanted.length;i++){
     if(wanted.every((x,j)=>x===rows[i+j].normalized))matches.push(i);
   }
   if(matches.length!==1)throw Error(matches.length?'More than one matching lyric sequence was found.':'The timed lyrics do not match every Chinese sentence in order.');
   const first=matches[0],last=first+wanted.length-1,selected=rows.slice(first,last+1);
   // Reject additional duplicate lyrics outside the intended block, not just different starts.
   if(rows.slice(0,first).concat(rows.slice(last+1)).some(r=>wanted.includes(r.normalized)))throw Error('This recording has a different lyric arrangement.');
   return selected.map((r,i)=>{
     const start=r.start, next=selected[i+1]?.start, end=r.end??next??Math.min(duration,start+4,rows[last+1]?.start??duration);
     if(start<0||!Number.isFinite(end)||end>duration+.01||end-start<.045||next!==undefined&&end>next+.001)throw Error('The timestamps exceed the loaded track or overlap.');
     return {start,end:Math.min(end,duration)};
   });
 }
 function choose(candidates,meta,lyrics,duration){
   const exact=[];
   for(const c of Array.isArray(candidates)?candidates.slice(0,50):[]){
     if(!c||typeof c.syncedLyrics!=='string'||!Number.isFinite(c.duration)||Math.abs(c.duration-duration)>2||clean(title(c.trackName))!==clean(meta.title)||!meta.artists.some(a=>clean(artist(c.artistName))===clean(a)))continue;
     try{exact.push({timings:timings(lyrics,c.syncedLyrics,duration),title:String(c.trackName).slice(0,200),artist:String(c.artistName).slice(0,200),source:'LRCLIB',id:c.id})}catch{}
   }
   if(!exact.length)throw Error('No complete timed-lyrics match for this exact recording. Import an LRC / SRT for this recording, or use manual timing.');
   if(exact.some(v=>JSON.stringify(v.timings)!==JSON.stringify(exact[0].timings)))throw Error('Several timestamp versions disagree. Import the LRC for your recording to avoid wrong timing.');
   return exact[0];
 }
 function validTimings(list,count,duration){
    return Array.isArray(list)&&list.length===count&&count>0&&Number.isFinite(duration)&&list.every((x,i)=>x&&Number.isFinite(x.start)&&Number.isFinite(x.end)&&x.start>=0&&x.end<=duration+.01&&x.end>x.start&&(i===0||x.start>=list[i-1].end-.001));
 }
 function trackIdentity(source,id){
   if(id!==null&&id!==undefined&&/^\d+$/.test(String(id)))return 'soundcloud-track:'+id;
   try{const u=new URL(source);if(!['soundcloud.com','www.soundcloud.com','m.soundcloud.com'].includes(u.hostname.toLowerCase())||u.pathname.split('/').filter(Boolean).length!==2)return '';return 'https://soundcloud.com'+u.pathname.replace(/\/$/,'')}catch{return ''}
 }
 function cached(cache,identity,lyrics,duration,count){
   if(!identity||!Array.isArray(cache))return null;
   return cache.find(x=>x&&x.identity===identity&&x.lyrics===lyrics&&Math.abs(x.duration-duration)<=.25&&validTimings(x.timings,count,duration))||null;
 }
 function remember(cache,identity,lyrics,duration,list,label){
   if(!identity||!validTimings(list,list.length,duration))return Array.isArray(cache)?cache:[];
   return [{identity,lyrics,duration,timings:list.map(x=>({start:x.start,end:x.end})),label:String(label).slice(0,200)},...(Array.isArray(cache)?cache:[]).filter(x=>x&&!(x.identity===identity&&x.lyrics===lyrics))].slice(0,20);
 }
 function isOriginalRecording(identity,meta,duration){
   if(!Number.isFinite(duration)||Math.abs(duration-166)>3)return false;
   if(identity==='soundcloud-track:1480081882'||identity==='https://soundcloud.com/norinnorah/distance-capper-ft')return true;
   const title=String(meta?.title||'');return /雪.*distance|distance.*雪/i.test(title)&&!/remix|cover|live|slowed|sped|edit|版/i.test(title)&&Array.isArray(meta?.artists)&&meta.artists.some(a=>/capper/i.test(a));
 }
 return {metadata,parse,timings,choose,validTimings,trackIdentity,cached,remember,isOriginalRecording};
})();
