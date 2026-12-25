"""Time-based camera controls and cue envelopes."""
from math import exp, sin, pi
from lyrics import check

TARGET={'river':-2.5,'bridge':0.0,'cafe':4.5}
WARMTH={'ember':1,'frost':-1,'dusk':0}


def motion(clock, shots):
    check([s['index'] for s in shots]==[c['index'] for c in clock['cues']],'Shot order mismatch')
    fps=clock['fps']
    x=TARGET[shots[0]['focus']]
    warmth=WARMTH[shots[0]['mood']]
    k=0
    for f in range(clock['frames']):
        while k+1<len(shots) and shots[k+1]['first']<=f:
            k+=1
        shot=shots[k]
        # Low-pass the target so short phrases cannot jerk the camera.
        x+=(TARGET[shot['focus']]-x)*(1-exp(-1/(fps*2.4)))
        warmth+=(WARMTH[shot['mood']]-warmth)*(1-exp(-1/(fps*1.5)))
        u=f/max(1,clock['frames']-1)
        glide=(1-sin(pi*(.5-u)))/2
        camera=[10-2*glide,-21+6*glide,11-.8*glide,x,8,8,warmth]
        cue=clock['cues'][k]
        first,stop=cue['first'],cue['stop']
        idx,alpha=None,0
        if first<=f<stop:
            idx=cue['index']
            fade=min(.2*fps,(stop-first)*.25)
            a=min(1,1 if cue['continued'] else (f-first+1)/fade,
                  1 if cue['continues'] else (stop-f)/fade)
            alpha=a*a*(3-2*a)
        yield camera,idx,alpha
