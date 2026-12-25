"""One render job, with shared Cursor geometry metadata and Python direction."""
import argparse, json, math, subprocess, os, tempfile
from pathlib import Path
from lyrics import check, validate, compile_song
from story import storyboard
from timing import timeline
from animation import motion
from editor import render, PALETTE
from world import world

ROOT=Path(__file__).resolve().parent
CIN=ROOT/'cinema'


def collaborate(song,clock):
    result=json.loads(subprocess.check_output(['node',ROOT/'bridge.cjs'],
        input=json.dumps(dict(lines=song['lines'],clock=clock)),text=True))
    check([c.upper() for c in result['palette']]==PALETTE,'Palette mismatch')
    for line,row in zip(song['lines'],result['rows'],strict=True):
        check([x['groupIndex'] for x in row['mn']]==[x[0] for x in line['mn']],'Color mapping changed')
    return result


def direct(clock,shots,data):
    for (camera,idx,a),entry in zip(motion(clock,shots),data['frames'],strict=True):
        check(idx==(entry[0] if entry else None),'Frame alignment mismatch')
        if entry:
            _,phase,p=entry
            if phase=='assemble':
                camera[2]+=.08*(1-p)**2
                a*=.7+.3*p
            elif phase=='dissolve':
                a*=1-.32*p
        yield camera,idx,a


def cinematic(song,blocks,frames,palette,out,controls=None):
    with tempfile.TemporaryDirectory(dir=out.parent) as temp:
        folder=Path(temp).resolve()
        def put(name,value):
            (folder/name).write_text(value,encoding='utf8')
        if controls:put('controls',' '.join(map(str,controls)))
        used=sorted({i for _,i,_ in frames if i is not None})
        put('song.json',json.dumps(dict(lines=song['lines'],palette=palette,used=used)))
        put('times',''.join(f'{-1 if idx is None else idx} {a}\n' for _,idx,a in frames))
        put('forest',''.join(' '.join(map(str,b))+'\n' for b in blocks if 18<b[1]<42))
        subprocess.run(['python3',CIN/'letters.py'],cwd=folder,check=True)
        subprocess.run(['g++','-std=c++17','-O3',CIN/'movie.cpp','-o',folder/'movie'],check=True)
        with subprocess.Popen([folder/'movie','0','900','1'],cwd=folder,stdout=subprocess.PIPE) as src:
            try:
                subprocess.run(['ffmpeg','-v','error','-f','rawvideo','-s','1080x1920','-pix_fmt','rgb24',
                    '-r','30','-i','-','-an','-vf','tmix=frames=2:weights=1 4','-c:v','libx264',
                    '-preset','veryfast','-threads','3','-crf','16','-pix_fmt','yuv420p','-movflags','faststart',
                    folder/'cut.mp4'],stdin=src.stdout,check=True)
            finally:
                src.stdout.close()
            check(src.wait()==0,'3D engine failed')
        (folder/'cut.mp4').replace(out)


def produce(project,out,start,length,mode,lrc=None,controls=None):
    check(0<=start<3600 and 0<length<=60 and math.isfinite(length),'Invalid clip')
    check(mode in ('cinema','cafe') and (mode!='cinema' or length==30),'Cinema needs 30 seconds')
    lines=project['lines']
    check(isinstance(lines,list) and 0<len(lines)<=1000,'Invalid project')
    clean=[]
    for line in lines:
        a,b=line['start'],line['end']
        check(all(type(v) in (int,float) and 0<=v<=3600 for v in (a,b)),'Invalid timestamps')
        clean.append(dict(validate(line,line['zh']),start=a,end=b))
    song=dict(title=str(project.get('title','Studio')),lines=clean)
    if lrc:
        song=compile_song(lrc,clean[-1]['end'],song)
    clock=timeline(song,start,length,30)
    data=collaborate(song,clock)
    shots=storyboard(song,clock)
    blocks=world()
    frames=list(direct(clock,shots,data))
    out.mkdir(parents=True,exist_ok=False)
    for name,obj in [('project',song),('timing',clock),('cursor',data),('direction',shots),('motion',frames)]:
        (out/(name+'.json')).write_text(json.dumps(obj,ensure_ascii=False),encoding='utf8')
        print('Ready',name,flush=True)
    movie=out/'reel.mp4'
    if mode=='cinema':
        cinematic(song,blocks,frames,data['palette'],movie,controls)
    else:
        render(song,clock,blocks,frames,movie)
    streams=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-of','json',movie]))['streams']
    check(len(streams)==1,'Unexpected stream count')
    v=streams[0]
    check((v['codec_name'],v['width'],v['height'],int(v['nb_frames']),v['r_frame_rate'])==
          ('h264',1080,1920,clock['frames'],'30/1'),'Export mismatch')
    report=dict(mode=mode,frames=clock['frames'],cues=len(clock['cues']),silent=True,verified=True)
    (out/'report.json').write_text(json.dumps(report,indent=2))
    print(report)


if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--project',type=Path)
    p.add_argument('--lrc',type=Path)
    p.add_argument('--out',required=True,type=Path)
    p.add_argument('--start',type=float,default=0)
    p.add_argument('--length',type=float,default=30)
    p.add_argument('--mode',choices=['cafe','cinema'],default='cinema')
    args=p.parse_args()
    if args.project:
        project=json.loads(args.project.read_text(encoding='utf-8-sig'))
    else:
        project=json.loads((ROOT/'example.json').read_text())
        project['lines']=[dict(line,start=2*i,end=2*i+2) for i,line in enumerate(project['lines']*5)]
    produce(project,args.out,args.start,args.length,args.mode,args.lrc.read_text(encoding='utf-8-sig') if args.lrc else None)
