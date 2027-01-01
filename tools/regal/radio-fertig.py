"""Ebenen zuschneiden: genaue Lage im Gesamtbild bestimmen, als webp ablegen."""
import sys,json,os
import numpy as np
from PIL import Image
e,ziel=sys.argv[1:3]; o=json.load(open(e+"/orte.json")); G=Image.open(e+"/aus.png").convert("RGB"); W,H=G.size; g=np.asarray(G).astype(np.float32).mean(2)
ab={}
def lage(name,ort):
    b=np.asarray(Image.open(f"{e}/{name}.png").convert("L")).astype(np.float32); h,w=b.shape; x0,y0=round(o[ort][0]*W),round(o[ort][1]*H); best=None
    for dy in range(-3,4):
        for dx in range(-3,4):
            a=g[y0+dy:y0+dy+h,x0+dx:x0+dx+w]
            if a.shape!=b.shape: continue
            # Nur die Kanten vergleichen, die Helligkeit unterscheidet sich.
            f=np.abs(np.diff(a,axis=1)-np.diff(b,axis=1)).mean()+np.abs(np.diff(a,axis=0)-np.diff(b,axis=0)).mean()
            if best is None or f<best[0]: best=(f,dx,dy)
    x,y=x0+best[1],y0+best[2]; print(name,w,h,"versatz",best[1:]); ab[ort]=[round(v,6) for v in(x/W,y/H,(x+w)/W,(y+h)/H)]
lage("an","radio"); lage("tasten-aus","tasten"); lage("knopf-aus0","knopf")
lage("links-aus","links"); A=Image.open(e+"/an.png").convert("RGB"); ax,ay=round(ab["radio"][0]*W),round(ab["radio"][1]*H)
# Die Knöpfe auch in die Gesamtbilder setzen: der linke bewegt sich nicht und hat keine eigene Ebene.
for ort,datei in(("links","links-{}"),("knopf","knopf-{}0")):
    x,y=round(ab[ort][0]*W),round(ab[ort][1]*H)
    G.paste(Image.open(f"{e}/{datei.format('aus')}.png").convert("RGB"),(x,y)); A.paste(Image.open(f"{e}/{datei.format('an')}.png").convert("RGB"),(x-ax,y-ay))
G.save(ziel+"/radio-aus.webp",quality=88,method=6)
A.save(ziel+"/radio-an.webp",quality=90,method=6)
for z in("aus","an"):
    Image.open(f"{e}/tasten-{z}.png").convert("RGB").save(f"{ziel}/radio-tasten-{z}.webp",quality=92,method=6)
    k=[Image.open(f"{e}/knopf-{z}{i}.png").convert("RGB") for i in range(90)]; w,h=k[0].size; s=Image.new("RGB",(w*10,h*9))
    for i,x in enumerate(k): s.paste(x,(w*(i%10),h*(i//10)))
    s.save(f"{ziel}/radio-knopf-{z}.webp",quality=90,method=6)
print(json.dumps(ab))
