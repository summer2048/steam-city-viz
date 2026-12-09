"""Compose street furniture in small groups tied to curbs, shorelines, groves and pavilion doors."""
from collections import Counter, deque
from math import sin, cos

from tag_footprints import SPAN
from tag_projection import project

DIRECTIONS=((1,0),(0,1),(-1,0),(0,-1))

class Gardens:
    def __init__(self,land,roads,occupied,paths,z,sprites,facades,rng,year_step):
        self.land=land;self.occupied=occupied;self.paths=paths;self.z=z;self.sprites=sprites
        self.facades=facades;self.rng=rng;self.year_step=year_step;self.used=set();self.members={};self.scenes=[]
        self.road=set(roads)
        coast={p for p in land if any((p[0]+a,p[1]+b) not in land for a,b in DIRECTIONS)}
        self.fixed=occupied|self.road|paths
        self.shore=self.distance(coast,6);self.curb=self.distance(self.road,4)
        self.door=self.distance(paths,4)
        self.proposed=Counter();self.dense_blocks=set()
    def distance(self,seeds,limit):
        distances={p:0 for p in seeds};queue=deque(seeds)
        while queue:
            u,v=queue.popleft();d=distances[u,v]+1
            if d>limit:continue
            for a,b in DIRECTIONS:
                p=(u+a,v+b)
                if p in self.land and p not in distances:distances[p]=d;queue.append(p)
        return distances
    def setting(self,p,kind):
        u,v=p;z=self.z[p];ridge=z>72
        if kind=='waterfront':
            # A run of shore hosts either a working pier, a lakeside walk or reeds.
            return (36,71,246)[(u//14+2*(v//14))%3]
        if kind=='avenue':
            if ridge and (u//10+v//12)%3==0:return 281
            return 211 if (u//13-v//11)%3==0 else 176
        if kind=='court':return (316,211,141)[(u//9-v//10)%3]
        if ridge:return (106,281,106,141)[(u//10+v//12)%4]
        return (141,316,141,106)[(u//10-v//13)%4]

    def ensemble(self,p,kind,tree):
        start=self.setting(p,kind);u,v=p
        # Rotating companion sets keep neighbouring furniture in related small scenes.
        motifs=((0,1,2,5),(3,4,6,1),(5,2,4,0),(6,3,1,5))
        theme=motifs[self.rng.randrange(len(motifs))]
        year=52-project(u,v)[1]/self.year_step
        era=max(0,min(4,round((year-24)/13)))
        variants=[]
        for motif in theme:
            base=start+5*motif
            choice=min(range(5),key=lambda k:
                .44*abs(k-era)+.24*min(8,self.proposed[base+k])+
                self.rng.random()*.55)
            variants.append(base+choice)
        a,b,c,d=variants
        return [(a,0,0),(b,2,0),(c,-1,2),(d,2,-1),(tree if kind=='grove' else 7,1,1)]

    def compose(self,p,kind,region,idx):
        u,v=p;rng=self.rng;age=max(0,min(2,int(((52-project(u,v)[1]/self.year_step)-19)/67*3)))
        tree=rng.choice(((1,2,4),(2,4,5),(3,5,6))[age]);lamp=rng.choice(((9,10),(10,11),(12,13))[age])
        if idx in self.dense_blocks and kind in ('avenue','grove') and (u+2*v)%3!=0:
            tree=(4,4,5)[age]
        if rng.random()<(.82 if kind!='grove' else .66):
            parts=self.ensemble(p,kind,tree)
            if idx in self.dense_blocks:
                if kind=='avenue' and (u+v)%3!=0:parts[-1]=(tree,2,1)
                if kind=='grove' and (u-v)%3!=0:parts[2]=(tree,-1,2)
        elif kind=='waterfront':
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
                if (n in (9,10,11,12,13) or 176<=n<=185) and not (1<=self.curb.get(at,99)<=2):continue
                if kind=='court' and self.door.get(at,99)>4:continue
                cells={(x+i,y+j) for i,j in self.sprites[sid]['contactCells']}
                if not cells<=region or not cells.isdisjoint(self.fixed) or not cells.isdisjoint(self.used):continue
                if not self.facades.accept(sid,x,y,self.z[at]):continue
                self.proposed[n]+=1
                self.used.update(cells);self.members[at]=group;items.append((sid,x,y,self.z[at],idx));break
        if items:self.scenes.append([kind,u,v])
        return items

    def complete_styles(self,selected):
        # Area budgeting may cut the last example of a finish out of a block.
        # Refit a duplicate of the same object at the closest matching release era.
        counts=Counter(row[0] for row in selected)
        for number in range(36,351):
            sid=f'D{number:03}'
            if counts[sid]:continue
            motif,era=divmod(number-36,5)
            options=[]
            for i,(old,u,v,h,idx) in enumerate(selected):
                if (int(old[1:])-36)//5!=motif or counts[old]<2:continue
                if self.sprites[old]['contactCells']!=self.sprites[sid]['contactCells']:continue
                local_year=52-project(u,v)[1]/self.year_step
                options.append((abs(local_year-(24+13*era)),i))
            for _,i in sorted(options):
                old,u,v,h,idx=selected[i]
                if not self.facades.accept(sid,u,v,h):continue
                selected[i]=(sid,u,v,h,idx);counts[old]-=1;counts[sid]+=1
                break

    def block(self,bu,bv,idx,dense):
        if dense:self.dense_blocks.add(idx)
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

