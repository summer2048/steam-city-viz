"""Seamless painted ground surfaces for the tag city, sampled in map coordinates."""
from functools import lru_cache
from math import cos, pi, sin
from random import Random

from tag_footprints import SPAN

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

# Neutral reflectance of the painted detail sheet. The landscape wash supplies local colour.
MEADOW=(165,178,146)

# Name, base pigment, layout, grain source. Each source is a registered hand-painted ground tile.
PROFILES=[
 ('clover','#9cab79','clover',1),('wildflowers','#a5af83','flowers',1),('leaf-litter','#a69871','leaves',2),
 ('reed-bed','#859e80','reeds',2),('mossy-rock','#949d80','rocks',3),('fine-meadow','#a2b08a','grass',3),
 ('shell-bank','#c2b397','shells',4),('ochre-grit','#b3a183','grit',4),('river-pebbles','#aca794','pebbles',5),
 ('orchard-soil','#9e926e','furrows',4),('bark-mulch','#9c846a','chips',5),('lawn-stripes','#9eaf88','stripes',3),
 ('river-setts','#ada48b','setts',7),('running-brick','#b39378','brick',10),('basketweave','#ac9278','basket',10),
 ('fan-cobbles','#aea794','fans',8),('sandstone-flags','#b7aa91','flags',8),('basalt-hex','#929d93','hex',9),
 ('timber-walk','#ad9578','timber',10),('quay-sleepers','#a29378','sleepers',11),('terracotta-court','#bb9c84','terracotta',12),
 ('checker-court','#bab3a1','checker',12),('courtyard-mosaic','#abae99','mosaic',12),('radial-paving','#bab29e','radial',11),
 ('concrete-panels','#b6b7a9','concrete',13),('tactile-paving','#c2ad83','studs',13),('drain-grates','#949e93','grate',14),
 ('linear-inlay','#afb7ad','inlay',15),('terrazzo','#c1bbae','terrazzo',15),('jointed-slate','#9da8a0','slate',13),
]
def number(family,u,v):
    return 100+4*family+(u%2)+2*(v%2)

def field(u,v):
    return .54*sin(u*.137+v*.094)+.30*cos(v*.26-u*.09)+.16*sin(v*.21+u*.32)

