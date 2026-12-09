"""Bake an isometric two-triangle heightfield into matching far and near textures."""
from collections import defaultdict
from functools import lru_cache
from math import ceil, floor, sin
import json

from PIL import Image, ImageDraw, ImageFilter, ImageEnhance

from tag_projection import bend
from tag_materials import PROFILES, Surfaces, choose
from tag_blocks import SPAN, Y_STEP, cast_shadow, project, road_cell

CHUNK=1024
NEAR=.75
FAR=.25
MATERIALS=['dirt','gravel','concrete','asphalt','viaduct']


def surface(age):
    if age<39:return 0
    if age<50:return 1
    if age<61:return 2
    if age<73:return 3
    return 4


def road_info(u,v,core):
    if (u,v) not in core or not road_cell(u,v):return -1,0
    age=52-project(u,v)[1]/Y_STEP
    kind=surface(age)
    if kind!=4:return kind,0
    # Only designated lowland crossings receive ramps. Other new-town streets stay at grade.
    crosses_lowland=(v//SPAN==-3 and v%SPAN<=1 and u//SPAN in (-2,-1)) or (u//SPAN==-3 and u%SPAN<=1 and v//SPAN==-2)
    if not crosses_lowland:return 3,0
    # Raised links are straight viaduct spans. Intersections and the ends meet the local street at grade.
    along=(u%SPAN if v%SPAN<=1 else v%SPAN)
    if along<3 or along>=SPAN-1:return 3,0
    deck=min(36,max(0,(along-2)*8),max(0,(SPAN-1-along)*8))
    return 4,deck


def base_texture(u,v,occupied,core,edges):
    age=52-project(u,v)[1]/Y_STEP
    era=max(0,min(2,int((age-19)/67*3)))
    kind,deck=road_info(u,v,core)
    lane=edges.get((u,v),0)
    if kind>=0:return [4,5,14,14,15][kind],kind,deck,lane
    near_build=(u,v) in occupied or any((u+i,v+j) in occupied for i,j in [(0,1),(1,0),(-1,0),(0,-1)])
    return choose(u,v,era,near_build,(u,v) in core),-1,0,(era*16+lane if lane else 0)


def bake(out,blocks,occupied,core,land,heights,z,sprites,images,props,records,edges):
    folder=out/'mesh';folder.mkdir(exist_ok=True)
    surfaces=Surfaces(images)
    def uv(a,b):return round(64+64*(a-b)),round(32+32*(a+b))
    @lru_cache(None)
    def source(n,kind,u,v,at_intersection,lane):
        if n>=100:return surfaces.footpath(n,lane) if lane else surfaces.tile(n)
        im=images[f'G{n:03}'].copy()
        if kind<0:return im
        # Transfer the grain of the generated ground tile to each street material.
        alpha=im.getchannel('A')
        grey=im.convert('L')
        palette=[('#816344','#c7aa75'),('#716d61','#bbb5a0'),('#898b85','#cdcbbf'),('#484b4d','#747575'),('#54585a','#848987')]
        from PIL import ImageOps
        im=ImageOps.colorize(grey,*palette[kind]).convert('RGBA');im.putalpha(alpha)
        d=ImageDraw.Draw(im)
        def line(points,color,width=2):d.line([uv(a,b) for a,b in points],fill=color,width=width)
        light=['#cbb17e','#b3ad9a','#c7c9b5','#d4c99e','#e4d9b2'][kind]
        edge=['#977c56','#93917e','#8a9286','#a4a593','#a9b0aa'][kind]
        def curb_segments(bit):
            return [(-.5,-.22),(.22,.5)] if lane&bit else [(-.5,.5)]
        if not at_intersection:
            if u in (0,1):
                curb=-.43 if u==0 else .43
                for a,b in curb_segments(4 if u==0 else 1):line([(curb,a),(curb,b)],edge,2 if kind>1 else 1)
                if u==0 and kind>=2:line([(.46,-.38),(.46,.02)],light,2)
                if kind==0:line([(curb*.35,-.5),(curb*.35,.5)],'#ab926a',2)
            if v in (0,1):
                curb=-.43 if v==0 else .43
                for a,b in curb_segments(8 if v==0 else 2):line([(a,curb),(b,curb)],edge,2 if kind>1 else 1)
                if v==0 and kind>=2:line([(-.38,.46),(.02,.46)],light,2)
                if kind==0:line([(-.5,curb*.35),(.5,curb*.35)],'#ab926a',2)
        if kind>=2 and not at_intersection:
            if u in (2,SPAN-1) and v<=1:
                for shift in [-.36,-.12,.12,.36]:line([(-.24,shift),(.18,shift)],light,3)
            if v in (2,SPAN-1) and u<=1:
                for shift in [-.36,-.12,.12,.36]:line([(shift,-.24),(shift,.18)],light,3)
        im.putalpha(alpha)
        return im

    @lru_cache(maxsize=3500)
    def warp(n,kind,u,v,corners,light,lane):
        # Pixel x remains linear. The two inverse affine transforms meet on the rear-to-front diagonal.
        h0,h1,h2,h3=corners
        top,right,front,left=-h0,32-h1,64-h2,32-h3
        y0=min(top,right,front,left);height=max(top,right,front,left)-y0+1
        stretch=(front-top)/64
        if stretch<=.1:raise ValueError('Inverted ground triangle')
        raw=source(n,kind,u,v,u<2 and v<2,lane)
        im=Image.new('RGBA',(128,height))
        for start,end,side,dx in [(0,64,left,-64),(64,128,right,64)]:
            slope=(side-top-32*stretch)/dx
            coeff=(1,0,start,-slope/stretch,1/stretch,(y0-top-slope*(start-64))/stretch)
            half=raw.transform((end-start,height),Image.Transform.AFFINE,coeff,Image.Resampling.BILINEAR)
            # Two triangle normals share the same sun as the sprites. Flattened foundations remain level.
            shade=light[0 if start==0 else 1]
            half=ImageEnhance.Brightness(half).enhance(shade)
            im.paste(half,(start,0))
        return im,y0

    cells=[];mesh=[];mats=defaultdict(int);surface_counts=defaultdict(int)
    for rec in records:
        u0,v0=[n*SPAN for n in rec['grid']]
        points=[(u0+i,v0) for i in range(1,SPAN+1,3)]+[(u0+SPAN,v0+j) for j in range(1,SPAN+1,3)]
        points += [(u0+i,v0+SPAN) for i in range(SPAN,0,-3)]+[(u0,v0+j) for j in range(SPAN,0,-3)]
        rec['ring']=[[project(u,v)[0],round(project(u,v)[1]-z[u,v])] for u,v in points]
        use=defaultdict(int)
        for i in range(SPAN):
            for u,v in [(u0+i,v0),(u0,v0+i),(u0+i,v0+SPAN),(u0+SPAN,v0+i)]:
                kind,_=road_info(u,v,core)
                if kind>=0:use[kind]+=1
        rec['roadTypes']=[MATERIALS[k] for k in sorted(use,key=lambda k:-use[k])]
    for u,v in sorted(land,key=lambda c:(sum(c),c[0])):
        n,k,deck,lane=base_texture(u,v,occupied,core,edges);mats[k]+=1
        if n>=100:surface_counts[PROFILES[(n-100)//4][0]]+=1
        hs=[heights[u,v],heights[u+1,v],heights[u+1,v+1],heights[u,v+1]]
        x,y=project(u,v);baseline=32*(u+v)
        offsets=[round(bend(x+dx,baseline+dy)-bend(x,baseline)) for dx,dy in [(0,-32),(64,0),(0,32),(-64,0)]]
        warped=[h-off for h,off in zip(hs,offsets)]
        hmin=min(warped);corners=tuple(h-hmin for h in warped)
        cells.append((x-64,y-32-hmin,n,k,u,v,corners,deck,lane))
        mesh.append([u,v,n,k,deck]+([lane] if lane else []))
    allx,ally=zip(*(project(u,v) for u,v in land))
    left=floor((min(allx)-180)/CHUNK)*CHUNK
    top=floor((min(ally)-390)/CHUNK)*CHUNK
    right=ceil((max(allx)+180)/CHUNK)*CHUNK
    bottom=ceil((max(ally)+160)/CHUNK)*CHUNK
    width,height=right-left,bottom-top
    # Spatial bins keep peak memory bounded even for a map much larger than a browser canvas.
    ground_bins=defaultdict(list)
    def bins_for(x,y,w,h):
        for i in range(floor((x-left)/CHUNK),floor((x+w-left)/CHUNK)+1):
            for j in range(floor((y-top)/CHUNK),floor((y+h-top)/CHUNK)+1):yield i,j
    for entry in cells:
        x,y,*_=entry
        for key in bins_for(x-7,y-115,145,243):ground_bins[key].append(entry)

    # Shadows remain separate from the ground so the light can move at all zoom levels.
    shadow_ids={t['id'] for group in blocks.values() for t in group}
    shadow_ids.update(sid for sid,*_ in props if sprites[sid]['cells'])
    shadows={sid:cast_shadow(images[sid],sprites[sid]['anchor']) for sid in shadow_ids if sid in images}

    @lru_cache(maxsize=1800)
    def near_ground(n,k,u,v,corners,light,lane):
        tile,dy=warp(n,k,u,v,corners,light,lane)
        return tile.resize((98,max(2,round(tile.height*NEAR)+1)),Image.Resampling.LANCZOS),dy
    def lighting(a,b,extra=(0,0,0,0)):
        h0,h1,h2,h3=(heights[a+i,b+j]+e for (i,j),e in zip([(0,0),(1,0),(1,1),(0,1)],extra))
        return tuple(round(max(.77,min(1.2,1+.015*du+.008*dv)),2) for du,dv in ((h2-h3,h3-h0),(h1-h0,h2-h1)))
    @lru_cache(None)
    def deck_corner(u,v):
        values=[road_info(u+i,v+j,core)[1] for i,j in [(0,0),(-1,0),(0,-1),(-1,-1)]]
        raised=[v for v in values if v]
        return round(sum(raised)/len(raised)) if raised else 0
    far=Image.new('RGBA',(round(width*FAR),round(height*FAR)))
    chunks=[]
    for i,j in sorted(ground_bins):
        if not (0<=i<width//CHUNK and 0<=j<height//CHUNK):continue
        cx,cy=left+i*CHUNK,top+j*CHUNK
        part=Image.new('RGBA',(int(CHUNK*NEAR),int(CHUNK*NEAR)))
        def point(x,y):return round((x-cx)*NEAR),round((y-cy)*NEAR)
        decks=[]
        for x,y,n,k,a,b,c,deck,lane in ground_bins[i,j]:
            u,v=a%SPAN,b%SPAN
            tile,dy=near_ground(n,k if not deck else 3,u if k>=0 else 3,v if k>=0 else 3,c,lighting(a,b),lane)
            px,py=point(x,y+dy);part.alpha_composite(tile,(px-1,py))
            if deck:decks.append((x,y,n,a,b,c,deck,lane))
        for x,y,n,a,b,c,deck,lane in decks:
            # Adjacent deck triangles share their raised vertices along the ramp.
            u,v=a%SPAN,b%SPAN
            extra=tuple(deck_corner(a+i,b+j) for i,j in [(0,0),(1,0),(1,1),(0,1)])
            lifted=tuple(c[k]+extra[k] for k in range(4))
            tile,dy=near_ground(n,4,u,v,lifted,lighting(a,b,extra),lane);px,py=point(x,y+dy)
            painter=ImageDraw.Draw(part)
            plan=[(64,0),(128,32),(64,64),(0,32)]
            for k,l,neighbour in [(1,2,(a+1,b)),(2,3,(a,b+1))]:
                if road_info(*neighbour,core)[1]>0:continue
                end1=point(x+plan[k][0],y+plan[k][1]-lifted[k])
                end2=point(x+plan[l][0],y+plan[l][1]-lifted[l])
                painter.polygon([end1,end2,(end2[0],end2[1]+4),(end1[0],end1[1]+4)],fill='#646b67')
                painter.line([end1,end2],fill='#cad0b7',width=2)
            if max(u,v)%5==0:
                for off in [31,63]:
                    painter.line((px+off,py+26,px+off-2,py+26+round(deck*NEAR)),fill='#777b71',width=4)
            part.alpha_composite(tile,(px-1,py))
        if not part.getbbox():continue
        name=f'{i}-{j}.webp';part.save(folder/name,quality=81,method=3)
        far.alpha_composite(part.resize((int(CHUNK*FAR),int(CHUNK*FAR)),Image.Resampling.LANCZOS),(int(i*CHUNK*FAR),int(j*CHUNK*FAR)))
        chunks.append([i,j])
    alpha=far.getchannel('A').filter(ImageFilter.GaussianBlur(7))
    coast=Image.new('RGBA',far.size)
    for thr,col in [(1,'#a7cabb'),(3,'#c1d9c8'),(13,'#9fbeaf'),(19,'#c7ddcc'),(44,'#acbfab'),(60,'#dcd5ac')]:
        coast.paste(col,(0,0,*coast.size),alpha.point(lambda a:255 if a>thr else 0))
    coast.alpha_composite(far);coast.save(out/'terrain.webp',quality=82,method=4)
    # Normalized materials and unreduced vertex elevations are also shipped for the live WebGL mesh.
    variants={}
    def kind_of(value):
        return value if value in (0,1,2,SPAN-1) else 3
    for u,v,n,k,deck,*extra in mesh:
        lane=extra[0] if extra else 0
        ui,vi=(kind_of(u%SPAN),kind_of(v%SPAN)) if k>=0 else (3,3)
        for material in ({3,4} if deck else {k}):
            key=f'{n}/{material}/{ui}/{vi}'+(f'/{lane}' if lane else '')
            if key not in variants:variants[key]=source(n,material,ui,vi,ui<2 and vi<2,lane)
    cols=max(12,ceil((len(variants)*68/132)**.5))
    layout=Image.new('RGBA',(132*cols,68*ceil(len(variants)/cols)))
    tile_uv={}
    for i,(key,im) in enumerate(sorted(variants.items())):
        tx,ty=(i%cols)*132+2,(i//cols)*68+2
        layout.alpha_composite(im,(tx,ty));tile_uv[key]=[tx,ty]
    layout.save(out/'mesh-materials.webp',lossless=True,method=4)
    shadow_uv={};shadow_parts=[];sx=sy=2;rowheight=0
    for sid,(im,anchor) in sorted(shadows.items()):
        small=im.resize((max(1,round(im.width*.65)),max(1,round(im.height*.65))),Image.Resampling.LANCZOS)
        if sx+small.width+4>2048:sx=2;sy+=rowheight+4;rowheight=0
        shadow_parts.append((small,(sx,sy)));shadow_uv[sid]=[sx,sy,*small.size,*im.size,*anchor]
        sx+=small.width+4;rowheight=max(rowheight,small.height)
    shadow_sheet=Image.new('RGBA',(2048,sy+rowheight+2))
    for im,xy in shadow_parts:shadow_sheet.alpha_composite(im,xy)
    shadow_sheet.save(out/'mesh-shadows.webp',lossless=True,method=4)
    (out/'height-mesh.json').write_text(json.dumps(dict(vertices=[[u,v,h] for (u,v),h in sorted(heights.items())],cells=mesh,materials=tile_uv,shadows=shadow_uv),separators=(',',':')),encoding='utf8')
    return dict(bounds=[left,top,width,height],chunkSize=CHUNK,chunks=chunks,tilesCount=len(land),
                materials={MATERIALS[k]:mats[k] for k in range(5)},heightRange=[min(heights.values()),max(heights.values())],
                decor=[[s,u,v,h,records[idx]['id'] if idx>=0 else None] for s,u,v,h,idx in props],blocks=records,
                surfaceFamilies=surface_counts,blockSpan=SPAN,auditScale=.25,mesh='height-mesh.json')

