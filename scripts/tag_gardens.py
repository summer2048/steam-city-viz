"""Compose street furniture in small groups tied to curbs, shorelines, groves and pavilion doors."""
from collections import deque
from math import sin, cos

from tag_footprints import SPAN
from tag_projection import project

DIRECTIONS=((1,0),(0,1),(-1,0),(0,-1))

class Gardens:
    def __init__(self,land,core,occupied,paths,z,sprites,facades,rng,year_step):
        self.land=land;self.occupied=occupied;self.paths=paths;self.z=z;self.sprites=sprites
        self.facades=facades;self.rng=rng;self.year_step=year_step;self.used=set();self.members={};self.scenes=[]
        self.road={p for p in core if min(p[0]%SPAN,p[1]%SPAN)<2}
        coast={p for p in land if any((p[0]+a,p[1]+b) not in land for a,b in DIRECTIONS)}
        self.fixed=occupied|self.road|paths
        self.shore=self.distance(coast,6);self.curb=self.distance(self.road,4)
        self.door=self.distance(paths,4)
    def distance(self,seeds,limit):
        distances={p:0 for p in seeds};queue=deque(seeds)
        while queue:
            u,v=queue.popleft();d=distances[u,v]+1
            if d>limit:continue
            for a,b in DIRECTIONS:
                p=(u+a,v+b)
                if p in self.land and p not in distances:distances[p]=d;queue.append(p)
        return distances
    def compose(self,p,kind,region,idx):
        u,v=p;rng=self.rng;age=max(0,min(2,int(((52-project(u,v)[1]/self.year_step)-19)/67*3)))
        tree=rng.choice(((1,2,4),(2,4,5),(3,5,6))[age]);lamp=rng.choice(((9,10),(10,11),(12,13))[age])
        if kind=='waterfront':
            parts=[(14+age,0,0),(35,2,1),(26,-2,1),(35,2,-1),(7,-1,2)]
        elif kind=='avenue':
            parts=[(lamp,0,0),(tree,2,0),(17+min(1,age),-1,0),(7,2,1)]
            if rng.random()<.42:parts.pop(2)
        elif kind=='court':
            parts=[(rng.choice((22,23,24,25)),0,0),(8,1,1),(rng.choice((19,20,21,34)),-1,1),(tree,1,-2),(7,-2,0)]
        else:
            parts=[(tree,0,0),(tree,2,1),(rng.choice((tree,1,4)),-1,2),(7,-1,0),
                   (rng.choice((29,30)),1,1),(7,1,-2)]
        swap=rng.randrange(2);sgn=rng.choice((-1,1))
        if kind=='avenue':
            swap=int(self.curb.get((u+1,v),99)!=self.curb.get((u-1,v),99))
        group=len(self.scenes);items=[]
        for n,di,dj in parts:
            a,b=(dj,di) if swap else (di,dj)
            # Keep the centre near its landmark. Companions have a small range for furniture collisions.
            offsets=[(0,0),*DIRECTIONS,(-1,-1),(1,1),(-1,1),(1,-1)]
            for ox,oy in offsets:
                x,y=u+sgn*a+ox,v+b+oy;at=(x,y);sid=f'D{n:03}'
                if at not in region or at in self.used or at in self.paths:continue
                if kind=='waterfront' and self.shore.get(at,100)>5:continue
                if n in (9,10,11,12,13) and not (1<=self.curb.get(at,99)<=2):continue
                if kind=='court' and self.door.get(at,99)>4:continue
                cells={(x+i,y+j) for i,j in self.sprites[sid]['contactCells']}
                if not cells<=region or not cells.isdisjoint(self.fixed) or not cells.isdisjoint(self.used):continue
                if not self.facades.accept(sid,x,y,self.z[at]):continue
                self.used.update(cells);self.members[at]=group;items.append((sid,x,y,self.z[at],idx));break
        if items:self.scenes.append([kind,u,v])
        return items

    def block(self,bu,bv,idx):
        region={(u,v) for u in range(bu*SPAN+2,(bu+1)*SPAN) for v in range(bv*SPAN+2,(bv+1)*SPAN)
                if (u,v) in self.land}
        seeds=[]
        for u,v in sorted(region-self.occupied-self.paths):
            p=u,v;rd=self.curb.get(p,99);corner=self.door.get(p,99)
            if self.shore.get(p,99)<=4:kind='waterfront';priority=1.8
            elif rd in (1,2) and (u if u%SPAN not in (2,3,SPAN-2,SPAN-1) else v)%6 in (0,1):
                kind='avenue';priority=1.7
            elif corner<=3 and (u+2*v)%5==0:kind='court';priority=1.3
            else:kind='grove';priority=1.05+.35*sin(u*.36+v*.26)+.2*cos(v*.53)
            seeds.append((-(priority+self.rng.random()*.8),u,v,kind))
        items=[];anchors=[]
        for gap in (5,3,1):
            for _,u,v,kind in sorted(seeds):
                if any((u-x)**2+(v-y)**2<gap*gap for x,y in anchors):continue
                new=self.compose((u,v),kind,region,idx)
                if new:items.extend(new);anchors.append((u,v))
        return items

    def parks(self,blocks):
        region={p for p in self.land-self.road if (p[0]//SPAN,p[1]//SPAN) not in blocks}
        coast=sorted(p for p in region if self.shore.get(p,99)<=3);self.rng.shuffle(coast)
        anchors=set();items=[]
        def close(p,r):return any((p[0]+a,p[1]+b) in anchors for a in range(-r,r+1) for b in range(-r,r+1) if a*a+b*b<r*r)
        for p in coast:
            if close(p,9):continue
            group=self.compose(p,'waterfront',region,-1)
            if group:items.extend(group);anchors.add(p)
        for p in sorted(region):
            if self.rng.random()>.033 or close(p,5):continue
            group=self.compose(p,'grove',region,-1)
            if group:items.extend(group);anchors.add(p)
        return items

