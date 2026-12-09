"""Site planning, silhouette measurements and decoration placement for the tag atlas."""
from collections import defaultdict, deque
from functools import lru_cache
from math import cos, floor, hypot, sin
import random

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from tag_footprints import SPAN, BASE_SPAN, DECOR_SCALE_RANGE, arrange, FacadeBudget

X_STEP, Y_STEP = 560*SPAN/BASE_SPAN, 132*SPAN/BASE_SPAN
AUDIT_SCALE = .25
DENSE_MIN = 10


from tag_projection import project


def block_key(u, v):
    return floor(u/SPAN), floor(v/SPAN)


def place(tags, sprites, images):
    return arrange(tags,sprites,images,X_STEP,Y_STEP)


def land_mesh(blocks, sprites):
    # Complete rings enclose every developed parcel. Consecutive parcels share their two-lane roads.
    network=set(blocks)
    linked={min(network)};pending=network-linked
    while pending:
        dest,src=min(((b,a) for b in pending for a in linked),key=lambda p:(abs(p[0][0]-p[1][0])+abs(p[0][1]-p[1][1]),p))
        a,b=src
        while (a,b)!=dest:
            if abs(dest[0]-a)>=abs(dest[1]-b) and dest[0]!=a:a+=1 if dest[0]>a else -1
            else:b+=1 if dest[1]>b else -1
            network.add((a,b))
        linked.add(dest);pending.remove(dest)
    core=set()
    for a,b in network:
        for i in range(SPAN+2):
            for j in range(SPAN+2):
                # Undeveloped connector parcels have a tree belt around their perimeter.
                if (a,b) in blocks or min(i,j,SPAN+1-i,SPAN+1-j)<5:core.add((a*SPAN+i,b*SPAN+j))
    # Round off the parkland on the exposed shoreline while preserving the developed parcels.
    lo_u=min(p[0] for p in core)-16;lo_v=min(p[1] for p in core)-16
    mask=Image.new('L',(max(p[0] for p in core)-lo_u+17,max(p[1] for p in core)-lo_v+17))
    for u,v in core:mask.putpixel((u-lo_u,v-lo_v),255)
    shore=np.asarray(mask.filter(ImageFilter.MaxFilter(13)).filter(ImageFilter.GaussianBlur(4.5)))
    land=core|{(lo_u+int(u),lo_v+int(v)) for v,u in np.argwhere(shore>66)}
    vertices={(u+i,v+j) for u,v in land for i,j in [(0,0),(1,0),(1,1),(0,1)]}
    frontier={p for p in vertices if any((p[0]+i,p[1]+j) not in land for i,j in [(0,0),(-1,0),(0,-1),(-1,-1)])}
    distance={p:0 for p in frontier}
    for depth in range(1,54):
        frontier={(u+i,v+j) for u,v in frontier for i,j in [(1,0),(-1,0),(0,1),(0,-1)] if (u+i,v+j) in vertices and (u+i,v+j) not in distance}
        distance.update((p,depth) for p in frontier)
    def ridge(x,y,cx,cy,width,length,tilt):
        return 1/(1+((x-cx-tilt*(y-cy))/width)**2+((y-cy)/length)**2)**2
    heights={}
    for u,v in vertices:
        x=(u-v)*.7071;y=(u+v)*.7071
        # Long north/south ridgelines, a low saddle between them and a shallow waterfront shelf.
        inland=16+121*ridge(x,y,-43,-34,27,85,.16)+147*ridge(x,y,38,-6,32,101,-.08)
        d=distance.get((u,v),54)
        heights[u,v]=round(5+min(inland,1.3*d+.040*d*d))
    # Building foundations use a locally level slab. The surrounding street retains its grade.
    for group in blocks.values():
        for t in group:
            a,b=t['cell']
            footprint=sprites.get(t['id'],{}).get('contactCells',[[0,0]])
            points={(a+i+du,b+j+dv) for i,j in footprint for du,dv in [(0,0),(0,1),(1,0),(1,1)]}
            h=round(sum(heights[p] for p in points)/len(points))
            for p in points:heights[p]=h
    z={p:round((heights[p]+heights[p[0]+1,p[1]+1])/2,2) for p in land}
    for group in blocks.values():
        for t in group:t['z']=z[tuple(t['cell'])]
    return land,core,heights,z


