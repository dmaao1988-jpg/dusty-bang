import json,math,random,numpy as np
from PIL import Image,ImageDraw,ImageFilter,ImageChops,ImageEnhance
D='/tmp/claude-tool-results/d334ee1c-56d2-5bd0-bdfd-d67fbf185863/mcp-claude-in-chrome-blob-17988227560'
S=360
def cells(f,n):
    im=Image.open(D+f+'.png').convert('RGB');a=np.asarray(im).astype(int);m=(a[...,0]>180)&(a[...,1]<80)&(a[...,2]>180)
    def runs(l,k):
        r=[];s=None
        for i,v in enumerate(list(l)+[True]):
            if not v and s is None:s=i
            if v and s is not None:
                if i-s>k:r.append((s,i))
                s=None
        return r
    xs=runs(m[60:330].mean(0)>.6,200);y=max(runs(m[:,30:500].mean(1)>.6,100),key=lambda y:y[1]-y[0])
    return {k:im.crop((x[0]+3,y[0]+3,x[1]-3,y[1]-3)) for x,k in zip(xs,n.split(','))}
def key(im):
    a=np.asarray(im.convert('RGB')).astype(float);mg=np.minimum(a[...,0],a[...,2])-a[...,1];al=np.clip((215-mg)/130,0,1);k=al[...,None]
    b=np.where(k>.02,(a-np.array([255,0,255])*(1-k))/np.maximum(k,.02),0);s=np.clip(np.minimum(b[...,0],b[...,2])-b[...,1]-12,0,None);b[...,0]-=s;b[...,2]-=s
    o=Image.fromarray(np.dstack([np.clip(b,0,255),al*255]).astype('uint8'));return o.crop(o.getchannel('A').point(lambda v:255*(v>60)).getbbox())
X={}
for f,n in {'02-tm3j42-874f6ef4':'grass,roof','02-ortx75-5cbea88c':'dirt,water','04-5l6nxn-3fb3ff47':'stone,wheat','04-v16n81-d652c2ed':'forest,back'}.items():X.update(cells(f,n))
Q={}
for f,n,y in (('04-o50h6k-00aafa70','k0,k1',(12,366)),('05-uawp6o-0aafbab8','k2,k3',(12,366)),('05-saggzl-1d598fd6','abbey,hamlet',(6,362)),('05-2me45n-e68fbab8','tower,sheep',(6,362))):
    im=Image.open(D+f+'.png');h=265
    for k,b in zip(n.split(','),((5,h),(h,525))):Q[k]=key(im.crop((b[0],y[0],b[1],y[1])))
