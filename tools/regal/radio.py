"""Das Radio im Regal, in Ebenen: blender -b -P radio.py -- <Zielordner> <Samples> <Auftrag> …

Auftraege: aus, an (ganzes Radio dunkel und eingeschaltet), tasten-aus, tasten-an (alle gedrueckt), knopf-aus, knopf-an (der rechte Knopf in allen Stellungen, KNOPF=von:bis waehlt aus), links-aus, links-an (der linke Knopf), orte.
Texturen (Poly Haven, siehe regal/QUELLEN.md) liegen neben dem Skript in tex/.
"""
import bpy,sys,json,math,random,os
from mathutils import Vector,Matrix
ARGS=sys.argv[sys.argv.index("--")+1:]; OUT,N,JOBS=ARGS[0],int(ARGS[1]),ARGS[2:]; D=os.path.dirname(os.path.abspath(__file__))+"/"
bpy.ops.wm.read_factory_settings(use_empty=True); s=bpy.context.scene; s.render.engine="CYCLES"
p=bpy.context.preferences.addons["cycles"].preferences; p.compute_device_type="HIP"; p.get_devices()
for d in p.devices: d.use=d.type=="HIP"
s.cycles.device="GPU"; s.render.threads_mode="FIXED"; s.render.threads=6
s.cycles.samples=N; s.cycles.use_denoising=True; s.cycles.denoiser="OPENIMAGEDENOISE"; s.cycles.max_bounces=10
s.render.resolution_x,s.render.resolution_y=1920,1080; s.view_settings.view_transform="AgX"; s.view_settings.look="AgX - Medium High Contrast"; s.view_settings.exposure=EXP if (EXP:=float(os.environ.get("EXP","0"))) else 0
w=bpy.data.worlds.new("w"); s.world=w; w.use_nodes=True; t=w.node_tree; b=next((n for n in t.nodes if n.type=="BACKGROUND"),None) or t.nodes.new("ShaderNodeBackground"); b.inputs[0].default_value=(.55,.68,1,1); b.inputs[1].default_value=.035
# Einheit 10 cm; x rechts, y nach hinten, z hoch
def mat(name,base=(.5,.5,.5),rough=.5,img=None,nor=None,ro=None,scale=1,tint=None,coat=0,strength=.5,rot=0,gamma=1,emit=0):
    m=bpy.data.materials.new(name); m.use_nodes=True; t=m.node_tree; t.nodes.clear(); o=t.nodes.new("ShaderNodeOutputMaterial")
    if emit:
        e=t.nodes.new("ShaderNodeEmission"); e.inputs[0].default_value=(*base,1); e.inputs[1].default_value=emit; t.links.new(e.outputs[0],o.inputs[0]); return m
    q=t.nodes.new("ShaderNodeBsdfPrincipled"); t.links.new(q.outputs[0],o.inputs[0]); q.inputs["Base Color"].default_value=(*base,1); q.inputs["Roughness"].default_value=rough; q.inputs["Coat Weight"].default_value=coat; q.inputs["Coat Roughness"].default_value=.12
    uv=t.nodes.new("ShaderNodeUVMap"); mp=t.nodes.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value=(scale,)*3; t.links.new(uv.outputs[0],mp.inputs[0])
    def im(f,data):
        n=t.nodes.new("ShaderNodeTexImage"); n.image=bpy.data.images.load(D+f,check_existing=True); n.interpolation="Cubic"
        if data: n.image.colorspace_settings.name="Non-Color"
        t.links.new(mp.outputs[0],n.inputs[0]); return n
    if img:
        n=im(img,False); last=n.outputs[0]
        if gamma!=1: g=t.nodes.new("ShaderNodeGamma"); g.inputs[1].default_value=gamma; t.links.new(last,g.inputs[0]); last=g.outputs[0]
        if tint: x=t.nodes.new("ShaderNodeMix"); x.data_type="RGBA"; x.blend_type="MULTIPLY"; x.inputs[0].default_value=1; t.links.new(last,x.inputs[6]); x.inputs[7].default_value=(*tint,1); last=x.outputs[2]
        t.links.new(last,q.inputs["Base Color"])
    if nor: n=im(nor,True); k=t.nodes.new("ShaderNodeNormalMap"); k.inputs[0].default_value=strength; t.links.new(n.outputs[0],k.inputs[1]); t.links.new(k.outputs[0],q.inputs["Normal"])
    if ro:
        n=im(ro,True); g=t.nodes.new("ShaderNodeMapRange"); g.inputs[3].default_value=rough-.15; g.inputs[4].default_value=rough+.15; t.links.new(n.outputs[0],g.inputs[0]); t.links.new(g.outputs[0],q.inputs["Roughness"])
    return m