def inked(im,building):
    if not building:return im,0
    pad=3
    layer=Image.new('RGBA',(im.width+2*pad,im.height+2*pad))
    layer.alpha_composite(im,(pad,pad))
    alpha=layer.getchannel('A')
    # A fine light rim and a continuous plum ink stroke also follow true interior openings.
    key=Image.new('RGBA',layer.size,'#eee5ca')
    key.putalpha(alpha.filter(ImageFilter.MaxFilter(7)).point(lambda v:round(v*.64)))
    ink=Image.new('RGBA',layer.size,'#392b35')
    ink.putalpha(alpha.filter(ImageFilter.MaxFilter(5)).point(lambda v:round(v*.94)))
    key.alpha_composite(ink);key.alpha_composite(layer)
    return key,pad


def cast_shadow(im,anchor):
    # Drop the alpha silhouette onto the ground along a fixed light vector. The source is not a bounding ellipse.
    ax,ay=anchor; m=np.array([[.86,-.55],[.025,-.24]])
    corners=np.array([[0,0],[im.width,0],[0,im.height],[im.width,im.height]])-[ax,ay]
    xy=corners@m.T;lo=np.floor(xy.min(axis=0)-3).astype(int);hi=np.ceil(xy.max(axis=0)+3).astype(int)
    inv=np.linalg.inv(m);offset=inv@lo+[ax,ay]
    coeff=(inv[0,0],inv[0,1],offset[0],inv[1,0],inv[1,1],offset[1])
    mask=im.getchannel('A').transform(tuple(hi-lo),Image.Transform.AFFINE,coeff,Image.Resampling.BILINEAR).filter(ImageFilter.GaussianBlur(1.1))
    stamp=Image.new('RGBA',mask.size,'#363244');stamp.putalpha(mask.point(lambda v:round(v*.25)))
    return stamp,[-int(lo[0]),-int(lo[1])]


