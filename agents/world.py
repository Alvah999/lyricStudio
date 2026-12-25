"""Original voxel café landscape. Each instance stores a center, size and RGB."""
import random
from math import sin,cos,exp


def world(seed=82):
    rng=random.Random(seed)
    colors={
     'moss0':(0.19,.34,.27),'moss1':(.25,.41,.30),'moss2':(.34,.46,.32),'moss3':(.43,.50,.35),
     'stone0':(.25,.31,.33),'stone1':(.34,.38,.38),'stone2':(.43,.43,.39),'soil':(.27,.25,.20),
     'sand':(.52,.47,.34),'water0':(.17,.42,.50),'water1':(.20,.48,.55),'water2':(.26,.55,.60),
     'pine0':(.10,.25,.20),'pine1':(.17,.36,.28),'pine2':(.26,.44,.32),'pine3':(.33,.49,.33),
     'bark':(.29,.22,.19),'roof':(.30,.20,.25),'rooflight':(.42,.27,.29),'wall':(.78,.59,.39),'trim':(.36,.24,.23),
     'glass':(.98,.72,.34),'glow':(1,.82,.46),'path':(.56,.46,.33),'darkwood':(.29,.22,.21),'snow':(.74,.78,.76),
     'cloud':(.94,.71,.61),'cloud2':(.73,.57,.64),'petal':(.94,.56,.55),'flower':(.97,.73,.35)
    }
    blocks=[]
    def cube(cx,cy,cz,sx,sy,sz,mat):
        blocks.append([cx,cy,cz,sx,sy,sz,*colors[mat]])
    def river(y): return -5.8+3.2*sin(y*.095)+1.3*cos(y*.17)
    def h(x,y):
        d=abs(x-river(y))
        base=1.0+2.8*(1-exp(-max(0,d-3.4)/4.6))
        hills=2.2*sin(x*.118+y*.07)+1.25*cos(y*.14-x*.12)+.65*sin(x*.35+y*.18)
        # Higher distant peaks and irregular terraces.
        m=8*exp(-((x+22)**2/140+(y-32)**2/300))+10*exp(-((x-19)**2/145+(y-40)**2/190))
        a=max(0,min(1,(d-4)/7))
        return max(1,round(base+a*(hills+m)))
    def terra(x,y):
        if abs(x-river(y))<3.2: return 0
        # gentle flat meadow around the cabin.
        if 1<=x<=13 and 0<=y<=13: return 3
        return h(x,y)
    for y in range(-26,57):
     for x in range(-34,35):
        z=terra(x,y)
        if z==0:
            cube(x,y,.1,1.002,1.002,.22,rng.choice(['water0','water1','water1','water2']))
            if rng.random()<.08: cube(x+rng.uniform(-.25,.25),y,.23,rng.uniform(.22,.6),.07,.025,'water2')
        else:
            stone= rng.choice(['stone0','stone1','stone2'])
            # Tall exposed sides, topped with thick moss cap.
            if z>.4: cube(x,y,(z-.2)/2-.8,1.003,1.003,z+1.4,stone)
            mat='snow' if z>12 else ('sand' if abs(x-river(y))<4.5 else rng.choice(['moss0','moss1','moss1','moss2','moss3']))
            if 1<=x<=13 and 0<=y<=13:mat=rng.choice(['moss1','moss2','moss2','moss3'])
            cube(x,y,z-.18,1.002,1.002,.37,mat)
    # stepping stones and winding path
    for y in range(-19,10):
        x=round(6.5+1.3*sin(y*.24))
        z=terra(x,y)
        if z>0: cube(x,y,z+.015,.92,.97,.06,'path')
        if z>0 and rng.random()<.4:
           z2=terra(x+1,y)
           if abs(z2-z)<1: cube(x+1,y,z2+.02,.9,.9,.05,'path')
    def pine(x,y,size=1):
        z=terra(round(x),round(y))
        if z<=0: return
        height=rng.uniform(3.2,4.7)*size
        cube(x,y,z+height*.45,.42*size,.42*size,height*.9,'bark')
        # irregular layers of square conifer canopy
        for i,(w,frac) in enumerate([(2.7,.47),(2.3,.65),(1.65,.81),(1.05,.99),(.48,1.13)]):
          ww=w*size; zz=z+height*frac
          for j in range(3):
            if j==0: cube(x,y,zz,ww,ww*.9,.64*size,rng.choice(['pine0','pine1','pine2','pine2']))
            else:
              s=ww*.43; dx=rng.choice([-1,1])*.38*ww; dy=rng.choice([-1,1])*.38*ww
              cube(x+dx,y+dy,zz+.04,s,s,.48*size,rng.choice(['pine0','pine1','pine2','pine3']))
    # scatter forest, leaving central cabin clearing and vista open
    for y in range(-17,55,3):
     for x in range(-31,32,3):
        if rng.random()>.24 or abs(x-river(y))<5 or (0<x<15 and -8<y<17) or (-7<x<4 and y<3): continue
        if y<0 and -13<x<14: continue
        pine(x+rng.uniform(-.3,.3),y+rng.uniform(-.3,.3),rng.uniform(.7,1.28))
    # foreground trees framing the valley
    for x,y,s in [(-14,-12,1.3),(14,-5,1.15),(17,3,1.05),(-13,-4,1.1),(13,16,1.2),(-16,4,.95)]: pine(x,y,s)
    # Cottage/cafe, on the warm meadow, with original stepped gabled roof.
    cx,cy,z=7,8,3
    cube(cx,cy,z+.20,6.3,5.6,.4,'darkwood')
    cube(cx,cy,z+1.8,5.7,5,3.2,'wall')
    for dx in [-2.85,2.85]:
     for dy in [-2.5,2.5]: cube(cx+dx,cy+dy,z+1.8,.24,.24,3.3,'trim')
    # front windows and door, front faces camera
    for dx in [-1.95,1.95]:
     cube(cx+dx,cy-2.52,z+1.83,1.36,.15,1.42,'trim')
     cube(cx+dx,cy-2.61,z+1.84,1.10,.07,1.18,'glass')
     cube(cx+dx,cy-2.66,z+1.84,.09,.045,1.2,'trim')
     cube(cx+dx,cy-2.66,z+1.84,1.2,.045,.09,'trim')
    cube(cx,cy-2.56,z+1.22,1.05,.18,2.33,'trim')
    cube(cx,cy-2.67,z+1.48,.69,.05,1.32,'rooflight')
    cube(cx+.28,cy-2.72,z+1.05,.09,.08,.09,'glow')
    # side window
    cube(cx-2.88,cy+.7,z+1.85,.14,1.5,1.45,'trim');cube(cx-2.97,cy+.7,z+1.85,.06,1.2,1.15,'glass')
    for i in range(6):
        w=6.75-i*1.08
        cube(cx,cy,z+3.45+i*.36,w,5.95,.42,'roof' if i%2==0 else 'rooflight')
    cube(cx,cy,z+5.43,.56,5.98,.22,'rooflight')
    cube(cx+1.25,cy+1.05,z+5.3,.82,.8,1.45,'stone0');cube(cx+1.25,cy+1.05,z+6.07,.95,.93,.22,'stone1')
    # porch, steps, lanterns
    cube(cx,cy-3.35,z+.22,4.9,1.8,.42,'darkwood')
    for i in range(2): cube(cx,cy-4.3-i*.45,z+.15-i*.09,1.7,.53,.28,'darkwood')
    for dx in [-2.35,2.35]:
     cube(cx+dx,cy-4,z+1.72,.17,.17,2.8,'trim')
     cube(cx+dx,cy-4,z+2.55,.34,.34,.44,'glass');cube(cx+dx,cy-4,z+2.82,.42,.42,.12,'trim')
    # little signboard and cafe bench
    cube(cx-3.8,cy-3.9,z+.64,.18,.18,1.3,'bark');cube(cx-3.8,cy-3.9,z+1.26,.9,.28,.54,'trim')
    cube(cx+3.8,cy-2.7,z+.55,1.7,.65,.22,'darkwood')
    for dx in [-.65,.65]:cube(cx+3.8+dx,cy-2.7,z+.23,.18,.58,.46,'trim')
    # bridge over river near the front
    y=-8
    rx=river(y)
    for x in [rx+i*.48 for i in range(-9,10)]: cube(x,y,2.2,.49,2.1,.22,'darkwood')
    for side in [-1,1]:
     for i in range(-4,5):
        x=rx+i*1.05; cube(x,y+side*1.05,2.7,.11,.12,1.15,'trim')
     cube(rx,y+side*1.05,3.14,9.0,.16,.16,'darkwood')
    # small blocky flowers and tall meadow grasses
    for _ in range(250):
        x=rng.uniform(0,14); y=rng.uniform(-11,20); zz=terra(round(x),round(y))
        if 3.2<x<10.8 and 4.0<y<11.5:continue
        if abs(x-(6.5+1.3*sin(y*.24)))<.8:continue
        if zz<=0:continue
        if rng.random()<.45:
           cube(x,y,zz+.18,.065,.065,.36,'pine2')
           cube(x,y,zz+.39,.19,.18,.11,rng.choice(['petal','flower','snow']))
        else: cube(x,y,zz+.11,.12,.09,.22,'pine3')
    return blocks
