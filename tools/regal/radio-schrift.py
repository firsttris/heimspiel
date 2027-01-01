from PIL import Image,ImageDraw,ImageFont
F="/usr/share/fonts/google-noto/NotoSans-%s.ttf"; f=lambda n,w="Medium":ImageFont.truetype(F%w,n)
import math
NAMES=["★","Pop","Rock","Dance","80er","Schlager","Klassik","News","Kinder","Regional"]
for art,farbe in (("taste",(60,40,24)),("gedrueckt",(200,70,10))):
    for i,n in enumerate(NAMES):
        k=Image.new("RGB",(660,330),(226,208,172)); e=ImageDraw.Draw(k)
        if n=="★": e.polygon([(330+(88 if j%2==0 else 38)*math.sin(j*math.pi/5),170-(88 if j%2==0 else 38)*math.cos(j*math.pi/5)) for j in range(10)],fill=farbe)
        else: e.text((330,160),n,font=f(136,"Bold"),fill=farbe,anchor="mm")
        k.save(f"{art}{i}.png")
