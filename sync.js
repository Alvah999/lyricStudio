'use strict';
// Pure browser-side URL parsing and lyric timeline helpers.
const SongSync=(()=>{
  const normalized=s=>Array.from(String(s??'').normalize('NFKC')).filter(c=>/[\p{L}\p{N}]/u.test(c));
  const transcript=lines=>lines.map(l=>String(l.zh).split('|').join(' ').trim()).join('\n');
  function sourceUrl(raw){
    let u;try{u=new URL(String(raw).trim())}catch{throw Error('Enter a valid HTTPS song link.')}
    if(u.protocol!=='https:'||u.username||u.password||u.port&&u.port!=='443')throw Error('Use a public HTTPS media URL without embedded credentials.');
    let h=u.hostname.toLowerCase().replace(/\.$/,'');
    if(!h.includes('.')||/^(?:\d+\.){3}\d+$/.test(h)||h.includes(':')||/\.(local|localhost|internal|lan|test|example|invalid|home)$/.test(h)||h==='localhost')throw Error('Use a public media host, not a local or private address.');
    u.hash='';return u;
  }
  function isShare(u){
    const h=u.hostname.toLowerCase().replace(/^www\./,'');
    return ['youtube.com','youtu.be','youtube-nocookie.com','instagram.com','tiktok.com','facebook.com','fb.watch','soundcloud.com','spotify.com','bilibili.com','b23.tv','xhslink.com','xiaohongshu.com','douyin.com','v.douyin.com'].some(d=>h===d||h.endsWith('.'+d));
  }
  const mediaType=(type,url)=>/^(audio|video)\//i.test(type)||(/^(application\/octet-stream)?$/i.test(type)&&/\.(mp3|m4a|wav|mp4|mpeg|mpga|webm|ogg|aac|flac)$/i.test(url.pathname));
  // Do not fabricate timestamps: require exact normalized lyric character agreement.
  function characterTimes(data){
    let list=Array.isArray(data.characters)&&data.characters.length?data.characters:data.words;
    if(!Array.isArray(list))throw Error('The alignment service did not return timecoded lyrics.');
    const result=[];
    for(const item of list){
      const c=normalized(item.text);if(!c.length)continue;
      const a=Number(item.start),b=Number(item.end);
      if(item.start==null||item.end==null||!Number.isFinite(a)||!Number.isFinite(b)||a<0||b<a)throw Error('Invalid timestamp from alignment service.');
      for(let i=0;i<c.length;i++)result.push({char:c[i],start:a+(b-a)*i/c.length,end:a+(b-a)*(i+1)/c.length});
    }
    return result;
  }
  function timingFromAlignment(lines,data,duration){
    const timed=characterTimes(data),pieces=lines.map(l=>normalized(l.zh));const expected=pieces.flat();
    if(!expected.length||pieces.some(p=>!p.length))throw Error('All lyric lines need Chinese text before synchronizing.');
    if(timed.length!==expected.length||timed.some((c,i)=>c.char!==expected[i]))throw Error('The alignment transcript differs from your lyric text. Current timing was preserved.');
    if(!Number.isFinite(duration)||duration<=0)throw Error('Load a playable audio file before applying timing.');
    let at=0,prevEnd=0;
    return pieces.map((p,i)=>{
      const items=timed.slice(at,at+p.length);at+=p.length;
      const a=Math.max(0,items[0].start,prevEnd),rawEnd=items.at(-1).end;
      if(a>=duration||rawEnd>duration+1.5||rawEnd<a+0.04)throw Error('Line '+(i+1)+' could not be reliably aligned. Existing timing was preserved.');
      const b=Math.min(duration,rawEnd);
      if(b-a<0.04)throw Error('Line '+(i+1)+' is too short to align.');
      prevEnd=b;return {start:Math.round(a*1000)/1000,end:Math.round(b*1000)/1000};
    });
  }
  return {sourceUrl,isShare,mediaType,transcript,timingFromAlignment};
})();