def tex(k,sc,seam=True):
    im=X[k];im=im.resize((int(im.width*sc),int(im.height*sc)),3);w=S//2
    im=im.crop(((im.width-w)//2,(im.height-w)//2,(im.width-w)//2+w,(im.height-w)//2+w)) if seam else im
    o=Image.new('RGB',(S,S))
    for i in(0,1):
        for j in(0,1):
            c=im if not i else im.transpose(0);c=c if not j else c.transpose(1);o.paste(c,(i*w,j*w))
    return o
def flat(k,sc,con=1,bri=1,sat=1): # 가장자리를 겹쳐 이음매 없이 만든 재질
    im=X[k];v=50;n=S+v;f=max(sc,n/im.width,n/im.height);im=im.resize((int(im.width*f)+1,int(im.height*f)+1),3).crop((0,0,n,n));a=np.asarray(im).astype(float)
    t=np.linspace(0,1,v)[:,None,None];a[:v]=a[:v]*t+a[S:]*(1-t);a=a[:S];t=t.transpose(1,0,2);a[:,:v]=a[:,:v]*t+a[:,S:]*(1-t);a=a[:,:S]
    low=np.asarray(Image.fromarray(a.astype('uint8')).resize((6,6),1).resize((S,S),3)).astype(float);a=a-low+a.mean((0,1)) # 큰 얼룩 제거
    o=Image.fromarray(np.clip((a-a.mean((0,1)))*con+a.mean((0,1)),0,255).astype('uint8'));return ImageEnhance.Brightness(ImageEnhance.Color(o).enhance(sat)).enhance(bri)
grass=flat('grass',1.4,.55,1.5,.85);water=flat('water',1,.9,1.3,1.05);dirt=flat('dirt',1,.55,1.55,.9);stone=tex('stone',.72);stone=ImageEnhance.Brightness(stone).enhance(1.3)
wheat=flat('wheat',1,.9,1.05)
roof=X['roof'];roof=ImageEnhance.Brightness(roof.resize((S,int(S*roof.height/roof.width)),3).crop((0,40,S,40+S))).enhance(1.12)
MID=[(.5,0),(1,.5),(.5,1),(0,.5)];K=3
def rot(m,q):return m.rotate(-90*q)
def bez(p,n=40):
    a,b,c,d=p;return [tuple((1-t)**3*a[i]+3*(1-t)**2*t*b[i]+3*(1-t)*t*t*c[i]+t**3*d[i] for i in(0,1)) for t in[j/n for j in range(n+1)]]
def poly(pts):
    m=Image.new('L',(S*K,S*K));ImageDraw.Draw(m).polygon([(x*S*K,y*S*K) for x,y in pts],fill=255);return m.resize((S,S),1)
cap=poly(bez([(0,0),(.2,.36),(.8,.36),(1,0)])+[(1,-.05),(0,-.05)])
pair=poly(bez([(0,0),(.22,.5),(.5,.78),(1,1)])+[(1.05,1),(1.05,-.05),(0,-.05)])  # 북+동
inv=ImageChops.invert
def city(g):
    g=sorted(int(c) for c in g)
    if len(g)==1:return rot(cap,g[0])
    if len(g)==2 and (g[1]-g[0])%2:
        q=g[0] if g[1]-g[0]==1 else 3;return rot(pair,q)
    m=Image.new('L',(S,S),255)
    for q in range(4):
        if q not in g:m=ImageChops.multiply(m,inv(rot(cap,q)))
    return m
def line(pts,w):
    m=Image.new('L',(S*K,S*K));d=ImageDraw.Draw(m);P=[(x*S*K,y*S*K) for x,y in pts];W=w*S*K
    d.line(P,fill=255,width=int(W),joint='curve')
    return m.resize((S,S),1)
def way(g,end,k=.8):
    g=[int(c) for c in g]
    if len(g)==2:
        a,b=MID[g[0]],MID[g[1]]
        ins=lambda p,t:(p[0]+(.5-p[0])*t,p[1]+(.5-p[1])*t)
        if (g[0]-g[1])%2==0:
            o=(.07,0) if a[0]==.5 else (0,.07);return bez([a,(ins(a,.7)[0]+o[0],ins(a,.7)[1]+o[1]),(ins(b,.7)[0]-o[0],ins(b,.7)[1]-o[1]),b])
        return bez([(a[0]*1,a[1]),ins(a,k),ins(b,k),b])
    a=MID[g[0]];return [a,(a[0]+(end[0]-a[0])*1,a[1]+(end[1]-a[1])*1)]
def over(im,tx,mask):im.paste(tx,(0,0),mask)
def shade(im,mask,col,op):im.paste(Image.new('RGB',im.size,col),(0,0),mask.point(lambda v:int(v*op)))
def put0(im,sp,x,y,h,sh=True):
    s=sp.resize((int(sp.width*h/sp.height),int(h)),3);p=(int(x-s.width/2),int(y-s.height))
    if sh:
        m=Image.new('L',im.size);ImageDraw.Draw(m).ellipse((x-s.width*.46,y-h*.2,x+s.width*.56,y+h*.06),fill=150);shade(im,m.filter(ImageFilter.GaussianBlur(5)),(10,14,4),.8)
    im.paste(s,p,s)
tr=X['forest'];TREES=[]
for cx,cy,r in((60,75,31),(122,178,33),(85,222,31),(148,272,26),(200,300,27),(108,275,22)):
    c=tr.crop((cx-r,cy-r,cx+r,cy+r)).convert('RGBA');m=Image.new('L',c.size);ImageDraw.Draw(m).ellipse((2,2,2*r-3,2*r-3),fill=255);n=Image.effect_noise(c.size,90).filter(ImageFilter.GaussianBlur(2.2))
    c.putalpha(ImageChops.multiply(m.filter(ImageFilter.GaussianBlur(1.5)),n.point(lambda v:255 if v>110 else int(v*2.3))) );c.putalpha(ImageChops.lighter(c.getchannel('A'),m.resize((int(1.5*r),int(1.5*r))).resize(c.size).point(lambda v:0)));TREES.append(ImageEnhance.Brightness(c).enhance(1.55))
def draw(t,flag=False,seed=0,q=0):
    up=[];put=lambda im,sp,x,y,h:up.append((sp,x/S,y/S,h))
    return finish(base(t,flag,seed,put),up,q)
def finish(im,up,q):
    im=im.rotate(-90*q)
    for sp,x,y,h in up:
        y-=h/S/2 if sp is not Q['abbey'] else h/S/2
        for _ in range(q):x,y=1-y,x
        put0(im,sp,x*S,(y+h/S/2)*S,h)
    return im
def base(t,flag,seed,put):
    rnd=random.Random(seed);im=grass.copy();busy=Image.new('L',(S,S))
    def mark(m):busy.paste(255,(0,0),m.filter(ImageFilter.MaxFilter(9)))
    hub=(.27,.5) if t['e']=='wfwr' else (.5,.5);cs=[city(g) for g in t.get('city',[])]
    for g in t.get('river',[]):
        L=way(g,(.5,.5),.35 if t.get('city') or t.get('road') else .8)
        b=line(L,.27);w=line(L,.21)
        if len(g)==1:
            d=Image.new('L',(S,S));r=.2 if t.get('lake') else .13;ImageDraw.Draw(d).ellipse([S*(.5-r-.03),S*(.5-r-.03),S*(.5+r+.03),S*(.5+r+.03)],fill=255);b=ImageChops.lighter(b,d);d=Image.new('L',(S,S));ImageDraw.Draw(d).ellipse([S*(.5-r),S*(.5-r),S*(.5+r),S*(.5+r)],fill=255);w=ImageChops.lighter(w,d)
        b=b.filter(ImageFilter.GaussianBlur(2));over(im,dirt,b);shade(im,b,(40,50,20),.25);over(im,water,w);mark(b)
    n=len(t.get('road',[]))
    for g in t.get('road',[]):
        L=way(g,hub,.45 if t.get('river') or t.get('city')==['01'] else .8);
        if t.get('river') and len(g)==2 and t['e']=='wrwr':L=[MID[1],MID[3]]
        b=line(L,.135);r=line(L,.1);shade(im,b.filter(ImageFilter.GaussianBlur(2)),(45,38,18),.75);over(im,dirt,r);mark(b)
    for m in cs:
        sh=ImageChops.offset(m,5,7).filter(ImageFilter.GaussianBlur(6));shade(im,ImageChops.multiply(sh,inv(m)),(12,16,4),.65)
    for m in cs:
        pad=Image.new('L',(S+80,S+80));A=np.pad(np.asarray(m),40,mode='edge');P=Image.fromarray(A)
        def er(k):
            q=P
            while k>0:q=q.filter(ImageFilter.MinFilter(5));k-=2
            return q.crop((40,40,40+S,40+S))
        over(im,roof,m);wall=ImageChops.subtract(m,er(18));over(im,stone,wall);edge=ImageChops.subtract(m,er(3));shade(im,edge,(30,26,20),.8);ins=ImageChops.subtract(er(18),er(22));shade(im,ins,(20,10,6),.85)
        cr=ImageChops.subtract(er(3),er(7));A2=np.asarray(cr).copy();yy,xx=np.mgrid[0:S,0:S];A2[((xx//9+yy//9)%2)==0]=0;shade(im,Image.fromarray(A2),(235,228,210),.55);mark(m)
    if t.get('river') and t['e']=='wrwr':
        y0=S*.5
        m=Image.new('L',(S,S));ImageDraw.Draw(m).rectangle((S*.36,y0-S*.085,S*.64,y0+S*.085),fill=255);shade(im,ImageChops.offset(m,0,6).filter(ImageFilter.GaussianBlur(4)),(0,10,10),.6);over(im,stone,m)
        m=Image.new('L',(S,S));ImageDraw.Draw(m).rectangle((S*.36,y0-S*.055,S*.64,y0+S*.055),fill=255);over(im,dirt,m)
    if not t.get('mon') and n and (n>=3 or len(t['road'][0])==1) and not(n==1 and len(t.get('city',[''])[0])==3):put(im,Q['hamlet'],S*.5,S*.64,S*.27)
    if t.get('mon'):
        put(im,Q['abbey'],S*(.5 if not t.get('river') else .27),S*(.75 if not t.get('river') else .68),S*(.56 if not t.get('river') else .38))
        ImageDraw.Draw(busy).ellipse((S*.18,S*.18,S*.82,S*.82),fill=255)
    if flag:
        g=t['city'][0];x,y={1:(.5,.2),2:(.66,.4),3:(.5,.5),4:(.5,.62)}[len(g)];
        if g=='13':x,y=.5,.62
        put(im,Q['tower'],S*x,S*y+14,S*.36)
    B=np.asarray(busy)
    if rnd.random()<.45: # 밀밭 한 뙈기
        for _ in range(40):
            w,h=rnd.randint(60,95),rnd.randint(45,70);x=rnd.randint(10,S-w-10);y=rnd.randint(10,S-h-10)
            if B[y-8:y+h+8,x-8:x+w+8].max()==0:
                m=Image.new('L',im.size);ImageDraw.Draw(m).rounded_rectangle((x,y,x+w,y+h),10,fill=255);m=m.rotate(rnd.randint(-8,8),center=(x+w/2,y+h/2)).filter(ImageFilter.GaussianBlur(1.5));shade(im,m.filter(ImageFilter.MaxFilter(7)),(60,70,20),.5);over(im,wheat,m);busy.paste(255,(x-4,y-4,x+w+4,y+h+4));B=np.asarray(busy);break
    k=0
    for _ in range(60):
        r=rnd.randint(18,29);x=rnd.randint(r+4,S-r-4);y=rnd.randint(r+4,S-r-4)
        if k<rnd.choice((3,4,5,6)) and B[max(0,y-r):y+r,max(0,x-r):x+r].max()==0 and abs(x-S/2)>r*1.3 and abs(y-S/2)>r*1.3:
            c=rnd.choice(TREES);m=Image.new('L',im.size);ImageDraw.Draw(m).ellipse((x-r+6,y-r+8,x+r+7,y+r+9),fill=150);shade(im,m.filter(ImageFilter.GaussianBlur(4)),(8,14,2),.8);c=c.resize((2*r,2*r),3);im.paste(c,(x-r,y-r),c);k+=1
    d=ImageDraw.Draw(im,'RGBA');d.rectangle((0,0,S-1,S-1),outline=(20,24,8,80),width=2)
    return im
