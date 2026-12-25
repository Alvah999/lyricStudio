import json, unittest
from pathlib import Path
from unittest.mock import patch
from office import intake, step, settings, ROLES


class StudioTests(unittest.TestCase):
    def test_handoffs(self):
        def infer(task, data, fields):
            self.assertEqual(len(data['team']),len(seen))
            seen.append(task)
            return {k:v[0] for k,v in fields.items()}
        seen=[]
        s=intake(dict(brief='amber', lines=[dict(start=0,end=3,zh='河水在发光')]))
        with patch('office.infer',infer):
            for role in ROLES:
                step(role,s)
        self.assertEqual(len(seen),7)
        self.assertEqual(len(settings(s)),9)
        self.assertEqual(s['lines'][0]['mn'][0][1],'Голын ус')

    def test_invalid_timing(self):
        with self.assertRaises(ValueError):
            intake(dict(brief='test',lines=[dict(start=1,end=0,zh='雪')]))

    def test_unreviewed_source(self):
        s=intake(dict(brief='test',lines=[dict(start=0,end=1,zh='星星')]))
        with patch('office.infer',return_value={'type':'subtle'}),patch('office.translate',return_value=dict(zh='星星',py='xīng xing',mn=[[0,'Одод']])) as translate:
            step('lyrics',s)
            translate.assert_called_once_with('星星')
