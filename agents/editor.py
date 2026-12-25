import json, os, subprocess, tempfile
from pathlib import Path
from PIL import Image, ImageFont, ImageDraw, ImageColor
from lyrics import check

PALETTE=['#C4A5FF','#83D5FF','#F7BE78','#F5A6C9','#A8E6B0','#F5E58C']
CJK=os.getenv('LYRIC_CJK','/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc')
LATIN=os.getenv('LYRIC_LATIN','/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf')


def overlay(line):
    image=Image.new('RGBA',(1080,350))
    draw=ImageDraw.Draw(image)
    for parts,y,maximum,path in [(list(enumerate(line['zh'].split('|'))),73,88,CJK),
                                 (list(enumerate(line['py'].split('|'))),183,50,LATIN),
                                 (line['mn'],273,47,LATIN)]:
        for size in range(maximum,25,-1):
            font=ImageFont.truetype(path,size,index=2 if path==CJK and path.endswith('.ttc') else 0)
            widths=[draw.textlength(t,font=font) for _,t in parts]
            width=sum(widths)+16*(len(parts)-1)
            if width<932:
                break
        else:
            raise ValueError('Shorten this line to fit: '+line['zh'])
        x=(1080-width)/2
        for (k,t),w in zip(parts,widths):
            rgb=ImageColor.getrgb(PALETTE[k])
            for dy in range(6,-1,-1):
                draw.text((x+dy*.45,y+dy),t,anchor='lm',font=font,fill=rgb if not dy else tuple(v//3 for v in rgb),
                          stroke_width=1,stroke_fill='#19142b')
            x+=w+16
    return image


def render(song, clock, blocks, frames, output):
    w,h=1080,1920
    fps=clock['fps']
    with tempfile.TemporaryDirectory(dir=output.parent) as tmp:
        tmp=Path(tmp)
        exe=tmp/'voxel'
        subprocess.run(['g++','-O3','-std=c++17',str(Path(__file__).with_name('render.cpp')),'-o',exe],check=True)
        with (tmp/'input').open('w') as data:
            print(w,h,len(blocks),file=data)
            for block in blocks:
                print(*block,file=data)
            for camera,_,_ in frames:
                print(*camera,file=data)
        movie=tmp/'clip.mp4'
        encode=['ffmpeg','-loglevel','error','-f','rawvideo','-pix_fmt','rgb24','-s',f'{w}x{h}',
                '-r',str(fps),'-i','pipe:0','-an','-c:v','libx264','-threads','4','-preset','veryfast',
                '-crf','17','-pix_fmt','yuv420p','-movflags','+faststart',movie]
        last=None
        with (tmp/'input').open('rb') as data, subprocess.Popen([exe],stdin=data,stdout=subprocess.PIPE) as src, \
             subprocess.Popen(encode,stdin=subprocess.PIPE) as dst:
            try:
                for _,idx,a in frames:
                    raw=src.stdout.read(w*h*3)
                    check(len(raw)==w*h*3,'Incomplete render')
                    if idx is not None:
                        if last!=idx:
                            layer=overlay(song['lines'][idx])
                            last=idx
                        frame=Image.frombytes('RGB',(w,h),raw)
                        mask=layer.getchannel('A').point(lambda v:round(v*a))
                        frame.paste(layer,(0,437+round(18*(1-a))),mask)
                        raw=frame.tobytes()
                    dst.stdin.write(raw)
            finally:
                src.stdout.close()
                dst.stdin.close()
            check(src.wait()==0 and dst.wait()==0,'Rendering failed')
        streams=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-of','json',movie]))['streams']
        check(len(streams)==1,'Unexpected audio or extra tracks')
        s=streams[0]
        check((s['codec_name'],s['width'],s['height'],int(s['nb_frames']))==('h264',w,h,clock['frames']),
              'Export verification failed')
        movie.replace(output)
