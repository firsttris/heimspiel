"""Rechnet das Licht eines Regalfachs aus und schreibt regal/licht.bin und regal/licht.json.

blender -b -P tools/regal/licht.py -- 1500 regal
1500: Strahlen je Bildpunkt. Einheiten wie im Regal (1 = 10 cm), three (x,y,z) -> Blender (x,-z,y).
"""
import bpy,sys,json,numpy as np,os
OUT=os.path.abspath(sys.argv[-1]); os.makedirs(OUT,exist_ok=True)
P,B,F,Wz,L,R,CH,CD=2.87,.26,.44,-1.75,13.,4.,1.9,1.32; H=P-B; N=int(sys.argv[sys.argv.index("--")+1])
bpy.ops.wm.read_factory_settings(use_empty=True); s=bpy.context.scene; s.render.engine="CYCLES"
dev="CPU"
try:
    p=bpy.context.preferences.addons["cycles"].preferences; p.compute_device_type="HIP"; p.get_devices(); g=[d for d in p.devices if d.type=="HIP"]
    for d in p.devices: d.use=d.type=="HIP"
    if g: dev="GPU"
except Exception as e: print("HIP geht nicht",e)
s.cycles.device=dev; print("GERAET",dev)
s.render.threads_mode="FIXED"; s.render.threads=8
s.cycles.samples=N; s.cycles.max_bounces=8; s.cycles.diffuse_bounces=8; s.cycles.sample_clamp_indirect=0; s.cycles.use_denoising=False
w=bpy.data.worlds.new("w"); s.world=w; w.use_nodes=True; bg=next(n for n in w.node_tree.nodes if n.type=="BACKGROUND") if any(n.type=="BACKGROUND" for n in w.node_tree.nodes) else w.node_tree.nodes.new("ShaderNodeBackground"); bg.inputs[0].default_value=(.75,.86,1,1); bg.inputs[1].default_value=.035
def mat(name,c,e=0):
    m=bpy.data.materials.new(name); m.use_nodes=True; t=m.node_tree; t.nodes.clear(); o=t.nodes.new("ShaderNodeOutputMaterial")
    n=t.nodes.new("ShaderNodeEmission" if e else "ShaderNodeBsdfDiffuse"); n.inputs[0].default_value=(*c,1)
    if e: n.inputs[1].default_value=e
    t.links.new(n.outputs[0],o.inputs[0]); return m
WOOD=(.12,.078,.055); BOOK=(.16,.15,.15); BACK=(.07,.067,.066); FR=.22
def quad(name,o,u,v,m,size=None):
    q=lambda p:(p[0],-p[2],p[1]); o,u,v=map(np.array,(o,u,v)); me=bpy.data.meshes.new(name)
    me.from_pydata([q(o),q(o+u),q(o+u+v),q(o+v)],[],[(0,1,2,3)]); uv=me.uv_layers.new(name="uv")
    for l,c in zip(uv.data,[(0,0),(1,0),(1,1),(0,1)]): l.uv=c
    ob=bpy.data.objects.new(name,me); s.collection.objects.link(ob); mm=mat(name,m) if not isinstance(m,bpy.types.Material) else m; me.materials.append(mm)
    if size:
        im=bpy.data.images.new(name,*size,float_buffer=True); im.colorspace_settings.name="Non-Color"; n=mm.node_tree.nodes.new("ShaderNodeTexImage"); n.image=im; mm.node_tree.nodes.active=n; ob["im"]=name
    return ob
D=F-Wz
bake=[quad("wall",(0,0,Wz),(R,0,0),(0,H,0),BACK,(384,256)),
 quad("top",(0,0,F),(R,0,0),(0,0,-D),WOOD,(384,224)),
 quad("under",(0,H,Wz),(R,0,0),(0,0,D),WOOD,(384,224)),
 quad("side",(0,0,F),(0,0,-D),(0,H,0),WOOD,(224,256)),
 quad("edge",(0,-B,F),(R,0,0),(0,B,0),WOOD,(384,16)),
 quad("post",(-FR,-B,F+.14),(FR,0,0),(0,P,0),WOOD,(16,256))]