def box(name,a,b,m,bevel=.02,along="x",seed=0):
    """Kasten von a nach b; das Muster läuft in Längsrichtung, jedes Teil bekommt ein anderes Stück."""
    me=bpy.data.meshes.new(name); x0,y0,z0=a; x1,y1,z1=b
    v=[(x,y,z) for x in(x0,x1) for y in(y0,y1) for z in(z0,z1)]; f=[(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)]
    me.from_pydata(v,[],f); uv=me.uv_layers.new(name="uv"); r=random.Random(name+str(seed)); ou,ov=r.random()*9,r.random()*9
    for poly in me.polygons:
        n=poly.normal
        for li in poly.loop_indices:
            c=me.vertices[me.loops[li].vertex_index].co; ax=[i for i in range(3) if abs(n[i])<.5]; L="xyz".index(along)
            u=L if L in ax else ax[0]; w_=[i for i in ax if i!=u][0]; uv.data[li].uv=(c[u]+ou,c[w_]+ov+(3.1 if abs(n[1])>.5 else 0))
    me.materials.append(m); ob=bpy.data.objects.new(name,me); s.collection.objects.link(ob)
    if bevel: k=ob.modifiers.new("b","BEVEL"); k.width=bevel; k.segments=3; k.limit_method="NONE"; k.harden_normals=False; [setattr(q,"use_smooth",True) for q in me.polygons]; me.update(); ob.modifiers.new("w","WEIGHTED_NORMAL").keep_sharp=False
    return ob
wood=mat("holz",rough=.42,img="tex/diff.jpg",nor="tex/nor_gl.jpg",ro="tex/rough.jpg",scale=.1,tint=(.47,.42,.405),gamma=1.25,strength=.7)
plaster=mat("putz",rough=.85,img="tex/putz_diff.jpg",nor="tex/putz_nor_gl.jpg",ro="tex/putz_rough.jpg",scale=.055,tint=(.34,.315,.30),strength=.9)
back=mat("rueck",rough=.85,img="tex/putz_diff.jpg",nor="tex/putz_nor_gl.jpg",ro="tex/putz_rough.jpg",scale=.09,tint=(.30,.275,.255),strength=.9)
metal=mat("alu",(.02,.02,.022),.35)
led=mat("led",(1,.80,.60),emit=float(os.environ.get("LED","30")))
led2=mat("led2",(1,.77,.54),emit=float(os.environ.get("LED2","26")))
H,T,DEP=2.60,.26,2.15; PITCH=H+T; WX=5.15; FR=.22   # lichte Höhe, Brettdicke, Tiefe
top=PITCH*2; low=-PITCH*3
# Wand mit Nische: vier Flächen rund um die Öffnung, dazu die Laibung
box("wand-l",(-16,0,low),(-WX-FR-.05,.5,top),plaster,0); box("wand-r",(WX+FR+.05,0,low),(16,.5,top),plaster,0)
for sx in(-1,1):
    a,b=sorted((sx*WX,sx*(WX+FR))); box(f"rahmen{sx}",(a,-.14,low),(b,DEP,top),wood,.025,"z")
    a,b=sorted((sx*(WX+FR),sx*(WX+FR+.05))); box(f"fuge{sx}",(a,.06,low),(b,.5,top),metal,0)
