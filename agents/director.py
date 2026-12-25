"""Run one specialist at a time. Stop on the first failed handoff."""
import argparse, json, math
from pathlib import Path
from lyrics import compile_song, check, ask
from timing import timeline
from story import storyboard
from world import world
from animation import motion
from editor import render


def run(args):
    check(math.isfinite(args.duration) and 0<args.duration<=3600,'Invalid recording duration')
    check(args.start+args.length<=args.duration,'Clip exceeds recording')
    check(args.project or args.claude,'Supply a translation project or enable --claude for a clean LRC')
    args.out.mkdir(parents=True,exist_ok=False)
    def save(name,data):
        (args.out/name).write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding='utf-8')
        print('Completed', name,flush=True)
    project=json.loads(args.project.read_text(encoding='utf-8-sig')) if args.project else None
    song=compile_song(args.lrc.read_text(encoding='utf-8-sig'),args.duration,project)
    save('01-lyrics.json',song)
    clock=timeline(song,args.start,args.length,args.fps)
    save('02-timing.json',clock)
    shots=storyboard(song,clock,ask if args.claude else None)
    save('03-story.json',shots)
    blocks=world()
    save('04-world.json',dict(seed=82,instances=len(blocks),scene='river-cafe'))
    frames=list(motion(clock,shots))
    save('05-motion.json',frames)
    render(song,clock,blocks,frames,args.out/'06-video.mp4')
    print('Verified',args.out/'06-video.mp4')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('lrc',type=Path)
    parser.add_argument('--project',type=Path)
    parser.add_argument('--claude',action='store_true',help='Send lyrics to your configured Claude CLI')
    parser.add_argument('--duration',type=float,required=True)
    parser.add_argument('--start',type=float,default=0)
    parser.add_argument('--length',type=float,default=15)
    parser.add_argument('--fps',type=int,default=30)
    parser.add_argument('--out',type=Path,required=True)
    run(parser.parse_args())
