# A quiet piece of music for under the screen recording. python3 bed.py <seconds>
import sys, re, numpy as np
from scipy.io import wavfile
src=open('sound.py').read()
total=float(sys.argv[1]); pre=src[:src.index('# ---- voice')].replace("T=json.load(open('timeline.json')); S,D,W=T['start'],T['dur'],T['words']; drop=T['drop']; total=T['total']; B=T['beat']",f"total={total}; B=0.66; S={{}}")
exec(pre)
m=src[src.index('def pad('):src.index('step=B*8')]; exec(m)
exec(src[src.index('def kick()'):src.index("K,SN,H,HO=")])
roots=[41,36,38,34]; chord=[[65,69,72],[64,67,72],[62,65,69],[62,65,70]]; pads=[[41,48,53,57],[36,43,52,55],[38,45,50,57],[34,41,50,53]]
a=0.; k=0
while a<total:
    left=min(B*8+1.0,total-a+.3); put('music',pad(pads[k%4],left,1000),a,.05)
    for q in range(16):
        at=a+q*B/2
        if at>total-1.5: break
        if q in(0,6,8,14): put('music',bass(roots[k%4],B*.45),at,.10)
        if q in(3,7,10,13): put('music',room(stab(chord[k%4]),.35),at,.020,(.4,-.4)[q%2])
        if a>B*7: put('music',hat(),at,.025,.3 if q%2 else -.2)
    a+=B*8; k+=1
out=bus['music'][:int(total*SR)]; f=int(2.5*SR); out[:SR]*=np.linspace(0,1,SR)[:,None]; out[-f:]*=np.linspace(1,0,f)[:,None]
out=np.tanh(high(out,40)); out*=.35/np.abs(out).max(); wavfile.write('bed.wav',SR,(out*32767).astype('<i2')); print('bed',total)
