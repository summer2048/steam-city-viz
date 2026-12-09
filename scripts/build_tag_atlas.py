"""Build the static second-act map from the production asset ZIP and the Galaxy export."""
import argparse
import base64
import io
import json
import math
import shutil
import zipfile
from pathlib import Path

import numpy as np
from PIL import Image
from tag_blocks import X_STEP, Y_STEP, project, land_mesh, inked, populate
from tag_navigation import build_navigation
from tag_road_plan import street_plan
from tag_footprints import measure,refit_sites,MAX_BUILDINGS,BUILDING_MARGIN
from tag_streets import footways, footway_edges
from tag_ground import bake, road_info
from tag_environment import read_art, furniture_scale

def dump(path, data):
    path.write_text(json.dumps(data, separators=(',', ':'), ensure_ascii=False), encoding='utf8')


WINDOW=(2018,2024)   # the releases a pavilion's place, count and related tags are measured on


def game_data(folder, tags, out, links=True):
    """File every tagged game under the pavilions of its tags, whatever its release year.

    A pavilion stands where its 2018-2024 releases put it, and its count and related tags are measured on those same
    releases; its game list and covers take in every year, so a pavilion holds its best-known games (often older).
    links=False keeps the related tags already in `tags` (scripts/build_tag_games.py refills the games only)."""
    data=json.loads((folder/'data/games.json').read_text(encoding='utf8'))
    def decode(s,dtype):return np.frombuffer(base64.b64decode(s),dtype=dtype)
    col=lambda k,t:decode(data['cols'][k][1],t)
    app,year,rev,pos=col('appid','<u4'),col('year','<u2'),col('reviews','<u4'),col('pos','<u4')
    cents,disc=col('cents','<u4'),col('disc','<u1')
    play,own=col('play','<u4'),col('own','<u4')   # median minutes (0 = no data); top of the SteamSpy owner band (0xFFFFFFFF = unknown)
    # list price before any discount, as site/js/gamedb.js reads it
    price=np.where((disc>=1)&(disc<=99),cents/np.maximum(1e-9,1-disc/100),cents)/100
    offsets=decode(data['tag_off'],'<u4'); ids=decode(data['tag_ids'],'<u2')
    names=data['names'].split('\n'); keys={data['tags'].index(t['tag']):i for i,t in enumerate(tags)}
    cover_col=col('cover','<i2'); embedded=json.loads((folder/'data/assets.json').read_text(encoding='utf8'))
    images=embedded['small']+embedded['extra']; cover_indices=[]
    members=[set() for _ in tags]; window=[set() for _ in tags]; games=[]; prices=[]
    for i in range(len(app)):
        included=list(dict.fromkeys(keys[int(t)] for t in ids[offsets[i]:offsets[i+1]] if t in keys))
        if not included:continue
        gi=len(games); inside=WINDOW[0]<=year[i]<=WINDOW[1]
        for k in included:
            members[k].add(gi)
            if inside:window[k].add(gi)
        # [appid, name, year, reviews, positive reviews, home pavilion, list price in dollars, median hours played, owners (band top)]
        # the last three feed the cover sizes and the cover hover card, so neither needs the 9.5 MB Studio table
        games.append([int(app[i]),names[i],int(year[i]),int(rev[i]),int(pos[i]),tags[included[0]]['id'],round(float(price[i]),2),
                      round(int(play[i])/60,1) if play[i] else None,None if own[i]==0xFFFFFFFF else int(own[i])])
        prices.append(float(price[i]))
        cover_indices.append(int(cover_col[i]))
    by_id={tag['id']:members[j] for j,tag in enumerate(tags)}
    cover_candidates=set(); stats={}
    for k,t in enumerate(tags):
        own=window[k]; assert len(own)==t['count'],(t['tag'],len(own),t['count'])
        assert sum(games[i][2]>=2022 for i in own)==t['newCount'],t['tag']
        if links:
            overlap=[]
            for j,other in enumerate(window):
                if k==j:continue
                n=len(own & other)
                if n:overlap.append((n/(len(own)+len(other)-n),n,tags[j]['id']))
            t['links']=[[sid,n,round(score,5)] for score,n,sid in sorted(overlap,reverse=True)[:5]]
        everyone=members[k]
        for sid,_,_ in t['links']:
            shared=everyone & by_id[sid]
            cover_candidates.update(sorted(shared,key=lambda i:(-games[i][3],games[i][0]))[:12])
        ranked=sorted(everyone,key=lambda i:(-games[i][3],games[i][0]))
        cover_candidates.update(ranked[:18])
        dump(out/'groups'/(t['id']+'.json'),ranked)
        stats[t['id']]=pavilion_stats([games[i] for i in ranked],[prices[i] for i in ranked])
    cached=[]
    for i in sorted(cover_candidates):
        appid=games[i][0];source=folder/'covers'/f'{appid}.webp'
        index=cover_indices[i]
        if 0<=index<len(images):
            (out/'covers'/source.name).write_bytes(base64.b64decode(images[index]));cached.append(appid)
        elif source.exists():
            shutil.copyfile(source,out/'covers'/source.name);cached.append(appid)
    dump(out/'games.json',dict(rows=games,cached=cached))
    dump(out/'stats.json',dict(fields=STAT_FIELDS,tags=stats))