box("rueckwand",(-WX,DEP-.03,low),(WX,DEP,top),back,0)
rows=range(-2,2)
for r in range(-3,3):
    z=r*PITCH; box("brett",(-WX+.004,0,z-T),(WX-.004,DEP-.06,z),wood,.022,"x",r)
    # Leuchte: in die Unterseite eingelassen, vorn vom Brett verdeckt
    box("profil",(-WX+.05,.16,z-T-.012),(WX-.05,.34,z-T+.01),metal,0,"x",r); box("led",(-WX+.08,.19,z-T-.016),(WX-.08,.31,z-T-.006),led,0,"x",r)
    box("blende",(-WX+.01,.0,z-T-.10),(WX-.01,.05,z-T+.01),wood,.015,"x",r)

R=random
def image_mat(name,f,rough=.35,emit=0,coat=1):
    m=mat(name,rough=rough,coat=coat); t=m.node_tree; q=next(n for n in t.nodes if n.type=="BSDF_PRINCIPLED"); u=next(n for n in t.nodes if n.type=="UVMAP"); n=t.nodes.new("ShaderNodeTexImage"); n.image=bpy.data.images.load(D+f); t.links.new(u.outputs[0],n.inputs[0]); t.links.new(n.outputs[0],q.inputs["Base Color"])
    if emit: t.links.new(n.outputs[0],q.inputs["Emission Color"]); q.inputs["Emission Strength"].default_value=emit
    return m
def quad(name,x0,x1,z0,z1,y,m):
    me=bpy.data.meshes.new(name); me.from_pydata([(x0,y,z0),(x1,y,z0),(x1,y,z1),(x0,y,z1)],[],[(0,1,2,3)]); u=me.uv_layers.new(name="uv")
    for l,c in zip(u.data,[(0,0),(1,0),(1,1),(0,1)]): l.uv=c
    me.materials.append(m); o=bpy.data.objects.new(name,me); s.collection.objects.link(o); return o
def rr(x0,x1,z0,z1,r,n=14):
    p=[]
    for cx,cz,a in((x1-r,z0+r,-90),(x1-r,z1-r,0),(x0+r,z1-r,90),(x0+r,z0+r,180)):
        for i in range(n+1): w=math.radians(a+90*i/n); p.append((cx+r*math.cos(w),cz+r*math.sin(w)))
    return p
def ring(name,out,inn,y0,y1,m,bev=.03,uvs=1,cap=False):
    """Rahmen aus zwei Umrissen gleicher Punktzahl; ohne inneren Umriss ein voller Koerper."""
    n=len(out); v=[(x,y0,z) for x,z in out]+[(x,y1,z) for x,z in out]; f=[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)]
    if inn:
        v+=[(x,y0,z) for x,z in inn]+[(x,y1,z) for x,z in inn]
        for i in range(n): j=(i+1)%n; f+=[(j,i,2*n+i,2*n+j),(2*n+j,2*n+i,3*n+i,3*n+j),(n+i,n+j,3*n+j,3*n+i)]
    else: f+=[tuple(range(n))[::-1],tuple(range(n,2*n))]
    me=bpy.data.meshes.new(name); me.from_pydata(v,[],f); me.update(); import bmesh; b=bmesh.new(); b.from_mesh(me); bmesh.ops.recalc_face_normals(b,faces=b.faces); b.to_mesh(me); b.free(); u=me.uv_layers.new(name="uv")
    per=[0]
    for i in range(n): a,b_=out[i],out[(i+1)%n]; per.append(per[-1]+math.hypot(a[0]-b_[0],a[1]-b_[1]))
    for poly in me.polygons:
        nn=poly.normal; idx=[me.loops[l].vertex_index for l in poly.loop_indices]
        for li in poly.loop_indices:
            vi=me.loops[li].vertex_index; c=me.vertices[vi].co
            if abs(nn.y)>.5: u.data[li].uv=(c.x*uvs+1.7,c.z*uvs+4.2)
            else:
                k=vi%n; q=per[k]; 
                if k==0 and any(i%n==n-1 for i in idx): q=per[n]
                u.data[li].uv=(q*uvs+1.1,c.y*uvs+2.3)
    for q in me.polygons: q.use_smooth=True
    me.materials.append(m); o=bpy.data.objects.new(name,me); s.collection.objects.link(o)
    k=o.modifiers.new("b","BEVEL"); k.width=bev; k.segments=4; k.limit_method="ANGLE"; k.angle_limit=math.radians(40); o.modifiers.new("w","WEIGHTED_NORMAL"); return o
