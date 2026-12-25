"""Map original timestamps to a half-open frame interval, without retiming vocals."""
from decimal import Decimal, ROUND_CEILING
from lyrics import check


def timeline(song, start, length, fps):
    check(type(fps) is int and 1 <= fps <= 60, 'Invalid frame rate')
    check(0 <= start and 0 < length <= 3600, 'Invalid clip')
    def frame(t):
        return int(((Decimal(str(t))-Decimal(str(start)))*fps).to_integral_value(rounding=ROUND_CEILING))
    stop = Decimal(str(start))+Decimal(str(length))
    frames = frame(stop)
    prev = 0
    cues = []
    for i,line in enumerate(song['lines']):
        a,b = line['start'],line['end']
        check(prev <= a < b, f'Overlap or bad duration at {i+1}')
        prev = b
        if a >= stop or b <= start:
            continue
        lo,hi = max(0,frame(a)),min(frames,frame(b))
        check(hi > lo, f'Cue {i+1} too short for frame rate')
        cues.append(dict(index=i,first=lo,stop=hi,continued=a<start,continues=b>stop))
    check(cues,'No lyrics in selected interval')
    return dict(start=start,frames=frames,fps=fps,cues=cues)
