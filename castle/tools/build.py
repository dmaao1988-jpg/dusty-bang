# 타일 그림과 자리 정보를 만든다 → castle/public/img, castle/public/tiles.js
exec(open('art.py').read())
from scipy import ndimage as nd
O='/home/claude/dusty-bang/castle/public/';J=json.load(open('tiles.json'))
NAME={id(v):k for k,v in Q.items()}
HP=[(.25,.012),(.75,.012),(.988,.25),(.988,.75),(.75,.988),(.25,.988),(.012,.75),(.012,.25)]
def fields(t):
    e=t['e'];city=t.get('city',[]);road=t.get('road',[]);sep=[[int(c) for c in g] for g in city]+[[int(c) for c in g] for g in t.get('river',[])]
    one=[int(g) for g in road if len(g)==1];sep+=[[int(c) for c in g] for g in road if len(g)>1]
    if len(one)>1:sep.append(one)
    if e=='ccrc':sep=[[0,1,2,3]]
    if e=='wrwr':sep=[[0,1,2,3]]
    arc=lambda p,X:sum(2*x+1<p for x in X)%len(X)
    sig=lambda p,skip=None:tuple(arc(p,X) for X in sep if X is not skip)
    hs=[h for h in range(8) if e[h//2]!='c'];G={}
    for h in hs:G.setdefault(sig(h+.5),[]).append(h)
    F=list(G.values());adj=[]
    for f in F:
        a=[]
        for ci,g in enumerate(city):
            X=sep[ci] if e!='ccrc' else None
            if e=='ccrc' or sig(2*int(g[0])+1.01,X)==sig(f[0]+.5,X):a.append(ci)
        adj.append(a)
    return F,adj
def pole(m,feet=0):
    m=np.pad(m,1);d=nd.distance_transform_edt(m)[1:-1,1:-1];yy,xx=np.mgrid[0:S,0:S];d=d-.10*np.hypot(xx-S/2,yy-S/2);i=np.unravel_index(d.argmax(),d.shape);return [round(i[1]/S,3),round(i[0]/S,3)]
out=[];k=0
for src,riv in((J['T'],0),(J['R'],1)):
    for t in src:
        for fl in(0,1):
            n=t.get('flag',0) if fl else t['n']-t.get('flag',0)
            if not n:continue
            up=[];put=lambda im,sp,x,y,h:up.append([NAME[id(sp)],round(x/S,3),round((y-h/2)/S,3),round(h/S,3)])
            nv=2 if n>=3 and not riv else 1
            for v in range(nv):
                up.clear();im=base(t,bool(fl),k*7+v*31+3,put);im.resize((300,300),1).save(f'{O}img/t{k}{"ab"[v]}.webp',quality=80)
            # 영역 나누기
            solid=np.zeros((S,S),bool);cm=[np.asarray(city(g))>127 for g in t.get('city',[])];rm=[]
            for g in t.get('road',[]):
                L=way(g,(.27,.5) if t['e']=='wfwr' else (.5,.5),.45 if t.get('river') or t.get('city')==['01'] else .8);L=[MID[1],MID[3]] if t['e']=='wrwr' else L;rm.append(np.asarray(line(L,.12))>100)
            wm=[np.asarray(line(way(g,(.5,.5),.35 if t.get('city') or t.get('road') else .8),.2))>100 for g in t.get('river',[])]
            for m in cm+rm+wm:solid|=m
            yy,xx=np.mgrid[0:S,0:S];ab=None
            if t.get('mon'):
                c=(.27,.5) if t.get('river') else (.5,.5);ab=np.hypot(xx/S-c[0],yy/S-c[1])<(.2 if riv else .24)
                if t['e']=='rfrf':solid|=ab
            lab,_=nd.label(~solid);F,adj=fields(t);seen={};pos=[]
            for g,m in zip(t.get('city',[]),cm):
                free=m.copy()
                if fl and g==t['city'][0]:
                    x,y,h=up[-1][1:];free&=~((abs(xx/S-x)<h*.36)&(abs(yy/S-y)<h*.5))
                pos.append(pole(free))
            for g in t.get('road',[]):
                L=way(g,(.27,.5) if t['e']=='wfwr' else (.5,.5),.45 if t.get('river') or t.get('city')==['01'] else .8);p=L[20] if len(g)==2 else tuple(a*.55+.5*.45 for a in MID[int(g)]);p=(.8,.5) if t['e']=='wrwr' else (.07,.5) if t['e']=='wfwr' else tuple(a*.7+.15 for a in MID[int(g)]) if t.get('mon') else p;pos.append([round(p[0],3),round(p[1],3)])
            if t.get('mon'):pos.append([.27,.5] if riv else [.5,.5])
            for f in F:
                ls={int(lab[min(S-1,int(HP[h][1]*S)),min(S-1,int(HP[h][0]*S))]) for h in f}
                assert 0 not in ls and len(ls)==1,(t,f,ls);l=ls.pop();assert l not in seen,(t,F,l);seen[l]=1
                m=lab==l
                if ab is not None:m&=~(np.hypot(xx/S-c[0],yy/S-c[1])<.3)
                for s in up:
                    if s[0]=='hamlet':m&=~((abs(xx/S-s[1])<.2)&(abs(yy/S-s[2])<.15))
                pos.append(pole(m))
            out.append(dict(e=t['e'],n=n,**({'river':t['river']} if riv else {}),**({'end':'lake' if t.get('lake') else 'spring'} if riv and len(t['river'][0])==1 else {}),**({'flag':1} if fl else {}),city=t.get('city',[]),road=t.get('road',[]),**({'mon':1} if t.get('mon') else {}),field=F,near=adj,pos=pos,up=[list(u) for u in up],v=nv));k+=1
open(O+'tiles.js','w').write('// tools로 만든 타일 정보. e 모서리(북동남서), n 장수, field 들판이 닿는 반쪽 모서리, near 들판에 닿은 성, pos 말 놓는 자리, up 세워 놓는 그림\nexport const TILES = [\n'+''.join('  '+json.dumps(t,separators=(',',':'),ensure_ascii=False)+',\n' for t in out)+'];\n')
print(k,sum(t['n'] for t in out))
for n in('k0','k1','k2','k3'):s=Q[n];s.resize((int(s.width*240/s.height),240),3).save(O+f'img/{n}.webp',quality=88)
for n in('abbey','hamlet','tower'):s=Q[n];s.resize((int(s.width*200/s.height),200),3).save(O+f'img/{n}.webp',quality=86)
X['back'].save(O+'img/back.webp',quality=85);Image.open('/home/claude/real/table.png').convert('RGB').crop((0,0,230,200)).save(O+'img/table.webp',quality=85)
chk=Image.new('RGB',(9*200,5*200),'#222')
for i,t in enumerate(out):
    im=Image.open(f'{O}img/t{i}a.webp').convert('RGB');im=im.resize((S,S))
    for s in t['up']:put0(im,Q[s[0]],s[1]*S,(s[2]+s[3]/2)*S,s[3]*S)
    d=ImageDraw.Draw(im)
    for j,p in enumerate(t['pos']):
        c=(255,0,0) if j<len(t['city']) else (0,0,255) if j<len(t['city'])+len(t['road']) else (255,255,0);d.ellipse((p[0]*S-9,p[1]*S-9,p[0]*S+9,p[1]*S+9),fill=c,outline='black')
    chk.paste(im.resize((194,194)),((i%9)*200,i//9*200))
chk.save('/tmp/chk.png')
