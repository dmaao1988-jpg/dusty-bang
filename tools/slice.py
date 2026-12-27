# 마젠타 격자 시트를 칸별 webp로 자른다: python3 tools/slice.py <시트.png> <이름,이름,...>  (빈 이름은 건너뜀)
import sys
import numpy as np
from PIL import Image
im=Image.open(sys.argv[1]).convert('RGB'); a=np.asarray(im).astype(int)
m=(a[...,0]>200)&(a[...,1]<90)&(a[...,2]>200)
def runs(line):
    r=[];s=None
    for i,v in enumerate(list(line)+[True]):
        if not v and s is None: s=i
        if v and s is not None:
            if i-s>100: r.append((s,i))
            s=None
    return r
xs=runs(m.mean(0)>.8); ys=runs(m.mean(1)>.8)
names=sys.argv[2].split(',')
print(len(xs),'x',len(ys)); assert len(xs)*len(ys)==len(names)
P=4
for n,(y,x) in zip(names,[(y,x) for y in ys for x in xs]):
    if n: im.crop((x[0]+P,y[0]+P,x[1]-P,y[1]-P)).save(f'public/img/{n}.webp',quality=84)
