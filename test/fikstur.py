"""Python sürümünden karşılaştırma verisi üretir: test/fikstur.json"""
import json, random, sys
from dataclasses import asdict
from pathlib import Path
KOK = Path(__file__).resolve().parents[2]; sys.path.insert(0, str(KOK))
from kombin import fabrics, colors, scoring, generator
from kombin.models import *
r = random.Random(7)
ALT = ["", "Keten gömlek", "mini etek", "Uzun ETEK", "KOT ŞORT", "Bermuda", "Yün kazak", "Tişört", "TİŞÖRT", "şişme mont", "Kaban", "kapri", "IŞIL triko", "Sneaker", "puf mont", "Maxi elbise"]
RENK = ["#d8d0c1","#2e8b8b","#808080","#1c2331","#ff0000","#00aa44","#ffcc00","#ffffff","#111111","#7a4a20","#ff66aa","#3030ff"]
def renk(): return r.choice(RENK) if r.random()<.6 else "#%06x"%r.randrange(1<<24)
def kumas():
    if r.random()<.4: return []
    m = r.sample(list(fabrics.MALZEMELER), r.randint(1,3)); p=[r.choice([100,60,35,5,33.3,12.5]) for _ in m]
    return [FabricPart(a,b) for a,b in zip(m,p)]
def item(i,k=None):
    return Item(i, f"Parça {i}", k or r.choice(KATEGORILER), r.choice(ALT), "", renk(), renk() if r.random()<.3 else None, r.randint(1,5),
        r.sample(MEVSIMLER, r.randint(0,4)), kumas(), desen=r.choice(["duz","duz",*DESENLER]), stil=[])
def d(x):
    a=asdict(x); a["olusturma"]=a["olusturma"].isoformat(); return a
def isi(): return r.choice([-10,0,3,5,8,8.5,10,12.5,15,15.5,20,24,25,27.3,30,36, round(r.uniform(-15,40),1)])
puan=[]
for n in range(1500):
    p=[item(i) for i in range(r.randint(0,5))]; t=isi(); o=r.choice(list(ORTAMLAR))
    puan.append(dict(p=[d(x) for x in p],t=t,o=o,s=asdict(scoring.score_outfit(Outfit(p),t,o)),fit=[scoring.item_fit(x,t,o) for x in p],prof=[fabrics.profile(x) for x in p],desc=[fabrics.describe(x.kumas) for x in p]))
uret=[]
for n in range(150):
    p=[item(i+1) for i in range(r.randint(0,30))]; t=isi(); o=r.choice(list(ORTAMLAR)); k=r.choice([0,1,5,20])
    a,m=generator.generate(p,t,o,k)
    uret.append(dict(p=[d(x) for x in p],t=t,o=o,k=k,a=[[ [x.id for x in f.parcalar], f.skor.toplam] for f in a],m=m))
hexler=["#%06x"%r.randrange(1<<24) for _ in range(3000)]+RENK+["#abc"]
etiket=["%60 pamuk %35 polyester %5 elastan","60% cotton, 40% PES","PAMUK %100","%50,5 yün 49.5% İPEK","%80 Kaşmir %20 kasmir","Yün%70 %30 Akrilik","%100","abc","%-5 pamuk","100 % Linen","%60 pamuk/%40 bilinmeyen","WO 80% PA 20%"]
json.dump(dict(puan=puan,uret=uret,renk=[[h,colors.color_name(h),colors.is_neutral(h),colors.to_hsv(h)] for h in hexler],
  etiket=[[e,[asdict(x) for x in fabrics.parse_label(e)],fabrics.validate(fabrics.parse_label(e))] for e in etiket]), open(Path(__file__).with_name("fikstur.json"),"w",encoding="utf-8"),ensure_ascii=False)