def lathe(name,prof,m,x,y,z,n=96,rib=0):
    v=[];f=[]
    for j,(r,h) in enumerate(prof):
        for i in range(n):
            a=2*math.pi*i/n; q=r-(rib if i%4 in(0,1) and 0<j<4 else 0); v.append((x+q*math.cos(a),y-h,z+q*math.sin(a)))
    for j in range(len(prof)-1):
        for i in range(n): k=(i+1)%n; f.append((j*n+i,j*n+k,(j+1)*n+k,(j+1)*n+i))
    f.append(tuple((len(prof)-1)*n+i for i in range(n))); me=bpy.data.meshes.new(name); me.from_pydata(v,[],f); me.uv_layers.new(name="uv")
    for q in me.polygons: q.use_smooth=True
    me.materials.append(m); o=bpy.data.objects.new(name,me); s.collection.objects.link(o); k=o.modifiers.new("e","EDGE_SPLIT"); k.split_angle=math.radians(38); return o
def metal_mat(name,c,r):
    m=mat(name,c,r); next(n for n in m.node_tree.nodes if n.type=="BSDF_PRINCIPLED").inputs["Metallic"].default_value=1; return m
brass=metal_mat("messing",(.72,.47,.20),.24); nuss=mat("nuss",rough=.28,img="tex/diff.jpg",nor="tex/nor_gl.jpg",ro="tex/rough.jpg",scale=.21,tint=(.58,.335,.215),gamma=1.75,strength=.45,coat=.55)
nuss2=mat("nuss2",rough=.3,img="tex/diff.jpg",nor="tex/nor_gl.jpg",scale=.21,tint=(.26,.14,.09),gamma=1.6,strength=.3,coat=.6)
bak=mat("bakelit",(.022,.010,.006),.22,coat=.7); dark=mat("dunkel",(.008,.006,.005),.6)
# Stoff: gekreuzte Faeden mit Goldfaden
st=mat("stoff",(.5,.36,.2),.85); t=st.node_tree; q=next(n for n in t.nodes if n.type=="BSDF_PRINCIPLED"); g=t.nodes.new("ShaderNodeTexCoord")
def wave(dr,sc):
    w=t.nodes.new("ShaderNodeTexWave"); w.bands_direction=dr; w.inputs["Scale"].default_value=sc; w.inputs["Distortion"].default_value=.25; w.inputs["Detail"].default_value=2; t.links.new(g.outputs["Object"],w.inputs[0]); return w
