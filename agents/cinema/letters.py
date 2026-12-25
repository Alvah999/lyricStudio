import json,sys
from pathlib import Path
s=json.loads(Path("song.json").read_text(encoding="utf-8"))
from fontTools.ttLib import TTFont
from fontTools.pens.basePen import BasePen
from functools import lru_cache
CJK="/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc"
PALETTE=s["palette"]
from math import *
fonts=[TTFont(CJK,fontNumber=2),TTFont('/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf')]
maps=[f.getBestCmap() for f in fonts]
glyphs=[f.getGlyphSet() for f in fonts]
class Outline(BasePen):
 def __init__(self,g):
  super().__init__(g);self.paths=[]
 def _moveTo(self,p):self.paths.append([p])
 def _lineTo(self,p):self.paths[-1].append(p)
 def _curveToOne(self,p1,p2,p3):
  o=self.paths[-1][-1]
  for i in range(1,7):
   t=i/6;u=1-t
   self._lineTo(tuple(a*u**3+3*b*u*u*t+3*c*u*t*t+d*t**3 for a,b,c,d in zip(o,p1,p2,p3)))
 def _qCurveToOne(self,p1,p2):
  o=self.paths[-1][-1]
  for i in range(1,5):
   t=i/4;u=1-t
   self._lineTo(tuple(a*u*u+2*b*t*u+c*t*t for a,b,c in zip(o,p1,p2)))
@lru_cache(None)
def glyph(c,k):
 if ord(c) not in maps[k]: k=1-k
 g=glyphs[k][maps[k][ord(c)]]
 pen=Outline(glyphs[k]);g.draw(pen)
 edges=[(a,b) for path in pen.paths for a,b in zip(path,path[1:]+path[:1]) if a!=b]
 ys=sorted({p[1] for edge in edges for p in edge})
 polys=[]
 for lo,hi in zip(ys,ys[1:]):
  cuts=[]
  for (a,b),(x,y) in edges:
   if min(b,y)<=lo and max(b,y)>=hi:
    dx=(x-a)/(y-b)
    cuts.append((a+(lo-b)*dx,a+(hi-b)*dx))
  cuts.sort(key=sum)
  for (a,b),(x,y) in zip(cuts[::2],cuts[1::2]):
   polys.append((0,a,lo,x,lo,y,hi,b,hi))
 for (a,b),(x,y) in edges:
  polys.append((1,a,b,x,y,x,y,a,b))
 return g.width,polys,fonts[k]['head'].unitsPerEm
for i in s['used']:
 line=s['lines'][i]
 with open(f'{i}.mesh','w') as f:
  for row,(parts,size,base) in enumerate([(list(enumerate(line['zh'].split('|'))),94,83),(list(enumerate(line['py'].split('|'))),56,193),(line['mn'],51,285)]):
   chars=[]
   for j,(k,text) in enumerate(parts):
    for c in text:
     width,polys,em=glyph(c,int(row!=0))
     chars.append((k,j,width/em,polys,em))
   gap=15;units=sum(c[2] for c in chars)
   size=min(size,(889-gap*(len(parts)-1))/units)
   if size<22: raise ValueError(f"Shorten cue {i+1} for mobile readability")
   x=-.5*(units*size+gap*(len(parts)-1));last=0
   for k,j,adv,polys,em in chars:
    if j!=last:x+=gap
    last=j
    if polys:
     print(row,int(PALETTE[k][1:],16),round(x+adv*size/2,3),base,len(polys),file=f)
     for tag,*coords in polys:print(tag,*[round((c/em-(adv/2 if m%2==0 else 0))*size,3) for m,c in enumerate(coords)],file=f)
    x+=adv*size
