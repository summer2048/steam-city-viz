"""Bake an isometric two-triangle heightfield into matching far and near textures."""
from collections import defaultdict
from functools import lru_cache
from math import ceil, floor, sin
import json
import numpy as np

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageEnhance

from tag_projection import bend
from tag_materials import MEADOW, PROFILES, Surfaces, choose, field, lane_mask
from tag_blocks import SPAN, Y_STEP, cast_shadow, project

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


def road_info(u,v,plan):
    width=plan.get((u,v),0)
    if not width:return -1,0
    age=52-project(u,v)[1]/Y_STEP
    kind=surface(age)
    if width==1:return min(kind,2),0
    if kind!=4:return kind,0
    # Only designated lowland crossings receive ramps. Other new-town streets stay at grade.
    crosses_lowland=(v//SPAN==-3 and v%SPAN<=1 and u//SPAN in (-2,-1)) or (u//SPAN==-3 and u%SPAN<=1 and v//SPAN==-2)
    if not crosses_lowland:return 3,0
    # Raised links are straight viaduct spans. Intersections and the ends meet the local street at grade.
    along=(u%SPAN if v%SPAN<=1 else v%SPAN)
    if along<3 or along>=SPAN-1:return 3,0
    deck=min(36,max(0,(along-2)*8),max(0,(SPAN-1-along)*8))
    return 4,deck


def base_texture(u,v,occupied,core,plan,verge,edges,height,bank):
    age=52-project(u,v)[1]/Y_STEP
    era=max(0,min(2,int((age-19)/67*3)))
    kind,deck=road_info(u,v,plan)
    lane=edges.get((u,v),0)
    curve=plan.curves.get((u,v),0)
    curve_code=(1+3*(curve-1)+min(surface(age),2))<<10 if curve else 0
    # Broad patches retain their grain around bends and along a run of neighbouring lots.
    pu=floor((u+2.6*sin(v*.14))/7);pv=floor((v+2.3*sin(u*.11))/8)
    patch=(pu*73856093)^(pv*19349663)
    condition=(floor((u+v*.35)/11)+2*floor((v-u*.22)/13))%3
    if kind>=0:
        if plan[u,v]==1:
            motif=(0,2,5)[kind]
            ports=sum(1<<i for i,(du,dv) in enumerate(((1,0),(0,1),(-1,0),(0,-1))) if (u+du,v+dv) in plan)
            lane|=ports<<6
        else:
            options=((1,),(3,4),(6,8),(7,),(6,))[kind]
            motif=options[patch%len(options)]
        n=97+3*motif+condition
        return n,kind,deck,lane|curve_code
    near_build=any((u+i,v+j) in occupied for i,j in ((0,0),(0,1),(1,0),(-1,0),(0,-1)))
    if (u,v) in bank:family=0
    elif near_build or ((u,v) in verge and (u,v) in core):family=4
    elif height>66 or (field(u,v)>.25 and (u,v) not in core):family=1
    else:family=2
    n=16+27*family+3*(patch%9)+condition
    return n,-1,0,(era*16+lane if lane else 0)|curve_code


def landscape_wash(cells,bounds,core,verge,occupied,levels,shore_distance):
    """One world-space colour field shared between the baked ground and the live mesh."""
    left,top,width,height=bounds
    step=16
    wash=Image.new('RGB',(width//step,height//step),(128,128,128))
    brush=ImageDraw.Draw(wash)
    edge=Image.new('L',wash.size);edge_brush=ImageDraw.Draw(edge)
    pigments=[tuple(bytes.fromhex(row[1][1:])) for row in PROFILES]
    for x,y,n,k,u,v,c,deck,lane in cells:
        pos=u,v
        z=levels[pos]
        near=any((u+a,v+b) in occupied for a,b in ((0,0),(1,0),(-1,0),(0,1),(0,-1)))
        era=max(0,min(2,int((52-project(u,v)[1]/Y_STEP-19)/67*3)))
        classic=(choose(u,v,era,near,pos in core,pos in verge)-100)//4
        pigment=pigments[classic]
        # Warm paving stays localized to forecourts; open ground borrows sage from the regional plate.
        local=.22 if k>=0 else .91 if n>=124 else .62
        bank=max(0,1-shore_distance.get(pos,9)/9)**1.6
        # A broad normal follows the hill, including beside a locally level foundation.
        radius=4
        du=(levels.get((u+radius,v),z)-levels.get((u-radius,v),z))/(2*radius)
        dv=(levels.get((u,v+radius),z)-levels.get((u,v-radius),z))/(2*radius)
        shade=max(-.19,min(.17,.030*du+.015*dv))+.012*field(u*.48,v*.48)
        if pos in occupied:shade-=.045
        gains=[]
        for base,col,sand,warm in zip(MEADOW,pigment,(201,199,161),(1.05,1.,.78)):
            target=((1-local)*base+local*col)*(1-bank)+sand*bank
            gains.append(round(128*(target/base)*(1+warm*shade)))
        points=[((x+dx-left)/step,(y+dy-corner-top)/step)
                for (dx,dy),corner in zip(((64,0),(128,32),(64,64),(0,32)),c)]
        brush.polygon(points,fill=tuple(gains))
        distance=shore_distance.get(pos,9)
        edge_brush.polygon(points,fill=(16,115,219)[distance] if distance<3 else 255)
    wash=wash.filter(ImageFilter.GaussianBlur(5.5))
    wash.putalpha(edge.filter(ImageFilter.GaussianBlur(2.7)))
    return wash


def bake(out,blocks,occupied,core,plan,land,heights,z,sprites,images,props,records,edges):
    folder=out/'mesh';folder.mkdir(exist_ok=True)
    surfaces=Surfaces(images)
    directions=((1,0),(-1,0),(0,1),(0,-1))
    fringe={p for p in land if any((p[0]+a,p[1]+b) not in land for a,b in directions)}
    shore_distance={p:0 for p in fringe}
    for distance in range(1,9):
        fringe={(u+a,v+b) for u,v in fringe for a,b in directions if (u+a,v+b) in land and (u+a,v+b) not in shore_distance}
        shore_distance.update(dict.fromkeys(fringe,distance))
    bank={p for p,distance in shore_distance.items() if distance<=3}
    verge={(u+a,v+b) for u,v in plan for a,b in ((1,0),(0,1),(-1,0),(0,-1),(2,0),(-2,0),(0,2),(0,-2))}
    def uv(a,b):return round(64+64*(a-b)),round(32+32*(a+b))
    @lru_cache(None)
    def painted_road(n,kind):
        # Main streets keep the original dirt-to-asphalt progression and clear curb markings.
        im=images[f'G{(4,5,14,14,15)[kind]:03}']
        alpha=im.getchannel('A')
        grey=im.convert('L')
        palette=[('#83745b','#bdaf8d'),('#716d61','#bbb5a0'),('#898b85','#cdcbbf'),('#545956','#83877f'),('#54585a','#848987')]
        from PIL import ImageOps
        road=ImageOps.colorize(grey,*palette[kind]).convert('RGBA')
        detail=surfaces.painted(n).convert('L')
        detail=ImageOps.colorize(detail,*palette[kind]).convert('RGBA')
        im=Image.blend(road,detail,.12);im.putalpha(alpha)
        return im

    yy,xx=np.indices((64,128))
    px=(xx+.5-64)/128;py=(yy+.5-32)/64
    du,dv=px+py,py-px

    @lru_cache(None)
    def arc_mask(shape,kind):
        dx,dy,su,sv,radius=plan.shapes[shape]
        distance=np.abs(np.hypot(np.maximum(0,dx-su*du),np.maximum(0,dy-sv*dv))-radius)
        strength=np.clip(((.41 if kind==2 else .36)-distance)/.038,0,1)
        return Image.fromarray(np.rint(255*strength).astype('uint8'))

    @lru_cache(None)
    def source(n,kind,u,v,at_intersection,lane):
        curve,lane=divmod(lane,1024)
        if curve:
            shape,finish=divmod(curve-1,3)
            mask=arc_mask(shape,finish)
            if kind>=0:
                bg=surfaces.painted(70+(n%3))
                if lane&15:mask=ImageChops.lighter(mask,lane_mask(lane&15))
            else:
                bg=surfaces.footpath(n,lane) if lane else surfaces.painted(n)
            paint=painted_road((97,103,112)[finish]+(n-16)%3,finish)
            return Image.composite(paint,bg,mask)
        if kind<0:return surfaces.footpath(n,lane) if lane else surfaces.painted(n)
        im=painted_road(n,kind).copy()
        alpha=im.getchannel('A')
        ports=lane>>6
        if ports:
            # A single worn track has grass shoulders, rounded ends and a real curb approach.
            under=surfaces.painted(70+(n%3))
            return Image.composite(im,under,lane_mask(ports|(lane&15),.41 if kind==2 else .36))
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
                kind,_=road_info(u,v,plan)
                if kind>=0:use[kind]+=1
        rec['roadTypes']=[MATERIALS[k] for k in sorted(use,key=lambda k:-use[k])]
    for u,v in sorted(land,key=lambda c:(sum(c),c[0])):
        n,k,deck,lane=base_texture(u,v,occupied,core,plan,verge,edges,z[u,v],bank);mats[k]+=1
        surface_counts[f'G{n:03}']+=1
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
    wash=landscape_wash(cells,(left,top,width,height),core,verge,occupied,z,shore_distance)
    wash.save(out/'ground-wash.webp',lossless=True,method=4)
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
        return tuple(round(max(.92,min(1.08,1+.004*du+.0025*dv)),2) for du,dv in ((h2-h3,h3-h0),(h1-h0,h2-h1)))
    @lru_cache(None)
    def deck_corner(u,v):
        values=[road_info(u+i,v+j,plan)[1] for i,j in [(0,0),(-1,0),(0,-1),(-1,-1)]]
        raised=[v for v in values if v]
        return round(sum(raised)/len(raised)) if raised else 0
    far=Image.new('RGBA',(round(width*FAR),round(height*FAR)))
    silhouette=Image.new('L',far.size)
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
            corners_xy=[(64,0),(128,32),(64,64),(0,32)]
            for k,l,neighbour in [(1,2,(a+1,b)),(2,3,(a,b+1))]:
                if road_info(*neighbour,plan)[1]>0:continue
                end1=point(x+corners_xy[k][0],y+corners_xy[k][1]-lifted[k])
                end2=point(x+corners_xy[l][0],y+corners_xy[l][1]-lifted[l])
                painter.polygon([end1,end2,(end2[0],end2[1]+4),(end1[0],end1[1]+4)],fill='#646b67')
                painter.line([end1,end2],fill='#cad0b7',width=2)
            if max(u,v)%5==0:
                for off in [31,63]:
                    painter.line((px+off,py+26,px+off-2,py+26+round(deck*NEAR)),fill='#777b71',width=4)
            part.alpha_composite(tile,(px-1,py))
        if not part.getbbox():continue
        # Sample the same pigment field, in world coordinates, on both sides of every chunk.
        step=CHUNK//16
        gain=wash.resize(part.size,Image.Resampling.BILINEAR,box=(i*step,j*step,(i+1)*step,(j+1)*step))
        tile_size=round(CHUNK*FAR)
        geometry=part.getchannel('A').resize((tile_size,tile_size),Image.Resampling.LANCZOS)
        silhouette.paste(geometry,(i*tile_size,j*tile_size))
        pixels=np.array(part);modulation=np.asarray(gain)
        pixels[:,:,:3]=np.minimum(255,(pixels[:,:,:3].astype('uint16')*modulation[:,:,:3]+64)//128)
        pixels[:,:,3]=(pixels[:,:,3].astype('uint16')*modulation[:,:,3]+127)//255
        part=Image.fromarray(pixels)
        name=f'{i}-{j}.webp';part.save(folder/name,quality=81,method=3)
        far.alpha_composite(part.resize((int(CHUNK*FAR),int(CHUNK*FAR)),Image.Resampling.LANCZOS),(int(i*CHUNK*FAR),int(j*CHUNK*FAR)))
        chunks.append([i,j])
    alpha=silhouette.filter(ImageFilter.GaussianBlur(7))
    # Landmark placement follows the surveyed footprint, including its feathered edge.
    footprint=ImageChops.lighter(silhouette,alpha.point(lambda a:255 if a>1 else 0))
    footprint.save(out/'city-footprint.png')
    # Let the feathered ground meet the regional backdrop directly.
    far.save(out/'terrain.webp',quality=82,method=4)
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
    layout.save(out/'mesh-materials.webp',quality=89,method=4)
    shadow_uv={};shadow_parts=[];sx=sy=2;rowheight=0
    for sid,(im,anchor) in sorted(shadows.items()):
        small=im.resize((max(1,round(im.width*.65)),max(1,round(im.height*.65))),Image.Resampling.LANCZOS)
        if sx+small.width+4>2048:sx=2;sy+=rowheight+4;rowheight=0
        shadow_parts.append((small,(sx,sy)));shadow_uv[sid]=[sx,sy,*small.size,*im.size,*anchor]
        sx+=small.width+4;rowheight=max(rowheight,small.height)
    shadow_sheet=Image.new('RGBA',(2048,sy+rowheight+2))
    for im,xy in shadow_parts:shadow_sheet.alpha_composite(im,xy)
    shadow_sheet.save(out/'mesh-shadows.webp',lossless=True,method=4)
    guides=[[u,v,du,dv] for (u,v),(du,dv) in sorted(plan.guides.items()) if du or dv]
    (out/'height-mesh.json').write_text(json.dumps(dict(vertices=[[u,v,h] for (u,v),h in sorted(heights.items())],cells=mesh,materials=tile_uv,shadows=shadow_uv,curveGuides=guides),separators=(',',':')),encoding='utf8')
    return dict(bounds=[left,top,width,height],chunkSize=CHUNK,chunks=chunks,tilesCount=len(land),
                materials={MATERIALS[k]:mats[k] for k in range(5)},heightRange=[min(heights.values()),max(heights.values())],
                decor=[[s,u,v,h,records[idx]['id'] if idx>=0 else None] for s,u,v,h,idx in props],blocks=records,
                surfaceFamilies=surface_counts,groundWash='ground-wash.webp',blockSpan=SPAN,auditScale=.25,mesh='height-mesh.json')

