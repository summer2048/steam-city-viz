"""Connect each pavilion to a reachable curb across the unoccupied ground in its block."""
from collections import defaultdict, deque
from functools import lru_cache

STEPS=((1,0),(0,1),(-1,0),(0,-1))

def footways(tags,sprites,land,roads,gates,occupied,height,span):
    blocks=defaultdict(list)
    for tag in tags:
        u,v=tag['cell']
        blocks[u//span,v//span].append(tag)
    entries={}
    for (bu,bv),group in blocks.items():
        u0,v0=bu*span,bv*span
        local={(u,v) for u in range(u0,u0+span+2) for v in range(v0,v0+span+2)}
        free=(local&land)-roads-occupied
        distance={p:0 for p in local&gates}
        queue=deque(distance)
        while queue:
            p=queue.popleft()
            for du,dv in STEPS:
                q=p[0]+du,p[1]+dv
                if q in free and q not in distance:
                    distance[q]=distance[p]+1
                    queue.append(q)

        shared=set()
        for tag in sorted(group,key=lambda t:(-t['count'],t['id'])):
            # Every step approaches the curb. Among equally short walks prefer fewer
            # turns, a gentle grade and an already paved branch, in that order.
            @lru_cache(None)
            def toward_curb(p,heading):
                if distance[p]==0:return 0,None
                options=[]
                for direction,(du,dv) in enumerate(STEPS):
                    q=p[0]+du,p[1]+dv
                    if distance.get(q)!=distance[p]-1:continue
                    cost=toward_curb(q,direction)[0]+(heading!=direction)
                    cost+=.012*min(12,abs(height[p]-height[q]))
                    if (p,q) in shared:cost-=.09
                    options.append((cost,q))
                return min(options)

            a,b=tag['cell'];doors=[]
            for i,j in sprites[tag['id']]['contactCells']:
                wall=a+i,b+j
                for heading,(du,dv) in enumerate(STEPS):
                    q=wall[0]+du,wall[1]+dv
                    if q not in distance:continue
                    cost=toward_curb(q,heading)[0]
                    # At similar distances prefer a visible facade near the sprite anchor.
                    doors.append((distance[q]+.35*cost+.22*(abs(i)+abs(j))+.95*(du+dv<0),wall,q,heading))
            if not doors:raise ValueError('No street access for '+tag['id'])
            _,wall,p,heading=min(doors)
            path=[p]
            while distance[p]:
                _,q=toward_curb(p,heading)
                heading=STEPS.index((q[0]-p[0],q[1]-p[1]))
                path.append(q);p=q
            shared.update(zip(path,path[1:]))
            entries[tag['id']]=(wall,path)
            toward_curb.cache_clear()
    return entries

def footway_edges(entrances):
    """Four edge bits per open cell. On street tiles they mark the curb openings."""
    edges=defaultdict(int)
    for wall,path in entrances.values():
        for p,q in zip([wall]+path,path):
            direction=STEPS.index((q[0]-p[0],q[1]-p[1]))
            if p!=wall:edges[p]|=1<<direction
            edges[q]|=1<<((direction+2)%4)
    return edges

