"""Audit the shipped map, including visible decoration ratios after cross-block occlusion."""
import argparse
from collections import Counter
from functools import lru_cache
import json
from pathlib import Path
import numpy as np
from PIL import Image


def check(folder,complete):
    read=lambda filename:json.loads((folder/filename).read_text(encoding='utf8'))
    atlas=read('atlas.json');tags=atlas['tags'];terrain=atlas['terrain'];sprite=atlas['sprites']
    blocks=terrain['blocks'];index={b['id']:i for i,b in enumerate(blocks)}
    members={t['id']:set(read('groups/'+t['id']+'.json')) for t in tags}
    games=read('games.json')['rows']
    # groups hold every release year; a pavilion's count, new games and related tags are measured on 2018-2024 releases
    # (build_tag_atlas.WINDOW)
    window={k:{i for i in v if 2018<=games[i][2]<=2024} for k,v in members.items()}
    assert len(tags)==285 and len(members)==285
    missing=[t['id'] for t in tags if t['id'] not in sprite]
    if complete:assert not missing,missing
    scale=terrain['auditScale'];data=read(terrain['mesh']);vertices={(u,v):h for u,v,h in data['vertices']}
    tiles={(u,v):(n,mat,deck) for u,v,n,mat,deck,*_lane in data['cells']}
    bounds=terrain['bounds']
    with Image.open(folder/terrain['groundWash']) as wash:
        assert wash.mode=='RGBA' and wash.size==(bounds[2]//16,bounds[3]//16)
        attenuation=np.asarray(wash)[:,:,3]
        assert attenuation.max()==255 and np.any((attenuation>25)&(attenuation<225))
    counts=Counter(t['block'] for t in tags);occupancy=set();commands=[];span=terrain['blockSpan']
    from tag_footprints import BASE_SPAN, SITES, MAX_BUILDINGS, BUILDING_MARGIN, world_apron, aprons_intersect
    assert terrain['blockCapacity']==MAX_BUILDINGS and terrain['buildingMargin']==BUILDING_MARGIN
    from tag_projection import project,bend
    baseline=json.loads(SITES.read_text(encoding='utf8'))['sites']
    reserve=set();apron_props=set();sites=set();visible_walls=[];clearances=[]
    @lru_cache(None)
    def mask(sid,factor):
        with Image.open(folder/'sprites'/(sid+'.webp')) as im:
            assert list(im.size)==sprite[sid]['size'] and im.mode=='RGBA',sid
            sz=tuple(max(1,round(v*scale*factor)) for v in im.size)
            return im.getchannel('A').resize(sz,Image.Resampling.LANCZOS).point(lambda a:255 if a>=96 else 0)
    def mark(sid,u,v,z,block,prop,factor):
        idx=index.get(block,len(blocks))
        assert (u,v) in tiles and tiles[u,v][1]<0,(sid,u,v)
        m=sprite.get(sid)
        for i,j in (m['contactCells'] if m else [[0,0]]):
            p=(u+i,v+j)
            assert p not in occupancy and p in tiles and tiles[p][1]<0,(sid,p)
            occupancy.add(p)
            if prop and p in reserve:apron_props.add((sid,u,v))
        assert abs(z-(vertices[u,v]+vertices[u+1,v+1])/2)<.01,(sid,u,v)
        if not m:return
        x,depth=project(u,v);ax,ay=m['anchor']
        commands.append((bool(m['cells']) or not prop,depth,x,prop,round((x-ax*factor)*scale),round((depth-z-ay*factor)*scale),mask(sid,factor),2*idx+(2 if prop else 1)))
    for t in tags:
        u,v=t['cell'];b=blocks[index[t['block']]]
        assert [u//span,v//span]==b['grid']
        sid=t['id'];prev=baseline[sid]
        assert prev==t['previousCell']
        old_grid=[n//BASE_SPAN for n in prev]
        assert sum(abs(x-y) for x,y in zip(old_grid,b['grid']))<=1
        assert (u,v) not in sites;sites.add((u,v))
        meta=sprite.get(sid,{})
        apron=meta.get('buildingCells',[(i,j) for i in (-1,0,1) for j in (-1,0,1)])
        small=meta.get('contactCells',[[0,0]])
        assert set(map(tuple,small))<set(map(tuple,apron))
        rects=world_apron(meta,u,v)
        assert not any(aprons_intersect(rects,other) for other in clearances),(sid,'building clearance')
        clearances.append(rects)
        for i,j in apron:
            p=(u+i,v+j)
            assert tiles[p][1]<0
            assert [p[0]//span,p[1]//span]==b['grid'] and min(p[0]%span,p[1]%span)>=2
            reserve.add(p)
        assert len(window[t['id']])==t['count'] and window[t['id']]<=members[t['id']]
        assert sum(games[i][2]>=2022 for i in window[t['id']])==t['newCount']
        ax=atlas['axes'];ox,oy=t['origin']
        assert abs(ox-(t['rate']-ax['xCenter'])*ax['xStep'])<.001
        assert abs(oy-(ax['yCenter']-t['recent'])*ax['yStep'])<.001
        for sid,n,overlap in t['links']:
            own,other=window[t['id']],window[sid]
            assert len(own & other)==n and abs(n/len(own|other)-overlap)<.000006
        mark(t['id'],u,v,t['z'],t['block'],False,1.)
        if t['id'] in sprite:visible_walls.append((t['id'],*commands[-1][4:7]))
    # Alpha-only test catches roofs and flags crossing another building even when their aprons are disjoint.
    intersecting=[]
    for i,(sid,x,y,m) in enumerate(visible_walls):
        for other,a,b,n in visible_walls[:i]:
            left,top=max(a,x),max(y,b);right,bottom=min(x+m.width,a+n.width),min(y+m.height,b+n.height)
            if right<=left or bottom<=top:continue
            wall=np.asarray(m.crop((left-x,top-y,right-x,bottom-y)))
            neighbour=np.asarray(n.crop((left-a,top-b,right-a,bottom-b)))
            overlap=int(np.count_nonzero(wall & neighbour))
            if overlap:intersecting.append((sid,other,overlap))
    # Tall roofs can occlude each other in a terrace; enforce the visible fraction per building below.
    max_roof=0.
    for sid,x,y,m in visible_walls:
        count=np.count_nonzero(np.asarray(m));overlap=sum(n for first,other,n in intersecting if sid in (first,other))
        max_roof=max(max_roof,overlap/count)
    assert max_roof<.18,max_roof
    prop_geometry=[]
    for sid,u,v,z,b in terrain['decor']:
        assert 'buildingCells' not in sprite[sid] and sprite[sid]['contactCells']
        mark(sid,u,v,z,b,True,blocks[index[b]]['decorScale'] if b else 1.)
        if sprite[sid]['cells']:prop_geometry.append(commands[-1])
    max_hidden=0.
    walls_by_id={t['id']:t for t in tags}
    for sid,x,y,mask_wall in visible_walls:
        wall=np.asarray(mask_wall)>0;shown=wall.copy();u,v=walls_by_id[sid]['cell']
        for _,depth,px,_,a,b,m,_ in prop_geometry:
            xw,yw=project(u,v)
            if (depth,px)<(yw,xw):continue
            left,top=max(a,x),max(b,y);right,bottom=min(a+m.width,x+mask_wall.width),min(b+m.height,y+mask_wall.height)
            if right<=left or bottom<=top:continue
            shown[top-y:bottom-y,left-x:right-x]&=np.asarray(m.crop((left-a,top-b,right-a,bottom-b)))==0
        max_hidden=max(max_hidden,1-shown.sum()/wall.sum())
    assert max_hidden<.22,max_hidden
    navigation=read('navigation.json');entries=navigation['entrances']
    from collections import deque
    from tag_navigation import neighbours
    assert set(entries)=={t['id'] for t in tags} and all(t.get('tagZh') for t in tags)
    from tag_gardens import DIRECTIONS
    assert len(terrain['gardens']['instances'])==len(terrain['decor'])
    bank={p for p in tiles if any((p[0]+i,p[1]+j) not in tiles for i,j in DIRECTIONS)}
    def within(p,points,r):
        return any((p[0]+i,p[1]+j) in points for i in range(-r,r+1) for j in range(-r,r+1) if abs(i)+abs(j)<=r)
    roads=[(u,v) for u,v,h in navigation['roads']];roadset=set(roads)
    assert roadset=={p for p,(_,kind,_) in tiles.items() if kind>=0}
    kinds=Counter()
    groups=terrain['gardens']['groups'];instances=terrain['gardens']['instances']
    for (sid,u,v,*_),gidx in zip(terrain['decor'],instances):
        kind,_,_=groups[gidx];kinds[kind]+=1
        if sid in ('D014','D015','D016','D035'):assert kind=='waterfront' and within((u,v),bank,5)
        if sid in ('D009','D010','D011','D012','D013'):assert kind=='avenue' and within((u,v),roadset,2)
    group_sizes=Counter(instances);grouped=sum(n for n in group_sizes.values() if n>=2)
    assert grouped>=.9*len(instances) and len(kinds)==4
    ref=json.loads(SITES.with_name('tag-density-reference.json').read_text(encoding='utf8'))
    xy=np.array([t['cell'] for t in tags]);density=np.exp(-((xy[:,None]-xy[None,:])**2).sum(axis=2)/(2*ref['radius']**2)).sum(axis=1)
    score=3+6*(density.max()-ref['open'])/(ref['historic']-ref['open'])
    assert abs(score-terrain['density']['calibrated'])<.006 and 7.5<=score<=8.
    queue=deque([roads[0]]);reachable={roads[0]}
    while queue:
        for q in neighbours(queue.popleft()):
            if q in roadset and q not in reachable:reachable.add(q);queue.append(q)
    assert reachable==roadset
    for i,du,dv in navigation['curveGuides']:
        assert 0<=i<len(roads) and du*du+dv*dv<.58**2
    assert {(tuple(roads[i]),du,dv) for i,du,dv in navigation['curveGuides']}=={
        ((u,v),du,dv) for u,v,du,dv in data['curveGuides']}
    all_walks=set();expected_edges=Counter()
    from tag_streets import STEPS
    for t in tags:
        entry=entries[t['id']];gate=roads[entry['gate']];walk=[(u,v) for u,v,_ in entry['walk']]
        assert walk[-1]==gate and tiles[gate][2]<=8 and walk[1] not in occupancy
        assert all(p in tiles and p not in occupancy and p not in roadset for p in walk[1:-1])
        assert all(q in neighbours(p) for p,q in zip(walk[1:],walk[2:]))
        assert sum(abs(i-j) for i,j in zip(walk[0],walk[1]))==.5
        wall=tuple(2*a-b for a,b in zip(walk[0],walk[1]))
        u,v=t['cell']
        assert (wall[0]-u,wall[1]-v) in set(map(tuple,sprite.get(t['id'],{}).get('contactCells',[[0,0]])))
        all_walks.update(walk[1:-1])
        for p,q in zip([wall]+walk[1:],walk[1:]):
            step=STEPS.index((q[0]-p[0],q[1]-p[1]))
            if p!=wall:expected_edges[p]|=1<<step
            expected_edges[q]|=1<<((step+2)%4)
    painted_edges={(u,v):lane[0]%16 for u,v,n,k,deck,*lane in data['cells'] if lane and lane[0]%16}
    for u,v,n,k,deck,*lane in data['cells']:
        if lane and (lane[0]>>6)&15:
            ports=sum(1<<i for i,(du,dv) in enumerate(STEPS) if (u+du,v+dv) in roadset)
            assert k>=0 and ports==((lane[0]>>6)&15),(u,v,'lane junction')
    assert painted_edges==dict(expected_edges),'Paving or curb cuts diverge from the navigation graph'
    hab=set()
    for a in navigation['animals']:
        patch={(u,v) for u,v,h in a['patch']};assert len(patch)>=4
        assert patch<=tiles.keys() and not patch & (occupancy|roadset|hab|all_walks)
        hab.update(patch);seen={next(iter(patch))};queue=deque(seen)
        while queue:
            for q in neighbours(queue.popleft()):
                if q in patch and q not in seen:seen.add(q);queue.append(q)
        assert seen==patch
    assert len(navigation['slopes'])==len(tags)+len(terrain['decor'])
    assert apron_props and len(terrain['decor'])>len(tags)*4
    materials=Counter(f'G{n:03}' for n,mat,deck in tiles.values())
    assert dict(materials)==terrain['surfaceFamilies'] and set(materials)==set(terrain['groundCatalog'])
    assert set(materials)=={f'G{i:03}' for i in range(16,151)}
    decor_used={sid for sid,*_ in terrain['decor']}
    assert {f'D{i:03}' for i in range(36,351)}<=decor_used
    assert {sid for sid in decor_used if sprite[sid]['cells']}<=data['shadows'].keys()
    scenery=terrain['landscape']
    assert {row[0] for row in scenery['parks']+scenery['outskirts']}==set(scenery['rects'])=={f'T{i:03}' for i in range(1,21)}
    assert all(any(k.startswith(str(n)+'/') for k in data['materials']) for n in set(v[0] for v in tiles.values()))
    for b in blocks:
        assert counts[b['id']]==b['count'] and 1<=b['count']<=MAX_BUILDINGS
        a,c=b['grid']
        mid=span//2
        sides=[(a*span+mid,c*span),(a*span,c*span+mid),(a*span+mid,(c+1)*span),((a+1)*span,c*span+mid)]
        assert sum(p in roadset for p in sides)>=(3 if b['dense'] else 2),b['id']
    for (u,v),(_,mat,deck) in tiles.items():
        h0,h1,h2,h3=(vertices[u+i,v+j] for i,j in [(0,0),(1,0),(1,1),(0,1)])
        x,y=64*(u-v),32*(u+v)
        assert 64+bend(x,y+32)-bend(x,y-32)+h0-h2>0,(u,v)
        if mat==4:assert deck>0
    assert min(terrain['materials'].values())>0
    assert terrain['heightRange'][1]-terrain['heightRange'][0]>50
    for i,j in terrain['chunks']:
        with Image.open(folder/'mesh'/f'{i}-{j}.webp') as im:im.verify()
    x0=min(c[4] for c in commands);y0=min(c[5] for c in commands)
    x1=max(c[4]+c[6].width for c in commands);y1=max(c[5]+c[6].height for c in commands)
    owner=Image.new('I',(x1-x0,y1-y0))
    for _,_,_,_,x,y,m,key in sorted(commands,key=lambda c:c[:4]):
        owner.paste(key,(x-x0,y-y0,x-x0+m.width,y-y0+m.height),m)
    hist=np.bincount(np.asarray(owner).ravel(),minlength=len(blocks)*2+3);dense=[];sparse=[]
    for i,b in enumerate(blocks):
        building=int(hist[i*2+1]);decor=int(hist[i*2+2])
        if not building:
            assert b['areaRatio'] is None and not complete;continue
        r=decor/building
        # Lossy RGB WebP preserves alpha, with at most a few samples at the coverage threshold.
        assert abs(r-b['areaRatio'])<.004,(b['id'],r,b['areaRatio'])
        if b['dense']:
            assert .98<=r<=1.02,(b['id'],r);dense.append(r)
        else:
            assert r>1,(b['id'],r);sparse.append(r)
    print(json.dumps(dict(buildings=len(tags)-len(missing),missing=missing,blocks=len(blocks),largest=max(counts.values()),
                          peakStreetDensity=round(score,2),groupedProps=grouped,decorBySetting=kinds,roadGates=len(entries),reachableLinks=sum(len(t['links']) for t in tags),animalHabitats=len(navigation['animals']),
                          reservedSites=len(sites),maxRoofIntersectionPct=round(100*max_roof,2),propsSharingAprons=len(apron_props),overlappingSpritePairs=len(intersecting),
                          maxFacadeObscuredPct=round(100*max_hidden,2),surfaceFamilies=len(materials),decorations=len(terrain['decor']),denseRatio=[round(min(dense),3),round(max(dense),3)],
                          sparseRatio=[round(min(sparse),3),round(max(sparse),3)],terrainTriangles=len(tiles)*2,
                          roadTiles=terrain['materials'],heightRange=terrain['heightRange']),ensure_ascii=False))


if __name__=='__main__':
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('folder',type=Path,nargs='?',default=Path(__file__).resolve().parents[1]/'site/data/tag-atlas')
    ap.add_argument('--complete',action='store_true')
    args=ap.parse_args();check(args.folder,args.complete)