# Rest der Umgebung, damit das Licht richtig zurückgeworfen wird
quad("w2",(R,0,Wz),(L-R,0,0),(0,H,0),BACK);quad("t2",(R,0,F),(L-R,0,0),(0,0,-D),WOOD);quad("u2",(R,H,Wz),(L-R,0,0),(0,0,D),WOOD);quad("e2",(R,-B,F),(L-R,0,0),(0,B,0),WOOD)
quad("s2",(L,0,Wz),(0,0,D),(0,H,0),WOOD);quad("e3",(0,H,F),(L,0,0),(0,B,0),WOOD);quad("p2",(L,-B,F+.14),(FR,0,0),(0,P,0),WOOD);quad("p3",(0,-B,F+.14),(0,0,-.14),(0,P,0),WOOD)
# Zwei Leuchtbänder unter dem Brett: vorn für die Rücken, hinten für die Wand
quad("led",(.08,H-.012,F-.31),(L-.16,0,0),(0,0,.12),mat("led",(1,.80,.60),24.)); quad("led2",(.08,H-.012,Wz+.12),(L-.16,0,0),(0,0,.08),mat("led2",(1,.77,.54),27.))
# Das Zimmer am Abend: eine Lampe schräg oben, sie trifft Kanten und Rücken
la=bpy.data.lights.new("zimmer","SUN"); la.energy=.55; la.angle=.7; la.color=(1,.86,.72); lo=bpy.data.objects.new("zimmer",la); s.collection.objects.link(lo); lo.rotation_euler=(.82,0,.12)
def run(state,obs):
    for ob in obs:
        bpy.ops.object.select_all(action="DESELECT"); ob.select_set(True); bpy.context.view_layer.objects.active=ob
        bpy.ops.object.bake(type="DIFFUSE",pass_filter={"DIRECT","INDIRECT"},margin=0)
        im=bpy.data.images[ob["im"]]; a=np.array(im.pixels[:],dtype=np.float32).reshape(im.size[1],im.size[0],4)
        keep(f"{state}-{ob['im']}",a[...,:3])
        print("FERTIG",state,ob["im"],a[...,:3].max().round(3),np.median(a[...,1]).round(4),flush=True)
info={}; packed=[]
def calm(a):
    """Nimmt das Rauschen heraus."""
    for ax,n,sp in ((1,8,32),(0,2,2)):
        k=np.exp(-np.arange(-n,n+1)**2/sp); f=lambda v:np.convolve(v,k,"same")
        a=np.apply_along_axis(f,ax,a)/np.apply_along_axis(f,ax,np.ones_like(a))
    return a
def keep(name,a):
    """Halbe Auflösung genügt für weiches Licht; Kante und Pfosten sehen mit und ohne Hüllen gleich aus."""
    if name in ("voll-edge","voll-post"): return
    h,w,_=a.shape
    if w>16 and h>16: a=a.reshape(h//2,2,w//2,2,3).mean((1,3))
    if min(a.shape[:2])>20: a=calm(a)
    info[name]=[sum(len(p) for p in packed)//2,a.shape[1],a.shape[0]]; packed.append(np.minimum(a,60).astype(np.float16).tobytes())
run("leer",bake)
x0=.09
books=[quad("spine",(0+x0,0,0),(R-x0,0,0),(0,CH,0),BOOK,(384,192)),quad("lid",(x0,CH,0),(R-x0,0,0),(0,0,-CD),BOOK,(384,128))]
quad("sp2",(R,0,0),(L-R-.3,0,0),(0,CH,0),BOOK);quad("l2",(R,CH,0),(L-R-.3,0,0),(0,0,-CD),BOOK);quad("en",(x0,0,-CD),(0,0,CD),(0,CH,0),BOOK);quad("en2",(L-.3,0,0),(0,0,-CD),(0,CH,0),BOOK);quad("bk",(L-.3,0,-CD),(-(L-.3-x0),0,0),(0,CH,0),BOOK)
run("voll",bake+books)
open(OUT+"/licht.bin","wb").write(b"".join(packed)); json.dump(info,open(OUT+"/licht.json","w"))
