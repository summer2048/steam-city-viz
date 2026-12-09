"""Ground contacts and building-only clearances inferred from the lower alpha silhouette."""
from collections import defaultdict
from pathlib import Path
from math import ceil, sin, cos
from random import Random
from tag_projection import project
from functools import lru_cache
from PIL import Image, ImageFilter
import json
import numpy as np

BASE_SPAN=22
SPAN=30
SITES=Path(__file__).with_name('tag-site-baseline.json')


def measure(sid, image, anchor, original):
    original=[tuple(p) for p in original]
    if sid[0]=='G':return {}
    if sid[0]=='D':
        return dict(contactCells=[list(p) for p in (original or [(0,0)])])
    ax,ay=anchor
    solid=np.asarray(image.getchannel('A'))>=135
    xs=np.where(solid.any(axis=0))[0]
    bottom=solid.shape[0]-1-np.argmax(solid[::-1,xs],axis=0)
    dx=xs-ax; dy=bottom-ay
    # Trace the lower envelope. An elevated eave tapers away above this ground-contact wedge.
    ground=dx[(dy>=-abs(dx)*.50-16)&(dy<=58)]
    if len(ground)<8:ground=dx[bottom>=np.percentile(bottom,45)]
    left,right=np.percentile(ground,[1,99])
    nu=max(1,ceil(-left/64-.02));nv=max(1,ceil(right/64-.02))
    xs0=[p[0] for p in original];ys0=[p[1] for p in original]
    # Retain the planned base and enlarge either ground axis when the painted base extends past it.
    nu=max(nu,max(xs0)-min(xs0)+1);nv=max(nv,max(ys0)-min(ys0)+1)
    contact={(u,v) for u in range(1-nu,1) for v in range(1-nv,1)}
    contact.update(original)
    # An apron surrounds the solid foundation. A tall rear facade keeps an additional cell behind it.
    tall=ay>420
    clearance={(u+i,v+j) for u,v in contact for i in (-1,0) for j in (-1,0)}
    if tall:clearance.update((u-2,v-2) for u,v in contact)
    return dict(contactCells=[list(p) for p in sorted(contact)],buildingCells=[list(p) for p in sorted(clearance)],
                contactSpan=[nu,nv],measuredBaseWidth=round(right-left),contactMethod='lower-alpha-envelope+registered-base')


def apron_for(sprite):
    return sprite.get('buildingCells',[(-1,-1),(-1,0),(0,-1),(0,0)])


