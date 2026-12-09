"""Derive pavilion entrances, walkable streets and animal walks from the occupied, elevated layout."""
from tag_projection import bend
from pathlib import Path
from random import Random
import json

STEPS=((1,0),(0,1),(-1,0),(0,-1))

def neighbours(p):
    return [(p[0]+u,p[1]+v) for u,v in STEPS]

def build_navigation(folder,planned=None):
    read=lambda f:json.loads((folder/f).read_text(encoding='utf8'))
    atlas=read('atlas.json');terrain=atlas['terrain'];mesh=read(terrain['mesh'])
    span=terrain['blockSpan'];sprites=atlas['sprites']
    tiles={(u,v):(kind,deck) for u,v,_,kind,deck,*_lane in mesh['cells']}
    heights={(u,v):z for u,v,z in mesh['vertices']}
    def contact(sid,u,v):
        return {(u+i,v+j) for i,j in sprites.get(sid,{}).get('contactCells',[[0,0]])}
    foundations=set().union(*(contact(t['id'],*t['cell']) for t in atlas['tags']))
    occupied=foundations.copy()
    for sid,u,v,*_ in terrain['decor']:occupied.update(contact(sid,u,v))
    def deck_corner(u,v):
        vals=[tiles.get((u+i,v+j),(-1,0))[1] for i,j in ((0,0),(-1,0),(-1,-1),(0,-1))]
        raised=[n for n in vals if n];return round(sum(raised)/len(raised)) if raised else 0
    def point(p):
        u,v=p;h=(heights[p]+heights[u+1,v+1])/2
        if tiles[p][1]:h+=(deck_corner(u,v)+deck_corner(u+1,v+1))/2
        return [u,v,h]
    roads=sorted(p for p,(k,_) in tiles.items() if k>=0)
    road_ids={p:i for i,p in enumerate(roads)}
    if planned is None:
        from tag_streets import footways
        # Reproduce the same entrance survey used when the paving was baked, before placing props.
        blocked=foundations if any(len(c)>5 for c in mesh['cells']) else occupied
        planned=footways(atlas['tags'],sprites,set(tiles),set(roads),{p for p in roads if tiles[p][1]<=8},
                         blocked,{p:(heights[p]+heights[p[0]+1,p[1]+1])/2 for p in tiles},span)
    entries={};lanes=set()
    for sid,(wall,path) in planned.items():
        if set(path[:-1]) & occupied:raise ValueError('Obstructed footway '+sid)
        a=point(wall);b=point(path[0])
        door=[(x+y)/2 for x,y in zip(a,b)]
        entries[sid]={'gate':road_ids[path[-1]],'walk':[door]+[point(p) for p in path]}
        lanes.update(path[:-1])
    # Each animal explores an individual patch. Every step is between adjacent, vacant land cells.
    rng=Random(89123);habitats=set();animals=[]
    for block in terrain['blocks']:
        bu,bv=block['grid']
        side=(span-4)//2;pockets=[(3,3),(3+side,3),(3,3+side),(3+side,3+side)]
        rng.shuffle(pockets)
        for k,(du,dv) in enumerate(pockets[:3]):
            free={(bu*span+i,bv*span+j) for i in range(du,du+side-1) for j in range(dv,dv+side-1)
                  if (bu*span+i,bv*span+j) in tiles and tiles[bu*span+i,bv*span+j][0]<0}
            free-=occupied|habitats|lanes
            starts=sorted(free);rng.shuffle(starts)
            if not starts:continue
            patch=[starts[0]];visited={patch[0]}
            for p in patch:
                for q in neighbours(p):
                    if q in free and q not in visited:
                        visited.add(q);patch.append(q)
            if len(patch)<4:continue
            habitats.update(visited)
            animals.append(dict(kind=('cat','pigeon','dog')[k],patch=[point(p) for p in patch],seed=rng.randrange(1,2**31)))
    positions=[tuple(t['cell']) for t in atlas['tags']]+[(u,v) for _,u,v,*_ in terrain['decor']]
    slopes=[round((heights[u+1,v]-heights[u,v+1])/128,3) for u,v in positions]
    decks=[]
    for (u,v),(_,raised) in tiles.items():
        if not raised:continue
        xy=[]
        for (du,dv),dx,dy in [((0,0),0,-32),((1,0),64,0),((1,1),0,32),((0,1),-64,0)]:
            x,y=64*(u-v)+dx,32*(u+v)+dy
            xy.extend([x,round(y+bend(x,y)-heights[u+du,v+dv]-deck_corner(u+du,v+dv),2)])
        decks.append(xy)
    guides=[[road_ids[u,v],du,dv] for u,v,du,dv in mesh.get('curveGuides',[])]
    nav=dict(curveGuides=guides,shadows=mesh['shadows'],slopes=slopes,decks=decks,roads=[point(p) for p in roads],entrances=entries,animals=animals)
    (folder/'navigation.json').write_text(json.dumps(nav,separators=(',',':')),encoding='utf8')
    print(f'{len(entries)} pavilion entrances, {len(roads)} road cells, {len(animals)} animal walks')
    return nav

if __name__=='__main__':
    import sys
    build_navigation(Path(sys.argv[1]) if len(sys.argv)>1 else Path(__file__).resolve().parents[1]/'site/data/tag-atlas')