# The figures a pavilion shows on hover (site/js/tag-atlas.js hoverCard), over every release year it holds.
STAT_FIELDS=['games','rated','positive','medianReviews','medianPrice','free','top']
def pavilion_stats(ranked,prices):
    """ranked: the pavilion's game rows, most reviewed first; prices: their list prices in dollars.

    positive is the mean share of positive reviews across games with at least 10 reviews (rated), the point where
    Steam starts showing a game's rating, so a handful of one-review games cannot swing it."""
    rated=[g[4]/g[3] for g in ranked if g[3]>=10]
    return [len(ranked),len(rated),round(100*float(np.mean(rated)),1) if rated else None,
            int(np.median([g[3] for g in ranked])),round(float(np.median(prices)),2),
            round(100*sum(p==0 for p in prices)/len(prices),1),ranked[0][1]]


def main():
    ap=argparse.ArgumentParser(description=__doc__)
    for name in ['pack','catalog','galaxy','out']:ap.add_argument('--'+name,type=Path,required=True)
    ap.add_argument('--reuse-games',action='store_true',help='Reuse the verified game catalog when only changing the map art or geography.')
    a=ap.parse_args()
    for f in ['sprites','groups','covers']:(a.out/f).mkdir(exist_ok=True,parents=True)
    ref=json.loads(a.catalog.read_text(encoding='utf8'));images={};sprites={}
    counts={r['id']:r['games_total'] for r in ref if r.get('tag')}
    art=Path(__file__).resolve().parents[1]/'artkit/tag-atlas'
    additions=json.loads((art/'registration.json').read_text(encoding='utf8'))
    environment=read_art('DG')
    decor_rows=[];environment_images={};ground_catalog={}
    for row,im in environment:
        sid=row['id']
        if sid.startswith('G'):
            images[sid]=im
            ground_catalog[sid]=dict(name=row['name'],habitat=row['habitat'])
        else:
            width,depth=row['footprint']
            row['footprint_uv']=[[du,dv] for du in range(1-width,1) for dv in range(1-depth,1)]
            decor_rows.append(row);environment_images[sid]=furniture_scale(row,im)
    with zipfile.ZipFile(a.pack) as z:
        extra_ids={r['id'] for r in additions}
        records=[r for r in json.loads(z.read('素材放置.json'))['assets'] if r['id'] not in extra_ids]+additions+decor_rows
        overview=Image.new('RGBA',(84*18,84*math.ceil(len(records)/18)))
        for j,r in enumerate(records):
            sid=r['id']
            if sid in environment_images:im=environment_images[sid]
            elif sid in extra_ids:
                im=Image.open(art/r['file']).convert('RGBA')
                box=im.getchannel('A').point(lambda a:255 if a>8 else 0).getbbox()
                im=im.crop(box);im=im.resize((r['width'],round(im.height*r['width']/im.width)),Image.Resampling.LANCZOS)
                r['anchor_px']=[round(im.width*r['front']),im.height-(30 if sid.startswith('B') else 5)]
            else:im=Image.open(io.BytesIO(z.read(r['png']))).convert('RGBA')
            if sid.startswith('G'):
                idx=(int(sid[1:])-1)//3
                tint=['#a3b28b','#c1ac87','#bdb19b','#ba9c85','#b9b7a3'][idx]
                alpha=im.getchannel('A');im=Image.blend(im,Image.new('RGBA',im.size,tint),.28);im.putalpha(alpha)
            anchor=r.get('anchor_cell_uv') or [0,0]
            cells=[[u-anchor[0],v-anchor[1]] for u,v in r.get('footprint_uv',[])]
            if sid.startswith('B'):
                # Smaller collections have narrower shop fronts; preserve the survey footprint and front door.
                factor=min(1.,max(.70,.70+.21*math.log10(max(1,counts[sid])/400)))
                im=im.resize(tuple(round(v*factor) for v in im.size),Image.Resampling.LANCZOS)
                r['anchor_px']=[round(v*factor) for v in r['anchor_px']]
            footprint=measure(sid,im,r['anchor_px'],cells)
            im,pad=inked(im,sid.startswith('B'));images[sid]=im
            im.save(a.out/'sprites'/(sid+'.webp'),quality=88,method=4)
            tiny=im.copy();tiny.thumbnail((80,80),Image.Resampling.LANCZOS)
            x,y=84*(j%18)+2,84*(j//18)+2;overview.alpha_composite(tiny,(x,y))
            sprites[sid]=dict(size=list(im.size),anchor=[v+pad for v in r['anchor_px']],cells=cells,**footprint,thumb=[x,y,*tiny.size])
            if sid in environment_images:sprites[sid].update(name=r['name'],habitat=r['habitat'])
    overview.save(a.out/'overview.webp',quality=89,method=4)
    tags=[dict(id=r['id'],name=r['name'],tag=r['tag'],rate=r['adjusted_500_reviews_pct'],recent=r['recent_share_pct'],count=r['games_total'],newCount=r['recent_games'],zone=r['zone']) for r in ref if r.get('tag')]
    translations=json.loads((art/'类别中文.json').read_text(encoding='utf8'))
    for t in tags:t['tagZh']=translations[t['id']]
    sites=json.loads((art/'馆址.json').read_text(encoding='utf8'))
    survey=json.loads(Path(__file__).with_name('tag-site-baseline.json').read_text(encoding='utf8'))['sites']
    from collections import defaultdict
    from tag_footprints import SPAN
    blocks=defaultdict(list)
    for t in tags:
        u,v=sites[t['id']]
        t.update(cell=[u,v],previousCell=survey[t['id']],origin=[round((t['rate']-16)*X_STEP,3),round((52-t['recent'])*Y_STEP,3)])
        blocks[u//SPAN,v//SPAN].append(t)
    _,_,_,initial_heights=land_mesh(blocks,sprites)
    blocks=refit_sites(tags,sprites,images,initial_heights)
    xy=np.array([t['cell'] for t in tags])
    ref_density=json.loads(Path(__file__).with_name('tag-density-reference.json').read_text(encoding='utf8'))
    radius=ref_density['radius']
    peak=float(np.exp(-((xy[:,None]-xy[None,:])**2).sum(axis=2)/(2*radius**2)).sum(axis=1).max())
    density=dict(radius=radius,peak=round(peak,4),calibrated=round(3+6*(peak-ref_density['open'])/(ref_density['historic']-ref_density['open']),2))
    land,core,heights,z=land_mesh(blocks,sprites)
    print('Peak street density',density,flush=True)
    used={(t['cell'][0]+du,t['cell'][1]+dv) for t in tags
          for du,dv in sprites.get(t['id'],{}).get('contactCells',[[0,0]])}
    plan=street_plan(blocks,core,z,SPAN,sprites)
    roads=set(plan)
    gates={p for p in roads if road_info(*p,plan)[1]<=8}
    entrances=footways(tags,sprites,land,roads,gates,used,z,SPAN)
    edges=footway_edges(entrances)
    paths=edges.keys()-roads
    records,props,scenes=populate(blocks,land,roads,used,sprites,images,z,paths)
    print('Block coverage',[(r['count'],r['areaRatio']) for r in records],flush=True)
    land=bake(a.out,blocks,used,core,plan,land,heights,z,sprites,images,props,records,edges)
    land['groundCatalog']=ground_catalog
    land['gardens']=scenes;land['density']=density
    land.update(blockCapacity=MAX_BUILDINGS,buildingMargin=BUILDING_MARGIN)
    if a.reuse_games:
        old=json.loads((a.out/'atlas.json').read_text(encoding='utf8'))
        previous={t['id']:t for t in old['tags']}
        for t in tags:
            assert t['count']==previous[t['id']]['count'] and (a.out/'groups'/(t['id']+'.json')).is_file()
            t['links']=previous[t['id']]['links']
    else:game_data(a.galaxy,tags,a.out)
    playable=[r for r in ref if r.get('tag') and r['family'] not in ('theme','other')]
    major_ids=[r['id'] for r in sorted(playable,key=lambda r:-r['games_total'])[:6]]
    atlas=dict(tags=tags,majorTags=major_ids,sprites=sprites,terrain=land,axes=dict(xCenter=16,yCenter=52,xStep=X_STEP,yStep=Y_STEP))
    dump(a.out/'atlas.json',atlas)
    nav=build_navigation(a.out,entrances)
    from tag_landscape import build as build_landscape
    land['landscape']=build_landscape(a.out,atlas,nav)
    dump(a.out/'atlas.json',atlas)
    print(len(tags),'tags;',len(sprites),'sprites;',land['tilesCount'],'ground tiles;',len(land['decor']),'props')
    print('Peak displacement (percentage points)',max(abs(project(*b['cell'])[0]-b['origin'][0])/X_STEP for b in tags),max(abs(project(*b['cell'])[1]-b['origin'][1])/Y_STEP for b in tags))


if __name__=='__main__': main()

