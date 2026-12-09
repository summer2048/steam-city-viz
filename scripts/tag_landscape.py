"""Paint regional relief around the surveyed city and fit natural features into vacant lots."""
from collections import Counter
import json
from pathlib import Path
from tag_environment import landscape_sheet
from math import ceil, hypot
from PIL import Image, ImageDraw, ImageFilter
import numpy as np
from tag_projection import project

# Ridge centres and radii use fractions of the city's original bounds. The main
# island owns its own mesh; these hills connect its outskirts to the estuary.
RIDGES=[
    (-.07,.01,.31,.094,-.28,1.05),(.115,.096,.15,.079,.52,.91),
    (.397,-.105,.22,.073,-.22,.72),(.52,-.012,.147,.056,.50,.72),
    (.945,-.025,.286,.087,-.32,.93),(1.075,.145,.165,.076,.39,.82),
    (-.15,.69,.31,.105,-.40,.80),(.056,.755,.135,.060,.46,.74),
    (.11,1.17,.315,.106,.24,.91),(.35,1.065,.142,.058,-.40,.69),
    (.766,.97,.202,.072,-.34,.74),(.97,.856,.187,.066,-.44,.69),
    (1.16,.74,.155,.088,.37,.86),(.53,1.38,.232,.080,-.18,.7)
]
def regional_plate(folder,bounds,forms):
    x0,y0,world_w,world_h=bounds
    region=[x0-.38*world_w,y0-.80*world_h,1.76*world_w,2.60*world_h]
    w=2120;h=round(w*region[3]/region[2]);density=w/region[2]
    x,y=np.meshgrid(np.linspace(-.38,1.38,w,dtype='f'),np.linspace(-.8,1.8,h,dtype='f'))
    rng=np.random.default_rng(1948)
    def noise(cols):
        small=rng.uniform(-1,1,(max(3,round(cols*h/w)),cols)).astype('f')
        return np.asarray(Image.fromarray(small).resize((w,h),Image.Resampling.BICUBIC))
    broad,fine,grain=noise(15),noise(59),noise(213)
    dx=x+.024*broad+.006*fine;dy=y+.045*noise(13)+.012*noise(54)
    ridge=np.zeros_like(x)
    for cx,cy,rx,ry,slope,amplitude in RIDGES:
        u=dx-cx;v=dy-cy-slope*u
        ridge=np.maximum(ridge,amplitude*np.exp(-1.48*((u/rx)**2+(v/ry)**2)))
    with Image.open(folder/'city-footprint.png') as im:
        island=im.resize((round(world_w*density),round(world_h*density)),Image.Resampling.BILINEAR)
    coast=Image.new('L',(w,h));coast.paste(island,(round((x0-region[0])*density),round((y0-region[1])*density)))
    def halo(radius):
        return np.asarray(coast.filter(ImageFilter.GaussianBlur(radius)),dtype='f')/255
    field=ridge+.50*halo(16)+.18*halo(44)+.071*fine+.030*broad+.016*grain
    # The region is an archipelago. Shallow shelves follow the elevated land.
    shore=.48
    sea=np.array([143,184,177]);shoal=np.array([193,212,186])
    tint=np.clip(field/shore,0,1)[...,None]
    water=sea+(shoal-sea)*tint
    height=np.maximum(field-shore,0)
    shore_tint=np.clip(height/.12,0,1)[...,None]
    meadow=np.array([165,181,144]);sand=np.array([216,205,163])
    land=sand+(meadow-sand)*shore_tint
    summit=np.clip((height-.18)/.49,0,1)[...,None]
    land=land*(1-summit)+np.array([185,181,152])*summit
    gy,gx=np.gradient(field)
    shade=np.clip(-gx*300-gy*345,-15,17)
    rings=np.maximum(0,1-np.abs((field-.45)% .093-.0465)/.005)
    land+=(shade-10*rings+4*grain+3*fine)[...,None]
    shoals=sum(np.maximum(0,1-abs(field-level)/.011) for level in (.22,.315,.376))
    water+=(3.5*broad+2.5*fine+7*shoals)[...,None]
    blend=np.clip((field-shore)*140+.5,0,1)[...,None]
    rgb=water*(1-blend)+land*blend
    # Thin, irregular water gleams follow the horizontal plane and avoid dry land.
    glint=np.maximum(0,1-abs(np.sin(y*1120+4*broad+2*fine))/.19)
    rgb+=(glint*np.clip(fine+.24,0,1)*8*(1-blend[...,0])+rng.normal(0,.90,(h,w)))[...,None]
    edge=np.minimum.reduce(((x+.38)/.16,(1.38-x)/.16,(y+.80)/.27,(1.80-y)/.27))
    alpha=222*np.clip(edge,0,1)
    result=Image.fromarray(np.dstack((np.clip(rgb,0,255),alpha)).astype('uint8'))
    # Small overlapping stands tie the larger mountain and wetland paintings into the coast.
    brush=ImageDraw.Draw(result)
    for cx,cy in zip(rng.integers(15,w-15,7500),rng.integers(15,h-15,7500)):
        if field[cy,cx]<shore+.075 or fine[cy,cx]<-.22 or coast.getpixel((int(cx),int(cy)))>8:continue
        for _ in range(int(rng.integers(6,20))):
            i,j=np.rint([cx+rng.normal(0,8),cy+rng.normal(0,3)]).astype(int)
            if not (0<=i<w and 4<=j<h and field[j,i]>shore+.040):continue
            height=int(rng.integers(3,7));tone=int(rng.integers(-4,7));opacity=int(alpha[j,i])
            brush.polygon([(i-2,j),(i,j-height),(i+2,j-1)],fill=(126+tone,149+tone,122+tone,opacity))
            brush.line((i-1,j-1,i,j-height+1),fill=(153+tone,166+tone,128+tone,opacity))
    result.save(folder/'hinterland.webp',quality=84,method=5)

    # Keep entire scenic silhouettes outside the city's coastline. Rocky banks
    # seek the waterline, whereas peaks and forested ridges stay on higher land.
    city_pixels=np.asarray(coast)>8;occupied=np.zeros_like(city_pixels)
    outskirts=[]
    for key,u,v,span in OUTSKIRTS:
        _,_,sw,sh=forms[key]['rect'];bw=span*density;bh=bw*sh/sw
        tx=(x0+u*world_w-region[0])*density;ty=(y0+v*world_h-region[1])*density
        desired=.40 if key in ('T004','T005','T010','T014','T016') else .66
        options=[]
        for dx in range(-48,49,6):
            for dy in range(-36,37,6):
                cx,cy=round(tx+dx),round(ty+dy)
                l,r=round(cx-bw*.5)-2,round(cx+bw*.5)+3;t,b=round(cy-bh*.53)-2,round(cy+bh*.47)+3
                if l<0 or r>w or t<0 or b>h:continue
                if city_pixels[t:b,l:r].any() or occupied[t:b,l:r].any():continue
                ground=float(field[min(h-1,round(cy+bh*.27)),cx])
                options.append((hypot(dx,dy)+130*abs(ground-desired),cx,cy,l,r,t,b))
        if not options:continue
        _,cx,cy,l,r,t,b=min(options)
        occupied[t:b,l:r]=True
        outskirts.append([key,round(region[0]+cx/density),round(region[1]+cy/density),span])
    open_water=[]
    for cy in range(80,h-80,59):
        for cx in range(80,w-80,83):
            j=cy+int(17*fine[cy,cx]);i=cx+int(24*broad[cy,cx])
            if field[j,i]<shore-.15 and not occupied[j-4:j+5,i-8:i+9].any() and not city_pixels[j,i]:
                open_water.append([round(region[0]+i/density),round(region[1]+j/density)])
    return region,outskirts,open_water