a,b2,c2=wave("X",17),wave("Z",17),wave("X",1.6)
mx=t.nodes.new("ShaderNodeMath"); mx.operation="MULTIPLY"; t.links.new(a.outputs[1],mx.inputs[0]); t.links.new(b2.outputs[1],mx.inputs[1])
cr=t.nodes.new("ShaderNodeValToRGB"); cr.color_ramp.elements[0].color=(.10,.055,.025,1); cr.color_ramp.elements[1].color=(.62,.43,.22,1); cr.color_ramp.elements[1].position=.55; t.links.new(mx.outputs[0],cr.inputs[0]); t.links.new(cr.outputs[0],q.inputs["Base Color"])
bu=t.nodes.new("ShaderNodeBump"); bu.inputs["Strength"].default_value=.6; bu.inputs["Distance"].default_value=.015; t.links.new(mx.outputs[0],bu.inputs["Height"]); t.links.new(bu.outputs[0],q.inputs["Normal"])
CX=-1.0; W2=2.1; Y=.22; Z0,Z1=.07,2.28
x0,x1=CX-W2,CX+W2
ring("korpus",rr(x0,x1,Z0,Z1,.34),rr(x0+.13,x1-.13,Z0+.13,Z1-.13,.22),Y,Y+.5,nuss,.055)
ring("rumpf",rr(x0+.01,x1-.01,Z0+.01,Z1-.01,.33),None,Y+.3,Y+1.5,nuss,.03)
ring("zier",rr(x0+.118,x1-.118,Z0+.118,Z1-.118,.23),rr(x0+.15,x1-.15,Z0+.15,Z1-.15,.20),Y+.035,Y+.2,brass,.012)
ring("stoff",rr(x0+.1,x1-.1,.9,Z1-.1,.2),None,Y+.13,Y+.25,st,0)
ring("front",rr(x0+.12,x1-.12,Z0+.12,.985,.16),None,Y+.07,Y+.25,nuss2,.015)
box("leiste",(x0+.15,Y+.03,.975),(x1-.15,Y+.2,1.01),brass,.008)
for dz in(1.30,1.58,1.86): box("steg",(x0+.15,Y+.085,dz),(x1-.15,Y+.15,dz+.022),brass,.006)
a0,a1=CX-1.38,CX+1.38
ring("skrahmen",rr(a0-.035,a1+.035,.435,.935,.07),rr(a0,a1,.47,.90,.045),Y+.035,Y+.12,brass,.01)
dial=mat("skala",(.05,.024,.008),.18,coat=1); dq=next(n for n in dial.node_tree.nodes if n.type=="BSDF_PRINCIPLED")
g=dial.node_tree; uv=g.nodes.new("ShaderNodeUVMap"); sp=g.nodes.new("ShaderNodeSeparateXYZ"); g.links.new(uv.outputs[0],sp.inputs[0]); ra=g.nodes.new("ShaderNodeValToRGB"); e=ra.color_ramp.elements; e[0].color=(.010,.0045,.0015,1); e[1].color=(.010,.0045,.0015,1); k=e.new(.5); k.color=(.055,.021,.006,1); g.links.new(sp.outputs[1],ra.inputs[0]); g.links.new(ra.outputs[0],dq.inputs["Emission Color"])
quad("skala",a0,a1,.465,.905,Y+.066,dial)
KN=10; STELLUNGEN=90; knoepfe=[]; k0,k1=CX-1.80,CX+1.80; kw=(k1-k0)/KN; keys=[]
for i in range(KN):
    k=k0+i*kw; b=box("taste",(k+.014,Y-.02,.222),(k+kw-.014,Y+.2,.402),mat("elfen%d"%i,(.76,.63,.41),.3,coat=.6),.022); tm=image_mat("t%d"%i,"taste%d.png"%i,.35,.001,.5); gm=image_mat("g%d"%i,"gedrueckt%d.png"%i,.35,.5,.5)
    q=quad("schrift",k+.035,k+kw-.035,.240,.384,Y-.0215,tm); keys.append((b,q,tm,gm))
for sx in(-1,1):
    kx=CX+sx*1.69
    lathe("teller",[(.262,0),(.262,.02),(.248,.035),(.1,.035)],brass,kx,Y+.07,.70)
    kn=lathe("knopf",[(.217,.03),(.217,.05),(.211,.20),(.205,.235),(.18,.262),(.165,.262)],bak,0,0,0,240,.0045); kn.location=(kx,Y+.07,.70)
    # Ein Strich aus Elfenbein, an dem man die Drehung sieht.
    strich=box("strich",(-.0105,-.290,.050),(.0105,-.262,.153),mat("strich",(.80,.70,.50),.35,coat=.5),.004); strich.location=kn.location; knoepfe.append((kn,strich))
    lathe("kappe",[(.162,.25),(.162,.27),(.150,.278),(.05,.284),(.001,.284)],brass,kx,Y+.07,.70)
# Magisches Auge
lathe("augring",[(.088,0),(.088,.03),(.072,.04),(.066,.03)],brass,CX,Y+.13,1.13+.01)
eye=lathe("auge",[(.066,.01),(.04,.03),(.001,.034)],mat("auge",(.03,.75,.16),emit=1.6),CX,Y+.13,1.14)
quad("keil",CX-.012,CX+.012,1.085,1.14,Y+.09,mat("keil",(.01,.05,.02),.4))
for sx in(-1,1): box("fuss",(CX+sx*1.6-.14,Y+.2,0),(CX+sx*1.6+.14,Y+1.2,Z0+.02),dark,.01)
def area(name,loc,to,size,power,color):
    l=bpy.data.lights.new(name,"AREA"); l.size=size; l.energy=power; l.color=color; o=bpy.data.objects.new(name,l); s.collection.objects.link(o); o.location=loc; o.rotation_euler=(Vector(to)-Vector(loc)).to_track_quat("-Z","Y").to_euler(); return o
