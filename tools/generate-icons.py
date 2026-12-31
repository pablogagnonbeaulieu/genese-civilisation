#!/usr/bin/env python3
"""Génère les icônes PWA GENÈSE (procédural, DA Chronique vivante).
Requiert Pillow. Lancé par .github/workflows/icons.yml car le connecteur
GitHub de Muse ne pousse que des fichiers texte : les PNG sont produits
dans le dépôt même. Lancer depuis la racine du dépôt."""
from PIL import Image, ImageDraw, ImageChops
import math, os
def make(size, maskable=False):
    S=1024; im=Image.new('RGB',(S,S),(12,18,12)); d=ImageDraw.Draw(im,'RGBA')
    for r,a in [(470,30),(410,22),(350,16)]:
        d.ellipse([512-r,512-r,512+r,512+r],outline=(127,176,105,a),width=3)
    for x,y,r in [(150,180,6),(860,150,7),(900,760,6),(120,820,5),(760,90,5),(210,90,4)]:
        d.ellipse([x-r,y-r,x+r,y+r],fill=(233,185,73,200))
    scale=0.76 if maskable else 0.94
    cx,cy=512,545; R=335*scale
    d.ellipse([cx-R,cy-R,cx+R,cy+R],fill=(35,105,112,255))
    mask=Image.new('L',(S,S),0); ImageDraw.Draw(mask).ellipse([cx-R,cy-R,cx+R,cy+R],fill=255)
    # continents clipped to planet
    cont=Image.new('RGBA',(S,S),(0,0,0,0)); cd=ImageDraw.Draw(cont)
    blobs=[(-165,-105,190,120),(-30,-175,230,135),(150,-70,170,120),(-120,55,240,150),(105,115,190,115),(-205,150,130,95)]
    for dx,dy,w,h in blobs:
        x,y=cx+dx*scale,cy+dy*scale; w*=scale;h*=scale
        cd.ellipse([x-w/2,y-h/2,x+w/2,y+h/2],fill=(101,154,82,255))
        cd.ellipse([x-w/3,y-h/3,x+w/5,y+h/5],fill=(145,196,92,255))
    cont.putalpha(ImageChops.multiply(cont.split()[3],mask)); im.alpha_composite(cont) if im.mode=='RGBA' else im.paste(cont,(0,0),cont)
    d=ImageDraw.Draw(im,'RGBA')
    d.ellipse([cx-R,cy-R,cx+R,cy+R],outline=(127,200,232,255),width=max(4,int(11*scale)))
    # gold orbit arc
    d.arc([cx-R-55*scale,cy-R*0.55,cx+R+55*scale,cy+R*0.75],start=18,end=162,fill=(233,185,73,230),width=max(3,int(9*scale)))
    # sprout
    sx,sy=cx,cy+10*scale
    d.line([sx,sy+185*scale,sx,sy-150*scale],fill=(191,234,60,255),width=int(38*scale))
    def leaf(sign):
        # thick teardrop from stem top outward/up
        base=(sx,sy-120*scale); tip=(sx+sign*225*scale,sy-245*scale)
        pts=[]
        for i in range(25):
            t=i/24; x=base[0]+(tip[0]-base[0])*t; y=base[1]+(tip[1]-base[1])*t-math.sin(math.pi*t)*78*scale; pts.append((x,y))
        for i in range(24,-1,-1):
            t=i/24; x=base[0]+(tip[0]-base[0])*t; y=base[1]+(tip[1]-base[1])*t+math.sin(math.pi*t)*62*scale; pts.append((x,y))
        d.polygon(pts,fill=(191,234,60,255))
    leaf(-1); leaf(1)
    d.ellipse([sx-34*scale,sy-198*scale,sx+34*scale,sy-130*scale],fill=(233,185,73,255),outline=(12,18,12,255),width=5)
    return im.resize((size,size),Image.LANCZOS)
os.makedirs('icons',exist_ok=True)
for name,size,mask in [('icon-192.png',192,False),('icon-512.png',512,False),('icon-maskable-512.png',512,True),('apple-touch-icon.png',180,False)]:
    im=make(size,mask); q=im.quantize(colors=160,method=Image.MEDIANCUT)
    p=f'icons/{name}'; q.save(p,optimize=True); print(name,os.path.getsize(p))
