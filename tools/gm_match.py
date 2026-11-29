# Décode GrappleMap.txt (données, jamais exécutées) et relie chaque transition à ses positions de départ/arrivée
import sys, json, numpy as np
D="abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"
IDX={c:i for i,c in enumerate(D)}
def decode(s):
    s=''.join(s.split())
    v=[(IDX[s[i]]*62+IDX[s[i+1]])/1000 for i in range(0,276,2)]
    a=np.array(v).reshape(2,23,3); a[:,:,0]-=2; a[:,:,2]-=2
    return a
lines=open(sys.argv[1],encoding='utf-8').read().split('\n')
blocks=[]; cur=None
for ln in lines:
    if not ln.strip(): continue
    if ln.startswith('    ') or ln.startswith('\t'): cur['frames'].append(ln.strip())
    elif ln.startswith('tags:'): cur['tags']=ln[5:].split()
    elif ln.startswith('properties:'): cur['props']=ln[11:].split()
    elif ln.startswith('ref:') or ln.startswith('refs:'): cur['refs'].append(ln.split(':',1)[1].strip())
    elif cur is not None and (ln.startswith('http') ): cur['refs'].append(ln.strip())
    else:
        cur={'name':ln.replace('\\n',' ').strip(),'tags':[],'props':[],'frames':[],'refs':[]}; blocks.append(cur)
for b in blocks:
    fr=b['frames']; b['seq']=[''.join(fr[i:i+4]) for i in range(0,len(fr),4)]
pos=[b for b in blocks if len(b['seq'])==1]; tr=[b for b in blocks if len(b['seq'])>1]
P=np.stack([decode(p['seq'][0]) for p in pos])  # (N,2,23,3)
# miroir : x -> -x et échange gauche/droite (indices pairs/impairs pour 0..19)
perm=list(range(23))
for i in range(0,20,2): perm[i],perm[i+1]=i+1,i
def variants(F):
    out=[]
    for sw in (False,True):
        G=F[::-1] if sw else F
        for mi in (False,True):
            H=G.copy()
            if mi: H=H[:,perm,:]; H[:,:,0]*=-1
            out.append((sw,mi,H))
    return out
Pc=P.reshape(len(pos),46,3)
Pxz=Pc[:,:,[0,2]]; Pm=Pxz.mean(1,keepdims=True); Pxz0=Pxz-Pm
def match(F):
    best=(1e9,None,None)
    for sw,mi,H in variants(F):
        h=H.reshape(46,3); hxz=h[:,[0,2]]; h0=hxz-hxz.mean(0)
        # rotation optimale autour de y (Procrustes 2D)
        dot=(Pxz0*h0).sum((1,2)); cross=(Pxz0[:,:,0]*h0[:,1]-Pxz0[:,:,1]*h0[:,0]).sum(1)
        th=np.arctan2(cross,dot); c,s=np.cos(th),np.sin(th)
        rx=c[:,None]*h0[None,:,0]-s[:,None]*h0[None,:,1]; rz=s[:,None]*h0[None,:,0]+c[:,None]*h0[None,:,1]
        d=((Pxz0[:,:,0]-rx)**2+(Pxz0[:,:,1]-rz)**2+(Pc[:,:,1]-h[None,:,1])**2).mean(1)
        i=int(d.argmin())
        if d[i]<best[0]: best=(float(d[i]),i,(sw,mi))
    return best
out={'pos':[],'tr':[]}
for p in pos: out['pos'].append({'name':p['name'],'tags':p['tags'],'f':p['seq'][0]})
for t in tr:
    a=match(decode(t['seq'][0])); b=match(decode(t['seq'][-1]))
    out['tr'].append({'name':t['name'],'tags':t['tags'],'props':t['props'],'refs':t['refs'],'frames':t['seq'],
        'from':a[1] if a[0]<0.003 else None,'fromD':round(a[0]**.5,3),'fromSwap':a[2][0],'to':b[1] if b[0]<0.003 else None,'toD':round(b[0]**.5,3),'toSwap':b[2][0]})
json.dump(out,open(sys.argv[2],'w'))
ok=sum(1 for t in out['tr'] if t['from'] is not None and t['to'] is not None)
print('positions',len(pos),'transitions',len(tr),'both ends matched',ok,'refs',sum(len(t['refs']) for t in out['tr']))
