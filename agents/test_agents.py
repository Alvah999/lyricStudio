import unittest
from lyrics import compile_song, timed, validate

LINE = dict(zh='我|爱|你',py='wǒ|ài|nǐ',mn=[[0,'Би'],[2,'чамд'],[1,'хайртай.']])
RAW = '[00:01.2][00:04.050]我爱你'

class Lyrics(unittest.TestCase):
    def test_repeat(self):
        song = compile_song(RAW,6,model=lambda role,b:[LINE]*len(b))
        self.assertEqual([(x['start'],x['end']) for x in song['lines']],[(1.2,4.05),(4.05,6)])
        self.assertEqual(song['lines'][0]['mn'][1][0],2)
    def test_offset(self):
        self.assertEqual(timed('[offset:-200]\n'+RAW)[0][0],1)
    def test_bad(self):
        for patch in [dict(py='wǒ'),dict(mn=[[4,'би']]),dict(zh='他|爱|你'),dict(mn=[[0,'Би']])]:
            with self.assertRaises(ValueError):
                validate(LINE|patch,'我爱你')
    def test_ambiguous(self):
        with self.assertRaises(ValueError):
            compile_song(RAW,6,dict(lines=[LINE]))
    def test_overrun(self):
        with self.assertRaises(ValueError):
            compile_song(RAW,3,dict(lines=[LINE]*2))

from timing import timeline
class Timing(unittest.TestCase):
    def test_clip(self):
        out=timeline(dict(lines=[dict(start=1,end=2.01),dict(start=2.01,end=4)]),1.5,2,30)
        self.assertEqual([(c['first'],c['stop']) for c in out['cues']],[(0,16),(16,60)])
        self.assertTrue(out['cues'][0]['continued'] and out['cues'][1]['continues'])
    def test_gap(self):
        self.assertEqual(timeline(dict(lines=[dict(start=1,end=2)]),0,3,24)['cues'][0]['first'],24)
    def test_overlap(self):
        with self.assertRaises(ValueError):
            timeline(dict(lines=[dict(start=1,end=3),dict(start=2,end=4)]),0,5,30)
    def test_empty(self):
        with self.assertRaises(ValueError):
            timeline(dict(lines=[dict(start=3,end=4)]),0,3,30)

from story import storyboard
class Story(unittest.TestCase):
    def test_story(self):
        s=dict(lines=[LINE|dict(zh='雪',start=0,end=1),LINE|dict(zh='回去',start=1,end=2)])
        t=timeline(s,0,2,30)
        self.assertEqual([x['focus'] for x in storyboard(s,t)],['cafe','bridge'])
        self.assertEqual(storyboard(s,t)[0]['mood'],'frost')
        with self.assertRaises(ValueError):
            storyboard(s,t,lambda role,data:[dict(mood='dusk',focus='bad')]*2)

from world import world
class World(unittest.TestCase):
    def test_mesh(self):
        blocks=world()
        self.assertGreater(len(blocks),10000)
        self.assertEqual(blocks,world())
        self.assertTrue(all(len(b)==9 and min(b[3:6])>0 and 0<=min(b[6:])<=max(b[6:])<=1 for b in blocks))

from animation import motion
class Animation(unittest.TestCase):
    def test_motion(self):
        s=dict(lines=[LINE|dict(start=.5,end=2),LINE|dict(zh='海',start=2,end=4)])
        t=timeline(s,0,3,30)
        frames=list(motion(t,storyboard(s,t)))
        self.assertEqual(len(frames),90)
        self.assertTrue(all(i is None for _,i,_ in frames[:15]))
        self.assertTrue(all(0<=a<=1 for _,_,a in frames))
        self.assertLess(max(abs(b[0][3]-a[0][3]) for a,b in zip(frames,frames[1:])),.11)
        self.assertEqual(frames[-1][1:],(1,1))

from editor import overlay,PALETTE,ImageColor
class Editor(unittest.TestCase):
    def test_three_rows(self):
        image=overlay(LINE)
        for top,bottom in [(0,135),(135,230),(230,350)]:
            colors={c for _,c in image.crop((0,top,1080,bottom)).convert('RGB').getcolors(200000)}
            self.assertTrue(all(ImageColor.getrgb(c) in colors for c in PALETTE[:3]))
    def test_no_overflow(self):
        with self.assertRaises(ValueError):
            overlay(LINE|dict(zh='我'*100))