area("fenster",(-8,-10,6),(0,0,1),4,520,(.74,.85,1)); area("decke",(2,-8,8),(0,0,1),3.5,620,(1,.84,.68)); area("streif",(-5.5,-4.5,3.2),(CX,0,1.2),1.1,130,(1,.80,.58))
c=bpy.data.cameras.new("c"); cam=bpy.data.objects.new("c",c); s.collection.objects.link(cam); s.camera=cam; c.sensor_fit="VERTICAL"; c.angle=math.radians(26)
V=3.7; dist=V/(2*math.tan(math.radians(13))); cam.location=(0,-dist,1.16+.75); cam.rotation_euler=(Vector((0,0,1.16))-cam.location).to_track_quat("-Z","Y").to_euler()
# Die Seite zeigt 16:9; drumherum ist Rand fuer breitere und hoehere Bildschirme: 22 mal 10 statt 16 mal 9.
RX,RY=5280,2400; c.angle=2*math.atan(math.tan(math.radians(13))*10/9); s.render.resolution_x,s.render.resolution_y=RX,RY; s.render.resolution_percentage=int(os.environ.get("PROZENT","100"))
from bpy_extras.object_utils import world_to_camera_view as wv
bpy.context.view_layer.update()
def at(x,y,z): v=wv(s,cam,Vector((x,y,z))); return round(v.x,5),round(1-v.y,5)
def area_of(x0,x1,z0,z1,y=Y): a,b=at(x0,y,z1),at(x1,y,z0); return [*a,*b]
ORTE={"radio":area_of(CX-W2-.35,CX+W2+.35,-.35,2.5),"skala":area_of(a0,a1,.465,.905,Y+.066),"tasten":area_of(k0-.02,k1+.02,.2,.43,Y-.02),"knopf":area_of(CX+1.69-.25,CX+1.69+.25,.45,.95,Y-.19),"links":area_of(CX-1.69-.25,CX-1.69+.25,.45,.95,Y-.19),"taste":[area_of(k0+i*kw,k0+(i+1)*kw,.212,.412,Y-.02) for i in range(KN)]}
def setz(an,gedrueckt=False,stellung=0):
    dq.inputs["Emission Strength"].default_value=3.2 if an else .22
    q=next(n for n in eye.data.materials[0].node_tree.nodes if n.type=="EMISSION"); q.inputs[1].default_value=1.6 if an else .012
    for b,t,tm,gm in keys: d=.065 if gedrueckt else 0; b.location.y=d; t.location.y=d; t.data.materials[0]=gm if gedrueckt else tm
    for ob in knoepfe[1]: ob.rotation_euler=(0,math.radians(360*stellung/STELLUNGEN),0)
def bild(name,ort):
    if ort: s.render.use_border=s.render.use_crop_to_border=True; s.render.border_min_x,s.render.border_max_x,s.render.border_min_y,s.render.border_max_y=ort[0],ort[2],1-ort[3],1-ort[1]
    else: s.render.use_border=s.render.use_crop_to_border=False
    s.render.filepath=f"{OUT}/{name}.png"; bpy.ops.render.render(write_still=True)
for j in JOBS:
    if j=="orte": json.dump(ORTE,open(OUT+"/orte.json","w")); continue
    was,an=j.rsplit("-",1) if "-" in j else ("ganz",j); an=an=="an"
    if was=="ganz": setz(an); bild(j,ORTE["radio"] if an else None)
    elif was=="tasten": setz(an,True); bild(j,ORTE["tasten"])
    elif was=="knopf":
        von,bis=map(int,os.environ.get("KNOPF",f"0:{STELLUNGEN}").split(":"))
        for i in range(von,bis): setz(an,False,i); bild(f"{j}{i}",ORTE["knopf"])
    elif was=="links": setz(an); bild(j,ORTE["links"])