def arrange(tags,sprites,images,x_step,y_step):
    baseline=json.loads(SITES.read_text(encoding='utf8'))
    assert baseline['span']==BASE_SPAN
    blocks=defaultdict(list)
    for t in tags:
        u,v=baseline['sites'][t['id']];blocks[u//BASE_SPAN,v//BASE_SPAN].append(t)
        t.update(previousCell=[u,v],origin=[round((t['rate']-16)*x_step,3),round((52-t['recent'])*y_step,3)])
    historic=np.array([t['previousCell'] for t in tags])
    d2=((historic[:,None]-historic[None,:])**2).sum(axis=2)
    weights=np.exp(-d2/50)
    peak={t['id']:(weights[i]@historic/weights[i].sum(),weights[i].sum()) for i,t in enumerate(tags)}
    silhouettes=Silhouettes(sprites,images)
    occupied=set()
    for (bu,bv),members in sorted(blocks.items()):
        assert len(members)<=16
        rng=Random((bu+30)*5297+(bv+42)*337);choices={}
        for tag in members:
            sid=tag['id'];apron=apron_for(sprites.get(sid,{}))
            u,v=tag['previousCell']
            # The historic survey positions give short terraces, recessed entrances and open courts.
            # Grow around the existing street intersections, with gaps for parks between terraces.
            ru,rv=u%BASE_SPAN,v%BASE_SPAN
            centre,intensity=peak[sid]
            edge_u=(centre[0]-bu*BASE_SPAN)*SPAN/BASE_SPAN
            edge_v=(centre[1]-bv*BASE_SPAN)*SPAN/BASE_SPAN
            strength=min(.88,max(.12,(intensity-1)/6.7))
            target_u=(1-strength)*(2+ru*(SPAN-3)/BASE_SPAN)+strength*edge_u+1.5*sin(v*.44+bu)
            target_v=(1-strength)*(2+rv*(SPAN-3)/BASE_SPAN)+strength*edge_v+1.5*cos(u*.37+bv)
            sites=[]
            for i in range(2-min(a for a,b in apron),SPAN-max(a for a,b in apron)):
                for j in range(2-min(b for a,b in apron),SPAN-max(b for a,b in apron)):
                    a,b=bu*SPAN+i,bv*SPAN+j
                    bits=sum(1<<((j+dv)*SPAN+i+du) for du,dv in apron)
                    dx,dy=i-target_u,j-target_v
                    cost=dx*dx+dy*dy+.15*(dx+dy)**2
                    box=silhouettes.box(sid,a,b,60,True) if sid in images else None
                    sites.append((cost,bits,a,b,box))
            choices[sid]=sorted(sites,key=lambda s:s[0])
        centres=[(2+(i+.65)*(SPAN-2)/4,2+(j+.65)*(SPAN-2)/4) for j in range(4) for i in range(4)]
        by_band=sorted(members,key=lambda t:(t['previousCell'][1],t['previousCell'][0]))
        alternate={}
        for i in range(0,len(by_band),4):
            for j,t in enumerate(sorted(by_band[i:i+4],key=lambda t:t['previousCell'][0])):
                x,y=centres[i+j]
                alternate[t['id']]=sorted(choices[t['id']],key=lambda s:.18*s[0]+(s[2]-bu*SPAN-x)**2+(s[3]-bv*SPAN-y)**2)
        areas={sid:int(silhouettes.mask(sid,True).sum()) for sid in choices if sid in images}
        historical=historic[[tags.index(t) for t in members]]
        historic_peak=np.exp(-((historical[:,None]-historical[None,:])**2).sum(axis=2)/50).sum(axis=1).max()
        target_peak=2.45+.80*(historic_peak-2.45)
        best=None;placed=0
        for attempt in range(260):
            plan={};bits=0;boxes=[];score=0.
            order=sorted(members,key=lambda t:-(len(apron_for(sprites.get(t['id'],{})))+rng.random()*28))
            for t in order:
                sid=t['id'];options=[]
                for cost,mask,a,b,box in (alternate[sid] if attempt%2 and len(members)>=14 else choices[sid]):
                    if mask&bits:continue
                    overlap=0.
                    if box:
                        for other,other_box in boxes:
                            overlap=max(overlap,intersection(box,other_box)/min(areas[sid],areas[other]))
                        if overlap>(.12 if attempt<70 else .29):continue
                    edge=min(a%SPAN-2,b%SPAN-2,SPAN-1-a%SPAN,SPAN-1-b%SPAN)
                    packing=(edge*8 if attempt%3==1 else 0)
                    options.append((cost+rng.random()*(15 if attempt else 0)+packing+overlap*230,cost+overlap*230,mask,a,b,box))
                    if len(options)>=(2 if attempt%2 else 6):break
                if not options:break
                _,cost,mask,a,b,box=min(options,key=lambda p:p[0]);bits|=mask;score+=cost
                plan[sid]=[a,b]
                if box:boxes.append((sid,box))
            placed=max(placed,len(plan))
            if len(plan)==len(members):
                positions=np.array(list(plan.values()))
                peak_count=np.exp(-((positions[:,None]-positions[None,:])**2).sum(axis=2)/50).sum(axis=1).max()
                cost=score+300*(peak_count-target_peak)**2
                if best is None or cost<best[0]:best=cost,plan
            if best and attempt>=(55 if historic_peak>5 else 6):break
        if not best:raise ValueError(f'No feasible courtyard arrangement in {(bu,bv)}: {placed}/{len(members)}')
        for t in members:
            sid=t['id'];a,b=best[1][sid];t['cell']=[a,b]
            occupied.update((a+i,b+j) for i,j in sprites.get(sid,{}).get('contactCells',[[0,0]]))
    return occupied,dict(blocks)


class Silhouettes:
    """Quarter-scale alpha images in the same projected coordinate system as the browser."""
    def __init__(self,sprites,images):
        self.sprites,self.images=sprites,images

    @lru_cache(None)
    def mask(self,sid,padded):
        im=self.images[sid].getchannel('A')
        im=im.resize(tuple(max(1,round(i*.25)) for i in im.size),Image.Resampling.LANCZOS)
        if padded:im=im.filter(ImageFilter.MaxFilter(5))
        return np.asarray(im)>=96

    def box(self,sid,u,v,h,padded=False):
        ax,ay=self.sprites[sid]['anchor'];mask=self.mask(sid,padded)
        px,py=project(u,v);x=round((px-ax)*.25);y=round((py-h-ay)*.25)
        return x,y,x+mask.shape[1],y+mask.shape[0],mask


def intersection(first,second):
    x,y,right,bottom,m=first;a,b,end,low,n=second
    left,top=max(x,a),max(y,b);right,bottom=min(right,end),min(bottom,low)
    if right<=left or bottom<=top:return 0
    return int(np.count_nonzero(m[top-y:bottom-y,left-x:right-x]&n[top-b:bottom-b,left-a:right-a]))


def separate_roofs(blocks,sprites,images,z):
    silhouettes=Silhouettes(sprites,images)
    tags={t['id']:t for group in blocks.values() for t in group if t['id'] in sprites}
    boxes={sid:silhouettes.box(sid,*t['cell'],z[tuple(t['cell'])],True) for sid,t in tags.items()}
    def collision(sid,box):
        return sum(intersection(box,b) for other,b in boxes.items() if other!=sid)
    areas={sid:int(box[4].sum()) for sid,box in boxes.items()}
    all_tags={t['id']:t for group in blocks.values() for t in group}
    def apron(sid,a,b):return {(a+i,b+j) for i,j in apron_for(sprites.get(sid,{}))}
    reservations={sid:apron(sid,*t['cell']) for sid,t in all_tags.items()}
    taken=set().union(*reservations.values())
    changed=False
    for _ in range(12):
        conflicts=sorted(((max(0,intersection(boxes[sid],boxes[other])-int(.04*min(areas[sid],areas[other]))),sid,other)
                    for i,sid in enumerate(boxes) for other in list(boxes)[:i]),reverse=True)
        if not conflicts or not conflicts[0][0]:break
        moved=False
        for overlap,first,second in conflicts:
            if not overlap or not intersection(boxes[first],boxes[second]):continue
            choices=[]
            for sid in (first,second):
                u,v=tags[sid]['cell'];prior=collision(sid,boxes[sid]);occupied=taken-reservations[sid]
                for a in range(u-5,u+6):
                    for b in range(v-5,v+6):
                        reserve=apron(sid,a,b)
                        if reserve&occupied or any(i//SPAN!=u//SPAN or j//SPAN!=v//SPAN or min(i%SPAN,j%SPAN)<2 for i,j in reserve):continue
                        box=silhouettes.box(sid,a,b,z[a,b],True)
                        gain=prior-collision(sid,box)
                        if gain>0:choices.append((-gain,abs(a-u)+abs(b-v),sid,a,b))
            if choices:
                _,_,sid,a,b=min(choices);t=tags[sid];t['cell']=[a,b]
                taken-=reservations[sid];reservations[sid]=apron(sid,a,b);taken.update(reservations[sid])
                boxes[sid]=silhouettes.box(sid,a,b,z[a,b],True);moved=changed=True
        if not moved:break
    return changed


def tune_density(tags,sprites,images,z):
    """Recover the requested peak on the ground plan, allowing a little eave overlap along shop fronts."""
    reference=json.loads(SITES.with_name('tag-density-reference.json').read_text(encoding='utf8'))
    sigma=reference['radius'];denom=2*sigma*sigma
    target=reference['open']+(7.75-3)/6*(reference['historic']-reference['open'])
    xy=np.array([t['cell'] for t in tags]);initial=xy.copy()
    ids=[t['id'] for t in tags];outlines=Silhouettes(sprites,images)
    def box(i,a,b):return outlines.box(ids[i],a,b,z[a,b],False)
    boxes=[box(i,*p) for i,p in enumerate(xy)]
    area=np.array([s[4].sum() for s in boxes])
    offsets=[apron_for(sprites[sid]) for sid in ids]
    def apron(i,a,b):return {(a+du,b+dv) for du,dv in offsets[i]}
    reserved=[apron(i,*p) for i,p in enumerate(xy)];taken=set.union(*reserved)
    for _ in range(55):
        weight=np.exp(-((xy[:,None]-xy[None,:])**2).sum(2)/denom)
        density=weight.sum(1);centre=xy[density.argmax()];peak=density.max()
        if abs(peak-target)<.105:break
        best=None
        for i in np.flatnonzero(((xy-centre)**2).sum(1)<18**2):
            u,v=xy[i];others=taken-reserved[i]
            for du in range(-3,4):
                for dv in range(-3,4):
                    a,b=int(u+du),int(v+dv)
                    if not (0<abs(du)+abs(dv)<=4) or max(abs(a-initial[i,0]),abs(b-initial[i,1]))>7:continue
                    cells=apron(i,a,b)
                    if cells&others or any(x//SPAN!=u//SPAN or y//SPAN!=v//SPAN or min(x%SPAN,y%SPAN)<2 for x,y in cells):continue
                    new=np.exp(-((xy-[a,b])**2).sum(1)/denom);new[i]=1
                    values=density-weight[i]+new;values[i]=new.sum()
                    gain=abs(peak-target)-abs(values.max()-target)
                    if gain<=.002:continue
                    candidate=box(i,a,b)
                    overlaps=[intersection(candidate,bx) if j!=i else 0 for j,bx in enumerate(boxes)]
                    if sum(overlaps)>.085*area[i] or np.any(np.array(overlaps)>.085*area):continue
                    score=gain/(1+.13*(abs(du)+abs(dv)))
                    if best is None or score>best[0]:best=score,i,a,b,cells,candidate
        if not best:break
        _,i,a,b,cells,bx=best;taken-=reserved[i];taken.update(cells);reserved[i]=cells;boxes[i]=bx
        xy[i]=[a,b];tags[i]['cell']=[a,b]
    peak=float(np.exp(-((xy[:,None]-xy[None,:])**2).sum(2)/denom).sum(1).max())
    return dict(radius=sigma,peak=round(peak,4),calibrated=round(3+6*(peak-reference['open'])/(reference['historic']-reference['open']),2))


class FacadeBudget:
    """Keep the cumulative painted area hidden by foreground props below a per-building budget."""
    def __init__(self,blocks,sprites,images,z):
        self.outlines=Silhouettes(sprites,images);self.bins=defaultdict(list);self.sprites=sprites
        for group in blocks.values():
            for t in group:
                sid=t['id']
                if sid not in sprites:continue
                u,v=t['cell'];box=self.outlines.box(sid,u,v,z[u,v]);limit=int(box[4].sum()*.185)
                x,depth=project(u,v);entry=[(depth,x),box,limit]
                for key in self.keys(box):self.bins[key].append(entry)

    @staticmethod
    def keys(box):
        x,y,r,b,_=box
        return ((i,j) for i in range(x//128,(r-1)//128+1) for j in range(y//128,(b-1)//128+1))

    def accept(self,sid,u,v,h):
        if not self.sprites[sid]['cells']:return True
        box=self.outlines.box(sid,u,v,h);seen=set();costs=[]
        for key in self.keys(box):
            for entry in self.bins[key]:
                k=id(entry)
                px,depth=project(u,v)
                if k in seen or (depth,px)<entry[0]:continue
                seen.add(k);overlap=intersection(box,entry[1])
                if overlap>entry[2]:return False
                if overlap:costs.append((entry,overlap))
        for entry,cost in costs:entry[2]-=cost
        return True

