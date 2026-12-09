"""Registered environment art used by the second-act ground mesh and scenery."""
from io import BytesIO
import json
from pathlib import Path
from zipfile import ZipFile
from PIL import Image

PACK=Path(__file__).resolve().parents[1]/'artkit/tag-atlas/environment.zip'


def read_art(prefixes):
    rows=[]
    with ZipFile(PACK) as archive:
        jobs=json.loads(archive.read('逐件清单.json'))['jobs']
        for job in jobs:
            sid=job['id']
            if sid[0] not in prefixes:continue
            row=json.loads(archive.read('登记/'+sid+'.json'))
            row['habitat']=job['habitat']
            with Image.open(BytesIO(archive.read(row['png']))) as source:
                im=source.convert('RGBA')
            if list(im.size)!=row['size']:
                raise ValueError(f'{sid}: image and registration dimensions differ')
            rows.append((row,im))
    return sorted(rows,key=lambda pair:pair[0]['id'])


# Heights in the same projected pixels as the original 95 px street lamp.
# The second axis of each row follows the seven objects in that habitat.
PROP_HEIGHTS=(
    (87,87,78,67,84,74,101), (67,69,101,111,71,81,143),
    (170,210,95,73,78,88,93), (85,77,62,66,75,74,81),
    (123,126,81,76,51,133,67), (143,119,68,115,66,113,106),
    (79,83,78,82,71,72,75), (105,80,66,99,86,59,88),
    (122,57,78,80,76,84,91),
)


def furniture_scale(row,im):
    habitat,offset=divmod(int(row['id'][1:])-36,35)
    max_height=PROP_HEIGHTS[habitat][offset//5]
    if im.height<=max_height:return im
    resized=im.resize((max(1,round(im.width*max_height/im.height)),max_height),Image.Resampling.LANCZOS)
    row['anchor_px']=[round(a*new/old) for a,new,old in zip(row['anchor_px'],resized.size,im.size)]
    return resized


def landscape_sheet(folder):
    art=read_art('T')
    widths=512;gap=4;cols=4;sheet=Image.new('RGBA',(cols*(widths+2*gap),1))
    y=0;rects={}
    for start in range(0,len(art),cols):
        row=[]
        for meta,im in art[start:start+cols]:
            im.thumbnail((widths,widths),Image.Resampling.LANCZOS)
            row.append((meta,im))
        height=max(im.height for _,im in row)+gap*2
        expanded=Image.new('RGBA',(sheet.width,y+height))
        expanded.paste(sheet);sheet=expanded
        for col,(meta,im) in enumerate(row):
            x=col*(widths+2*gap)+gap
            sheet.alpha_composite(im,(x,y+gap))
            rects[meta['id']]={'rect':[x,y+gap,*im.size],'name':meta['name']}
        y+=height
    sheet.save(folder/'landforms.webp',quality=88,method=4)
    return rects

