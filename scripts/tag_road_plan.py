"""Choose the connected through streets and local lanes on the surveyed block boundaries."""
from collections import Counter, defaultdict
from math import hypot, sin


class StreetPlan(dict):
    """Street widths by traversable cell, plus the geometry of rounded rural bends."""
    def __init__(self):
        super().__init__()
        self.curves={}
        self.shapes=[]
        self.guides={}


def round_bends(roads,adj,blocks,sprites,levels,span):
    reserve={(tag['cell'][0]+i,tag['cell'][1]+j) for group in blocks.values() for tag in group
             for i,j in sprites[tag['id']]['buildingCells']}
    indices={}
    for (a,b),arms in sorted(adj.items()):
        if len(arms)!=2:continue
        origins=sorted((i-a,j-b) for i,j in arms)
        su,sv=map(sum,zip(*origins))
        if not su or not sv:continue
        u,v=a*span,b*span
        if any(roads.get((u+3*i,v+3*j))!=1 for i,j in origins):continue
        for radius in (9,7,5,3):
            patch={}
            for i in range(-1,radius+1):
                for j in range(-1,radius+1):
                    p=u+su*i,v+sv*j
                    dx,dy=radius-i,radius-j
                    distance=hypot(dx,dy)-radius
                    if abs(distance)<=1.16:patch[p]=(dx,dy,su,sv,radius,distance)
            if any(p in reserve or p not in levels or roads.get(p,0)>1 for p in patch):continue
            for t in range(radius+1):
                roads.pop((u+t*su,v),None);roads.pop((u,v+t*sv),None)
            for p,(dx,dy,su,sv,r,distance) in patch.items():
                geometry=(dx,dy,su,sv,r)
                if geometry not in indices:
                    roads.shapes.append(geometry);indices[geometry]=len(roads.shapes)
                roads.curves[p]=indices[geometry]
                if abs(distance)<=.71:
                    roads[p]=1
                    # The route graph follows adjacent cells. Draw its line down the curved pavement.
                    inward=.8*distance/(r+distance)
                    roads.guides[p]=(round(su*dx*inward,4),round(sv*dy*inward,4))
            break


def street_plan(blocks, core, levels, span, sprites):
    nodes={(u//span,v//span) for u,v in core if u%span==0 and v%span==0}
    edges={};adj=defaultdict(set);fronts=Counter()
    for a,b in sorted(nodes):
        for du,dv in ((1,0),(0,1)):
            start=(a,b);end=(a+du,b+dv)
            if end not in nodes:continue
            line=[(a*span+i*du,b*span+i*dv) for i in range(span+1)]
            if any(p not in core for p in line):continue
            parcels=[p for p in (start,(a-dv,b-du)) if p in blocks]
            demand=sum(len(blocks[p]) for p in parcels)
            grade=sum(abs(levels[q]-levels[p]) for p,q in zip(line,line[1:]))/span
            # Preserve continuous avenues and their lowland bridge approaches.
            trunk=(du and b in (-3,0)) or (dv and a in (-3,1))
            frontage=sum(1 for p in parcels for tag in blocks[p]
                         if abs((tag['cell'][1]-b*span) if du else (tag['cell'][0]-a*span))<=7)
            score=2.5*frontage+.38*demand-2.1*grade+2*sin(a*4+b*1.7+du)
            edges[start,end]=(bool(trunk),score,parcels,demand)
            adj[start].add(end);adj[end].add(start);fronts.update(parcels)

    def has_detour(start,end):
        seen={start};stack=[start]
        while stack:
            n=stack.pop()
            for other in adj[n]-seen:
                if n==start and other==end:continue
                if other==end:return True
                seen.add(other);stack.append(other)
        return False

    retained=set(edges)
    for edge,(trunk,score,parcels,demand) in sorted(edges.items(),key=lambda item:(item[1][0],item[1][1],item[0])):
        if len(retained)<=.72*len(edges):break
        start,end=edge
        if trunk or min(len(adj[start]),len(adj[end]))<=1:continue
        if any(fronts[p]<=(3 if len(blocks[p])>=10 else 2) for p in parcels):continue
        if not has_detour(start,end):continue
        adj[start].remove(end);adj[end].remove(start)
        fronts.subtract(parcels);retained.remove(edge)

    roads=StreetPlan()
    for (a,b),(c,d) in sorted(retained):
        du,dv=c-a,d-b
        trunk,score,_,demand=edges[(a,b),(c,d)]
        width=2 if trunk or (demand>=17 and score>7) else 1
        for i in range(span+width):
            for j in range(width):
                p=a*span+i*du+j*dv,b*span+i*dv+j*du
                if p in core:roads[p]=max(roads.get(p,0),width)
    round_bends(roads,adj,blocks,sprites,levels,span)
    return roads

