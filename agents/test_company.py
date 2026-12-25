import json, unittest
from pathlib import Path
from company import collaborate, direct, timeline, storyboard, produce

class Integration(unittest.TestCase):
    def setUp(self):
        self.song=json.loads(Path(__file__).with_name('example.json').read_text())
        self.song['lines'][0]['mn'].reverse()
        for i,line in enumerate(self.song['lines']):
            line.update(start=i*2,end=i*2+2)

    def test_shared_colors_and_frames(self):
        clock=timeline(self.song,0,6,30)
        data=collaborate(self.song,clock)
        self.assertEqual(data['rows'][0]['mn'][0]['color'],data['rows'][0]['zh'][1]['color'])
        plan=list(direct(clock,storyboard(self.song,clock),data))
        self.assertEqual([x[1] for x in plan],[0]*60+[1]*60+[2]*60)
        self.assertTrue(all(0<=entry[2]<=1 for entry in plan))

    def test_gap_and_partial_clip(self):
        self.song['lines'][0]['end']=1
        clock=timeline(self.song,.5,2,30)
        data=collaborate(self.song,clock)
        self.assertEqual(data['frames'][15:45],[None]*30)
        self.assertEqual(data['frames'][45][0],1)

    def test_reject_bad_mapping_before_render(self):
        self.song['lines'][0]['mn'][0][0]=8
        with self.assertRaises(ValueError):
            produce(self.song,Path('unused'),0,30,'cinema')

    def test_camera_range(self):
        with self.assertRaises(ValueError):
            produce(self.song,Path('unused'),0,31,'cinema')