def populate(blocks,land,roads,occupied,sprites,images,z,paths):
    rng=random.Random(4178);proposals={};records=[]
    facades=FacadeBudget(blocks,sprites,images,z)
    ordered_blocks=sorted(blocks,key=lambda b:(sum(b),b))
    from tag_gardens import Gardens
    gardens=Gardens(land,roads,occupied,paths,z,sprites,facades,rng,Y_STEP)
    for index,block in enumerate(ordered_blocks):
        a,b=block;group=blocks[block];code='Q'+str(index+1).zfill(2)
        for t in group:t['block']=code
        dense=len(group)>=DENSE_MIN
        rec=dict(id=code,grid=[a,b],count=len(group),dense=dense,target=1 if dense else (2.1 if len(group)<=3 else 1.55),decorScale=1.)
        records.append(rec)
        proposals[code]=gardens.block(a,b,index,dense)
    # Audit the visible pixels after alpha testing and depth sorting, excluding cast shadows.
    scale=AUDIT_SCALE
    @lru_cache(None)
    def mask(sid,factor):
        im=images[sid];size=tuple(max(1,round(n*scale*factor)) for n in im.size)
        return im.getchannel('A').resize(size,Image.Resampling.LANCZOS).point(lambda a:255 if a>=96 else 0)
    def command(sid,u,v,h,index,is_prop,factor=1.):
        if sid not in images:return None
        x,y=project(u,v); ax,ay=sprites[sid]['anchor']
        return (y,1 if is_prop and not sprites[sid]['cells'] else 0,x,round((x-ax*factor)*scale),round((y-h-ay*factor)*scale),mask(sid,factor),2*index+(2 if is_prop else 1))
    bases={};props={}
    for i,(block,rec) in enumerate(zip(ordered_blocks,records)):
        bases[i]=[c for t in blocks[block] if (c:=command(t['id'],*t['cell'],t['z'],i,False))]
        props[i]=[command(*p,True) for p in proposals[rec['id']]]
    def render(cmds,bounds=None):
        if bounds is None:
            x0=min(c[3] for c in cmds);y0=min(c[4] for c in cmds)
            x1=max(c[3]+c[5].width for c in cmds);y1=max(c[4]+c[5].height for c in cmds)
        else:x0,y0,x1,y1=bounds
        im=Image.new('I',(x1-x0,y1-y0))
        for _,_,_,x,y,m,key in sorted(cmds,key=lambda c:(-c[1],c[0],c[2],c[6]%2==0)):
            im.paste(key,(x-x0,y-y0,x-x0+m.width,y-y0+m.height),m)
        return np.bincount(np.asarray(im).ravel(),minlength=len(records)*2+1)
    def counts(hist,i):
        b=int(hist[2*i+1]);d=int(hist[2*i+2]);return b,d,d/max(1,b)
    limits={}
    for i,rec in enumerate(records):
        low,high=0,len(props[i]);target=rec['target']
        if not bases[i]:limits[i]=min(36,high);continue
        while low<high:
            mid=(low+high)//2
            _,_,r=counts(render(bases[i]+props[i][:mid]),i)
            if r<target:low=mid+1
            else:high=mid
        limits[i]=max(low,min(32,len(props[i]))) if rec['count']<=3 else low
    for iteration in range(12):
        cmds=[c for i in bases for c in bases[i]+props[i][:limits[i]]]
        hist=render(cmds);changed=False
        for i,rec in enumerate(records):
            b,d,r=counts(hist,i)
            rec.update(buildingPixels=b,decorPixels=d,areaRatio=round(r,3),decorCount=limits[i])
            if not b:continue
            low,high=(.97,1.032) if rec['dense'] else (1.19,100)
            if low<=r<=high:continue
            delta=max(1,round(abs(rec['target']-r)*b/(max(1,d)/max(1,limits[i]))*.77))
            nxt=max(0,min(len(props[i]),limits[i]+(delta if r<low else -delta)))
            if nxt!=limits[i]:changed=True;limits[i]=nxt
        if not changed:break
    selected=[p for i,rec in enumerate(records) for p in proposals[rec['id']][:limits[i]]]
    hist=render([c for i in bases for c in bases[i]+props[i][:limits[i]]])
    for i,rec in enumerate(records):
        b,d,r=counts(hist,i);rec.update(buildingPixels=b,decorPixels=d,areaRatio=round(r,3) if b else None,decorCount=limits[i])
    # Waterfront and connector parks belong to no building parcel. Their vegetation sits back from perimeter roads.
    selected.extend(gardens.parks(blocks))
    gardens.complete_styles(selected)
    # A small scale correction on street furniture closes the gap left by the last whole prop.
    # Paint neighbouring parks too, so a tree canopy crossing a block boundary counts as an occluder.
    for attempt in range(12):
        cmds=[c for v in bases.values() for c in v]
        for sid,u,v,h,idx in selected:
            if idx<0:cmds.append(command(sid,u,v,h,len(records),True))
            else:cmds.append(command(sid,u,v,h,idx,True,records[idx]['decorScale']))
        hist=render(cmds);adjustments=[]
        for i,rec in enumerate(records):
            b,d,r=counts(hist,i)
            rec.update(buildingPixels=b,decorPixels=d,areaRatio=round(r,4) if b else None,decorCount=limits[i])
            if rec['dense'] and b and abs(r-1)>.007:
                factor=round(max(DECOR_SCALE_RANGE[0],min(DECOR_SCALE_RANGE[1],rec['decorScale']*(1/r)**.43)),4)
                if factor!=rec['decorScale']:adjustments.append((rec,factor))
        if not adjustments or attempt==11:break
        for rec,factor in adjustments:rec['decorScale']=factor
    ids=[gardens.members[u,v] for _,u,v,_,_ in selected]
    return records,selected,dict(groups=gardens.scenes,instances=ids)