# Groups follow the ridges, tidal shelves and inlets of the regional plate.
# The empty spaces between groups remain open water. Width is in world units.
OUTSKIRTS=[
    ('T002',.008,.008,3900),('T006',.115,.091,2150),('T019',.165,.127,1260),
    ('T002',.399,-.117,2540),('T015',.515,-.019,2100),
    ('T004',.909,-.03,2840),('T019',1.048,.11,1930),
    ('T014',.873,.205,1320),('T016',.819,.317,1370),
    ('T005',.772,.575,1540),('T010',.697,.611,1080),
    ('T001',-.025,.692,2490),('T019',.066,.756,1300),
    ('T014',.092,.854,1250),('T016',.35,1.063,2020),
    ('T006',.104,1.17,2900),('T010',.758,.967,2080),
    ('T004',.974,.854,2400),('T009',1.133,.729,1500)
]

def park_scenery(folder,atlas,nav,forms,outskirts):
    terrain=atlas['terrain'];x0,y0,ww,wh=terrain['bounds'];scale=1/20
    w,h=ceil(ww*scale),ceil(wh*scale)
    busy=Image.new('L',(w,h));pen=ImageDraw.Draw(busy)
    def px(x,y):return round((x-x0)*scale),round((y-y0)*scale)
    def site(u,v,z):
        x,y=project(u,v)
        return px(x,y-z)
    for u,v,z in nav['roads']:
        x,y=site(u,v,z);pen.polygon([(x-4,y),(x,y-3),(x+4,y),(x,y+3)],fill=255)
    for e in nav['entrances'].values():
        pen.line([site(*p) for p in e['walk']],fill=255,width=6)
    for animal in nav['animals']:
        for p in animal['patch']:
            x,y=site(*p);pen.rectangle((x-2,y-2,x+2,y+2),fill=255)
    sprites=atlas['sprites'];block_scale={b['id']:b['decorScale'] for b in terrain['blocks']}
    def reserve(sid,u,v,z,factor):
        s=sprites.get(sid)
        if not s:return
        x,y=site(u,v,z);ax,ay=s['anchor'];sw,sh=s['size'];k=scale*factor
        pen.rectangle((x-ax*k-1,y-ay*k-1,x+(sw-ax)*k+1,y+(sh-ay)*k+1),fill=255)
    for t in atlas['tags']:reserve(t['id'],*t['cell'],t['z'],1)
    for sid,u,v,z,b in terrain['decor']:reserve(sid,u,v,z,block_scale.get(b,1))
    mesh=json.loads((folder/terrain['mesh']).read_text(encoding='utf8'))
    levels={(u,v):z for u,v,z in mesh['vertices']}
    with Image.open(folder/'city-footprint.png') as im:
        city=im.resize((w,h),Image.Resampling.BOX)
    exterior=np.asarray(city)>8;used=np.asarray(busy).copy()>0
    span=terrain['blockSpan'];placed=[]

    def bounds_at(x,y,width,key):
        _,_,sw,sh=forms[key]['rect'];height=width*sh/sw
        l,t=px(x-width/2,y-height*.53);r,b=px(x+width/2,y+height*.47)
        return l-2,t-2,r+3,b+3

    civic=('T003','T008','T011','T013','T017')
    frequency=Counter(row[0] for row in outskirts)
    for i,block in enumerate(terrain['blocks']):
        if block['count']>6:continue
        bu,bv=block['grid']
        candidates=[]
        for du in range(4,span-2):
            for dv in range(4,span-2):
                u,v=bu*span+du,bv*span+dv
                z=(levels[u,v]+levels[u+1,v+1])/2
                x,y=project(u,v);y-=z
                pool=('T005','T010','T018','T014') if z<46 else ('T001','T012','T020','T007') if z<89 else ('T019','T009','T006','T015')
                choices=(*pool,civic[i%len(civic)],*(key for key in civic if not frequency[key]))
                for key in set(choices):
                    for width in (1250,920,680,500,380,285):
                        l,t,r,b=bounds_at(x,y,width,key)
                        if l<0 or t<0 or r>w or b>h:continue
                        if used[t:b,l:r].any() or not exterior[t:b,l:r].all():continue
                        candidates.append((not frequency[key],width/(1+.34*frequency[key]),width,-hypot(du-span/2,dv-span/2),key,x,y,l,t,r,b))
                        break
        if candidates:
            _,_,width,_,key,x,y,l,t,r,b=max(candidates)
            frequency[key]+=1
            used[t:b,l:r]=True;placed.append([key,round(x),round(y),width])
    # Reserve entire pond bounds, including the reed fringe, on vacant low ground.
    ponds=[]
    cells=sorted((z,u,v) for (u,v),z in levels.items() if z<46)
    for radius in (355,255,175):
        for z,u,v in cells:
            x,y=project(u,v);y-=z
            if any(hypot(x-a,y-b)<1350 for a,b,*_ in ponds):continue
            cx,cy=px(x,y);rw,rh=ceil(radius*scale)+1,ceil(radius*.55*scale)+1
            if cx-rw<0 or cy-rh<0 or cx+rw>=w or cy+rh>=h:continue
            area=np.s_[cy-rh:cy+rh+1,cx-rw:cx+rw+1]
            if used[area].any() or not exterior[area].all():continue
            if not all(levels.get((u+i,v+j),999)<48 for i,j in ((2,0),(-2,0),(0,2),(0,-2))):continue
            ponds.append([round(x),round(y),radius]);used[area]=True
            if len(ponds)>=18:break
        if len(ponds)>=18:break
    return placed,ponds

def build(folder,atlas,nav):
    forms=landscape_sheet(folder)
    region,outskirts,open_water=regional_plate(folder,atlas['terrain']['bounds'],forms)
    parks,ponds=park_scenery(folder,atlas,nav,forms,outskirts)
    return dict(bounds=region,plate='hinterland.webp',sheet='landforms.webp',
                ponds=ponds,openWater=open_water,rects={k:r['rect'] for k,r in forms.items()},outskirts=outskirts,parks=parks)

if __name__=='__main__':
    import sys
    folder=Path(sys.argv[1]);path=folder/'atlas.json'
    atlas=json.loads(path.read_text(encoding='utf8'))
    atlas['terrain']['landscape']=build(folder,atlas,json.loads((folder/'navigation.json').read_text(encoding='utf8')))
    path.write_text(json.dumps(atlas,ensure_ascii=False,separators=(',',':')),encoding='utf8')
    result=atlas['terrain']['landscape']
    print(len(result['outskirts']),'coastal features,',len(result['parks']),'clear park sites')

