'use strict';
const $=id=>document.getElementById(id);
const team=[
 ['Director','Ari','Sets the mood and pace from your brief.','#d7a4ff','#563e82'],
 ['Lyrics','Sora','Aligns Chinese, Pinyin and Mongolian phrases.','#ff92b1','#622f5c'],
 ['Timing','Kai','Plans lyric entrances around your timestamps.','#91cbff','#27487d'],
 ['Story','Luna','Picks the chapter that carries the story.','#ffbb72','#89434e'],
 ['World','Ren','Chooses the lighting for the voxel sets.','#7de1cc','#27576a'],
 ['Animation','Mika','Directs letter movement and transitions.','#afa2ff','#443980'],
 ['Editor','Jin','Grades the film and prepares the final cut.','#f7d57d','#81502e']
];
const rooms=[[155,56,170],...[0,1,2,3,4,5].map(i=>[68+174*(i%2),136+80*Math.floor(i/2),170])];
const states=team.map(()=>'Idle');
let selected=0,paused=matchMedia('(prefers-reduced-motion: reduce)').matches,t=0;
let ctx=$('art').getContext('2d');
function rect(x,y,w,h,c){ctx.fillStyle=c;ctx.fillRect(Math.round(x),Math.round(y),Math.ceil(w),Math.ceil(h))}
function glow(x,y,r,c){const g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,c);g.addColorStop(1,'transparent');rect(x-r,y-r,r*2,r*2,g)}
function grad(x,y,w,h,a,b){let g=ctx.createLinearGradient(0,y,0,y+h);g.addColorStop(0,a);g.addColorStop(1,b);rect(x,y,w,h,g)}
function rand(n){let a=Math.sin(n*271.777+5)*2938;return a-Math.floor(a)}
const ink='#19162f';
function pixelPerson(i,x,y,work=false){
 const accent=team[i][3],hair=['#48304e','#a34056','#272345','#f5ad65','#303b57','#7955ad','#29233f'][i],skin=['#ffd0a2','#ffd4bd','#b97756','#ffbf8e','#d99665','#ffe0bb','#d89069'][i];
 const P=(dx,dy,w,h,c)=>rect(x+dx,y+dy,w,h,c);
 const blink=t%73==i*4, b=paused?0:Math.round(Math.sin(t*.19+i)),tap=work?t%3:0;
 P(-10,0,20,2,'#140f2788');P(-6,-7,5,7,ink);P(2,-7,5,7,ink);P(-7,-2,6,2,'#f6eaff');P(2,-2,6,2,'#f6eaff');
 y+=b;P(-8,-16,16,11,ink);P(-7,-15,14,9,accent);P(-1,-14,2,8,team[i][4]);P(-6,-11,3,2,'#ffffff99');
 P(-10,-14,3,8,team[i][4]);P(7,-14,3,7,accent);P(9,-10-tap,5,4,skin);P(-10,-8,3,3,skin);
 P(-10,-29,20,14,ink);P(-8,-31,16,18,ink);P(-9,-28,18,11,hair);P(-7,-30,14,10,hair);P(-6,-25,14,10,skin);P(-4,-15,10,1,skin);
 P(-7,-26,14,3,hair);P(-7,-24,4,4,hair);P(-1,-25,4,3,hair);P(-7,-29,10,2,'#ffffff33');
 P(-2,-21,2,blink?1:3,ink);P(5,-21,2,blink?1:3,ink);P(1,-17,3,1,'#ac505c');P(-5,-18,2,1,'#ef846f');
 if(i===0||i===4){P(-4,-22,6,1,ink);P(3,-22,6,1,ink);P(1,-21,3,1,ink);for(let j of [-4,3]){P(j,-21,1,4,ink);P(j,-18,6,1,ink);P(j+5,-21,1,4,ink)}}
 if(i===2||i===5){P(-9,-30,18,2,accent);P(-11,-25,5,8,accent);P(8,-25,3,8,accent);P(-10,-23,2,4,'white')}
 if(i===1||i===3){P(-12,-31,7,7,hair);P(-11,-28,4,15,hair);P(-9,-27,5,2,accent)}
 if(i===6){P(-8,-31,16,5,accent);P(-9,-27,20,2,'#e8a456')}
}
function plant(x,y){rect(x-5,y-7,11,7,'#cd7876');rect(x-6,y-8,13,2,'#ffd1a4');for(let j=-2;j<=2;j++){rect(x+2*j,y-18+Math.abs(j)*3,2,10-Math.abs(j)*3,'#349692');rect(x+3*j-1,y-21+Math.abs(j)*3,4,6,j%2?'#56c9b4':'#a2dda5')}}
function office(i){
 let [x,y,w]=rooms[i],c=team[i][3],working=states[i]==='Working';
 ctx.save();ctx.translate(x,y);
 grad(0,0,w,70,team[i][4],'#28203f');rect(0,55,w,15,'#342641');
 for(let k=0;k<7;k++){rect(k*25,56,1,14,'#231d38');rect(k*25,58,23,1,'#ffffff0d')}
 for(let k=0;k<2;k++){
 let xx=49+k*39;rect(xx,10,39,36,ink);grad(xx+2,12,35,32,'#5953a6','#e694ad');
 for(let m=0;m<6;m++){let h=4+Math.floor(rand(i*45+m+k)*13);rect(xx+2+6*m,44-h,5,h,'#3a366a');rect(xx+3+6*m,46-h,2,1,'#ffd39d')}
 rect(xx+18,12,2,32,'#312957');rect(xx+2,24,35,2,'#312957')}
 rect(8,16,32,29,ink);for(let k=0;k<3;k++){for(let j=0;j<7;j++)rect(10+j*4,19+k*9,3,6,[c,'#be7586','#776a9e','#f5b790'][Math.floor(rand(k*39+j+i)*4)]);rect(8,25+9*k,32,2,'#805468')}
 rect(134,12,25,21,ink);rect(136,14,21,17,'#302752');
 for(let k=0;k<7;k++){let a=3+8*rand(i*21+k);rect(138+2.5*k,28-a,2,a,c)}
 rect(40,56,94,6,'#1f162e');rect(47,45,44,18,'#21182e');rect(50,43,36,15,team[i][4]);
 pixelPerson(i,72,62,working);
 rect(86,31,35,21,ink);grad(88,33,31,17,'#1b2343',team[i][4]);
 for(let j=0;j<5;j++)rect(91,35+j*3,Math.floor(rand(i*11+j+(working?Math.floor(t/4):0))*18)+5,1,j%2?'#fff1de':c);
 rect(101,51,5,6,ink);rect(96,55,15,2,ink);
 rect(80,56,57,4,'#dd977b');rect(80,60,57,2,'#81516b');rect(84,62,4,8,ink);rect(129,62,4,8,ink);
 rect(125,50,6,6,'#ffcb91');rect(131,51,2,3,'#ffcb91');plant(22,66);
 rect(145,53,13,16,'#241d36');rect(150,39,2,14,'#dfb390');rect(146,38,10,5,'#ffcb72');rect(144,42,14,2,'#ffe8b0');glow(151,44,23,'#ffb35280');
 glow(100,44,working?43:24,c+(working?'ab':'47'));
 if(working){for(let j=0;j<3;j++)rect(67+5*j,17+Math.round(2*Math.sin(t*.6+j)),3,3,'#9cffe2')}
 ctx.restore()
}
function paint(){
 grad(0,0,480,255,'#151532','#9162a4');grad(0,219,480,179,'#b26d99','#231f49');
 glow(402,52,50,'#ffb89967');for(let j=-14;j<=14;j++){let a=Math.round(Math.sqrt(210-j*j));rect(402-a,52+j,a*2,1,'#ffe4b3')}
 for(let i=0;i<105;i++){let x=rand(i)*480,y=rand(i+220)*169;rect(x,y,1,1,'#ffead6');if(i%12===0){rect(x-1,y,3,1,'#ffead6');rect(x,y-1,1,3,'#ffead6')}}
 for(let k=0;k<3;k++)for(let i=0;i<26;i++){
 let x=i*23-7,y=100+Math.floor(rand(i+41*k)*95)+72*k;
 rect(x,y,22,398-y,['#504578','#393362','#211e44'][k]);rect(x+4,y-6,11,6,'#463b70');
 for(let j=0;j<34;j++)for(let m=0;m<3;m++)if(rand(j+m*58+i*173+k)>.55)rect(x+3+m*6,y+6+j*8,3,4,rand(j*i+m)>.7?'#f2af88':'#8970ae')}
 rect(0,374,480,24,'#19172c');rect(0,378,480,2,'#795575');
 for(let i=0;i<12;i++)rect(45*i,389,23,2,'#51435f');
 rect(60,126,360,251,ink);rect(147,46,186,85,ink);
 for(let k=0;k<4;k++){
 let x=k?57:144,y=46+k*80,w=k?366:192;
 rect(x,y,w,9,ink);rect(x+2,y+1,w-4,2,'#ac90db');rect(x+4,y+3,w-8,3,'#62548e');rect(x+6,y+8,w-12,2,'#42315e')}
 for(let x of [63,237,412])rect(x,135,3,231,'#695584');
 for(let x of [84,107,371,394]){rect(x,110,19,16,'#32294d');rect(x,110,19,2,'#b291b5');for(let j=0;j<4;j++)rect(x+3,114+2*j,12,1,'#615381')}
 rect(309,18,2,28,'#ae8ebf');rect(303,27,14,2,'#997daf');rect(308,16,4,4,'#ff939c');glow(310,18,12,'#ff696f90');
 rect(179,20,118,26,ink);rect(181,22,114,2,'#d1a4f5');rect(181,42,114,2,'#d1a4f5');ctx.font='bold 14px monospace';ctx.fillStyle='#f9d5ff';ctx.textAlign='center';ctx.fillText('LYRIC STUDIO',238,38);
 for(let i=0;i<7;i++)office(i);
 for(let x of [32,448]){rect(x,312,3,67,ink);rect(x-5,307,13,10,'#ffdd97');rect(x-7,305,17,3,ink);glow(x+1,312,32,'#ffc36880')}
 const orig=ctx;ctx=$('portrait').getContext('2d');ctx.clearRect(0,0,36,36);pixelPerson(selected,18,35,states[selected]==='Working');ctx=orig
}
function inspect(i){selected=i;$('who').textContent=team[i][1]+' · '+team[i][0];$('detail').textContent=team[i][2];$('state').textContent=states[i];[...$('rooms').children].forEach((b,j)=>{b.classList.toggle('selected',i===j);b.dataset.stage=states[j];b.setAttribute('aria-label',team[j][0]+', '+states[j])});paint()}
rooms.forEach(([x,y,w],i)=>{let b=document.createElement('button');b.style.cssText='left:'+x/4.8+'%;top:'+y/3.98+'%;width:'+w/4.8+'%;height:17.6%';const s=document.createElement('span');s.textContent=team[i][0];b.append(s);b.onclick=()=>inspect(i);$('rooms').append(b)});
function pause(){ $('pause').textContent=paused?'▷':'Ⅱ';$('pause').setAttribute('aria-label',$('pause').title=paused?'Animate characters':'Pause character animation');paint() }
$('pause').onclick=()=>{paused=!paused;pause()};pause();inspect(0);setInterval(()=>{if(!paused&&!document.hidden){t++;paint()}},120)