def choose(u,v,era,near,core,streetside):
    bu,bv=u//SPAN,v//SPAN
    district=(bu*37+bv*71)%17
    f=field(u,v)
    if not core:
        pool=(3,6,8,4) if f<.25 else (0,5,1,6)
    elif streetside:
        pool=((18,12,15,16,19),(13,14,16,20,12),(24,25,26,27,29))[era]
        i=(district+(u//12 if v%SPAN in (2,3) else v//12))%len(pool)
        return number(pool[i],u,v)
    elif near:
        pool=((12,16,18,9,15),(13,14,20,21,22),(17,23,24,28,29))[era]
        return number(pool[(district+(u%SPAN)//8+2*((v%SPAN)//8))%len(pool)],u,v)
    else:
        pool=((2,10,9,7,4,0,5,1),(8,7,4,0,5,11,1,2),(4,8,3,5,11,0,1,5))[era]
    i=min(len(pool)-1,max(0,int((f+1)*.5*len(pool))))
    return number(pool[i],u,v)

def swatch(index):
    _,pigment,pattern,_=PROFILES[index]
    rng=Random(831+index)
    size=192
    base=np.array([int(pigment[k:k+2],16) for k in (1,3,5)])
    def shade(k):return tuple(int(v) for v in np.clip(base+k,0,255))
    im=Image.new('RGB',(size,size),shade(0));d=ImageDraw.Draw(im)
    # Two map cells repeat on either axis. Extend the drawing grid past all four seams.
    def repeats(spacing):
        return range(-spacing,size+spacing+1,spacing)
    def grid(w,h,offset=True,cut=False):
        for y in repeats(h):
            shift=w//2 if offset and (y//h)%2 else 0
            for x in repeats(w):
                x+=shift
                light=((x*7+y*19)%29)//3-4
                d.rectangle((x,y,x+w-1,y+h-1),fill=shade(light),outline=shade(-22))
                d.line((x+1,y+1,x+w-2,y+1),fill=shade(12))
                if cut:d.line((x+3,y+h-2,x+w-4,y+h-3),fill=shade(-5))
    scatter={'clover':330,'flowers':235,'leaves':210,'reeds':170,'rocks':160,'grass':450,'shells':190,
             'grit':800,'pebbles':350,'chips':310,'terrazzo':490}
    if pattern in scatter:
        for _ in range(scatter[pattern]):
            ox,oy=rng.randrange(size),rng.randrange(size);tone=rng.randrange(-28,22);r=rng.randrange(2,6)
            for x in (ox-size,ox,ox+size):
                for y in (oy-size,oy,oy+size):
                    if pattern=='clover':
                        for dx,dy in [(0,-2),(-2,1),(2,1)]:d.ellipse((x+dx,y+dy,x+dx+3,y+dy+3),fill=shade(tone-4))
                    elif pattern=='flowers':
                        d.line((x,y,x-1,y+5),fill=shade(-22))
                        c=('#e0c397','#b9aaad','#ddd6b5')[ox%3]
                        d.ellipse((x-2,y-1,x+2,y+1),fill=c);d.point((x,y),fill='#b59165')
                    elif pattern in ('grass','reeds'):
                        h=r*(3 if pattern=='reeds' else 1)
                        d.line((x-2,y+2,x,y-h,x+1,y),fill=shade(tone-3))
                        if pattern=='reeds':d.line((x,y-h,x,y-h-3),fill=shade(-32),width=2)
                    elif pattern in ('leaves','chips'):
                        d.polygon([(x-r,y+2),(x-1,y-2),(x+r,y-3),(x+2,y+1)],fill=shade(tone))
                    elif pattern in ('shells','pebbles','rocks'):
                        d.ellipse((x-r,y-r//2,x+r,y+r//2+1),fill=shade(tone+6),outline=shade(-17))
                        if pattern=='shells':d.line((x,y+2,x-r//2,y-1),fill=shade(-10))
                    elif pattern=='terrazzo':d.polygon([(x,y-2),(x+r,y),(x+1,y+2)],fill=shade(tone))
                    else:d.point((x,y),fill=shade(tone));d.point((x+1,y),fill=shade(tone))
    elif pattern in ('furrows','stripes'):
        dist=12 if pattern=='furrows' else 24
        for x in repeats(dist):
            d.rectangle((x,0,x+dist//2,size),fill=shade(-12 if pattern=='furrows' else -7))
            if pattern=='furrows':d.line((x+2,0,x+2,size),fill=shade(12),width=2)
    elif pattern in ('setts','brick','flags','terracotta','timber','sleepers','slate','concrete'):
        w,h={'setts':(12,8),'brick':(24,12),'flags':(48,32),'terracotta':(24,24),
             'timber':(64,8),'sleepers':(12,48),'slate':(32,12),'concrete':(64,48)}[pattern]
        grid(w,h,pattern not in ('concrete','terracotta'),pattern in ('slate','timber','sleepers'))
        if pattern in ('concrete','timber','sleepers'):
            for y in repeats(h):
                for x in repeats(w):d.ellipse((x+3,y+2,x+4,y+3),fill=shade(-31))
    elif pattern=='basket':
        for y in repeats(24):
            for x in repeats(24):
                d.rectangle((x,y,x+24,y+24),outline=shade(-18))
                for i in (8,16):
                    pts=(x+i,y,x+i,y+24) if ((x+y)//24)%2 else (x,y+i,x+24,y+i)
                    d.line(pts,fill=shade(-18))
    elif pattern in ('fans','radial'):
        spacing=32 if pattern=='fans' else 48
        for y in repeats(spacing):
            for x in repeats(spacing):
                if pattern=='fans':
                    for r in (8,16,24,32):d.arc((x-r,y-r,x+r,y+r),180,270,fill=shade(-24),width=2)
                else:
                    d.rectangle((x,y,x+spacing,y+spacing),outline=shade(-13))
                    for r in (8,17,23):d.ellipse((x+24-r,y+24-r,x+24+r,y+24+r),outline=shade(-20))
    elif pattern=='hex':
        for y in repeats(16):
            for x in repeats(24):
                a=x+(12 if y//16%2 else 0)
                d.polygon([(a,y-10),(a+12,y-6),(a+12,y+6),(a,y+10),(a-12,y+6),(a-12,y-6)],outline=shade(-23))
    elif pattern in ('checker','mosaic'):
        n=16 if pattern=='checker' else 12
        for y in repeats(n):
            for x in repeats(n):
                alternate=((x+y)//n)%2
                d.rectangle((x,y,x+n,y+n),fill=shade(8 if alternate else -10),outline=shade(-16))
                if pattern=='mosaic':d.polygon([(x+n//2,y+1),(x+n-1,y+n//2),(x+n//2,y+n-1),(x+1,y+n//2)],fill=shade(13))
    elif pattern in ('grate','inlay','studs'):
        grid(48,48,False)
        for y in repeats(12):
            for x in repeats(12):
                if pattern=='grate':d.rounded_rectangle((x+2,y+4,x+10,y+7),radius=1,fill=shade(-33))
                elif pattern=='studs':d.ellipse((x+3,y+3,x+8,y+8),fill=shade(13),outline=shade(-21))
                else:d.line((x,y,x+12,y+12),fill=shade(20),width=2)
    else:raise ValueError(pattern)
    return np.asarray(im)

@lru_cache(None)
def lane_mask(edges,radius=.205):
    # Distance is measured in the square ground plane. Adjacent diamonds then
    # meet at the same width and tangent, including on bends and at junctions.
    yy,xx=np.indices((64,128))
    u=(xx+.5-64)/128+(yy+.5-32)/64
    v=-(xx+.5-64)/128+(yy+.5-32)/64
    ports=[np.array(p) for i,p in enumerate(((.5,0),(0,.5),(-.5,0),(0,-.5))) if edges&(1<<i)]
    distance=np.full(u.shape,np.inf)
    def segment(a,b):
        delta=b-a
        t=np.clip(((u-a[0])*delta[0]+(v-a[1])*delta[1])/np.dot(delta,delta),0,1)
        np.minimum(distance,np.hypot(u-a[0]-t*delta[0],v-a[1]-t*delta[1]),out=distance)
    if len(ports)==2 and np.dot(*ports)==0:
        a,b=ports
        t=np.linspace(0,1,11)[:,None]
        curve=.64*((1-t)**2*a+t**2*b)
        for start,end in zip([a,*curve],[*curve,b]):segment(start,end)
    else:
        for port in ports:segment(port,np.zeros(2))
    coverage=np.clip((radius-distance)/.038,0,1)
    return Image.fromarray(np.uint8(255*coverage))

class Surfaces:
    def __init__(self,images):
        self.images=images
    def footpath(self,ground,code):
        era,edges=divmod(code,16)
        paving=self.tile(100+4*(7,13,29)[era]+(ground-16)%4)
        return Image.composite(paving,self.painted(ground),lane_mask(edges))

    @lru_cache(None)
    def painted(self,n):
        # The generated material contributes small brush marks; the original swatch
        # supplies the engraved pattern. Both share the landscape's continuous pigment.
        family,local=divmod(n-16,27);motif,condition=divmod(local,3)
        profiles=((8,8,7,6,10,7,7,4,8),(2,10,4,3,2,9,10,4,5),
                  (5,1,0,11,3,0,1,5,4),(7,7,8,13,8,24,24,29,17),
                  (14,12,16,22,28,0,18,15,17))
        under=self.tile(100+4*profiles[family][motif]+condition)
        raw=np.asarray(self.images[f'G{n:03}'],dtype=float)
        base=np.asarray(under,dtype=float)
        yy,xx=np.indices((64,128))
        edge=1-abs((xx+.5-64)/64)-abs((yy+.5-32)/32)
        weights=np.clip(edge/.18,0,1)*raw[:,:,3]/255
        paper=np.median(base[edge>.18,:3],axis=0)
        blurred=self.images[f'G{n:03}'].convert('RGB').filter(ImageFilter.GaussianBlur(2.2))
        ink=np.clip(raw[:,:,:3]-np.asarray(blurred),-38,38)
        pigment=((174,170,151) if family==4 else (161,173,145) if family==1 else MEADOW)
        rgb=np.array(pigment)+.88*(base[:,:,:3]-paper)+(.29*weights)[:,:,None]*ink
        return Image.fromarray(np.dstack((np.clip(rgb,0,255),base[:,:,3])).astype('uint8'))

    @lru_cache(None)
    def tile(self,n):
        index,phase=divmod(n-100,4)
        painted=self.images['G%03d'%PROFILES[index][3]]
        yy,xx=np.indices((64,128));u=(xx+.5-64)/128+(yy+.5-32)/64+.5;v=-(xx+.5-64)/128+(yy+.5-32)/64+.5
        a=((u+(phase%2))*96).astype(int)%192;b=((v+(phase//2))*96).astype(int)%192
        rgb=pattern_pixels(index)[b,a].astype(float)
        grain=np.asarray(painted.convert('L').resize((128,64)),dtype=float)
        diamond=(u>=0)&(u<1)&(v>=0)&(v<1)
        rgb+=np.clip((grain-np.median(grain[diamond]))*.23,-12,12)[:,:,None]
        return Image.fromarray(np.dstack((np.clip(rgb,0,255).astype('uint8'),255*diamond)).astype('uint8'))

pattern_pixels=lru_cache(None)(swatch)

