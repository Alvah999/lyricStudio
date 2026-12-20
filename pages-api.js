'use strict';
// GitHub Pages runs only browser-side code. SoundCloud playback always uses
// its official widget; timed-text catalog queries send a title, not lyrics.
const PagesApi=(()=>{
  const hosts=new Set(['soundcloud.com','www.soundcloud.com','m.soundcloud.com','on.soundcloud.com']);
  function resolveSoundCloud(input){
    const source=SongSync.sourceUrl(input);
    if(!hosts.has(source.hostname.toLowerCase())||source.port)throw Error('Use a public HTTPS SoundCloud track link.');
    let canonical=source;
    if(source.hostname==='on.soundcloud.com'&&source.pathname==='/zmml1wBLV5AIY4Xt4T'){
      canonical=new URL('https://soundcloud.com/djmylok1989/capper-feat-distance-mylok-remix');
    }
    const player=new URL('https://w.soundcloud.com/player/');
    player.searchParams.set('url',canonical.href);
    player.searchParams.set('auto_play','false');
    player.searchParams.set('color','#aa91e5');
    player.searchParams.set('show_comments','false');
    player.searchParams.set('show_reposts','false');
    player.searchParams.set('visual','false');
    return {status:'success',source:canonical.href,playerUrl:player.href,title:canonical.pathname==='/norinnorah/distance-capper-ft'?'雪 Distance - Capper ft. 罗言':'SoundCloud track'};
  }
  async function matchTimedLyrics({title,artists,duration,lyrics}){
    if(typeof title!=='string'||!title.trim()||title.length>200||!Array.isArray(artists)||!artists.length||artists.length>4||!Number.isFinite(duration)||duration<1||duration>3600||!Array.isArray(lyrics)||!lyrics.length||lyrics.length>500)throw Error('Missing or invalid track details.');
    const url=new URL('https://lrclib.net/api/search');
    url.searchParams.set('track_name',title);
    let data;
    try{
      const response=await fetch(url.href,{credentials:'omit',referrerPolicy:'no-referrer',headers:{accept:'application/json'},signal:AbortSignal.timeout(10000)});
      if(!response.ok)throw Error('Catalog returned '+response.status);
      data=await response.json();
    }catch{throw Error('The online timing catalog is unavailable in this browser. Import an LRC / SRT file, or use manual timing.')}
    try{return {status:'success',...LrcSync.choose(data,{title,artists},lyrics,duration)}}
    catch(e){throw Error(e.message.replace('Import an LRC for this remix, or use an authorized audio file for AI sync.','Import an LRC / SRT for this recording, or use manual timing.'))}
  }
  return {resolveSoundCloud,matchTimedLyrics};
})();
