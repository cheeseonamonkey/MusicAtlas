import os
import unittest
import torch
from inference import Lucero

class InferenceTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        torch.set_num_threads(1)
        cls.model=Lucero(os.getenv('LUCERO_TOKENIZER'))

    def test_parameter_count(self):
        self.assertEqual(sum(x.numel() for x in self.model.front.values())+
                         sum(x.numel() for k,x in self.model.compiler.items() if k!='lex.token_map'),112236)

    def test_raw_query(self):
        text='Radiohead but a bit more like ABBA'
        result=self.model.parse(text)
        self.assertEqual(result['status'],'proposal')
        self.assertEqual([x['surface'] for x in result['candidates']],['Radiohead','a bit','ABBA'])
        for x in result['candidates']:
            self.assertEqual(text[slice(*x['span'])],x['surface'])
        self.assertEqual(result['moves'][0]['target'],2)
        self.assertTrue(result['requires_resolution'])

    def test_middle_origin(self):
        text='away from George Frideric Handel by 36%, starting from The Skatalites, then away from Kordhell by 98%'
        result=self.model.parse(text)
        self.assertEqual(result['status'],'proposal')
        self.assertEqual(result['candidates'][result['origin']]['surface'],'The Skatalites')
        self.assertEqual(len(result['moves']),2)

    def test_window(self):
        for text in ('','x '*65):
            self.assertEqual(self.model.parse(text)['status'],'abstain')

if __name__=='__main__':
    unittest.main()
