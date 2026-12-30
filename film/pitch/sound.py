# The film's sound: the spoken lines, music and noises, all made here from numbers. Writes mix.wav.
import json, numpy as np
HOME=3.0 # seconds from the closing to the stamp in the picture
from scipy.io import wavfile
from scipy.signal import butter, sosfilt, resample_poly, fftconvolve
SR=48000; T=json.load(open('timeline.json')); S,D,W=T['start'],T['dur'],T['words']; drop=T['drop']; total=T['total']; B=T['beat']
N=int((total+1)*SR); rng=np.random.default_rng(5)
bus={k:np.zeros((N,2)) for k in ('voice','music','fx','low')}
def clock(s): return np.arange(int(s*SR))/SR
def put(name,x,at,gain=1,pan=0):
    i=int(at*SR)
    if i<0: x=x[-i:]; i=0
    x=x[:max(0,N-i)]
    if x.ndim==1: x=np.stack([x*np.cos((pan+1)*np.pi/4),x*np.sin((pan+1)*np.pi/4)],1)*1.0
    bus[name][i:i+len(x)]+=gain*x
def band(x,lo,hi,o=2): return sosfilt(butter(o,[lo,hi],'band',fs=SR,output='sos'),x,axis=0)
def low(x,f,o=2): return sosfilt(butter(o,f,'low',fs=SR,output='sos'),x,axis=0)
def high(x,f,o=2): return sosfilt(butter(o,f,'high',fs=SR,output='sos'),x,axis=0)
noise=lambda s: rng.standard_normal(int(s*SR))
hz=lambda n: 440*2**((n-69)/12)
# a room for the sounds to ring in
ir=np.stack([noise(2.6)*np.exp(-clock(2.6)*2.4),noise(2.6)*np.exp(-clock(2.6)*2.4)],1); ir=low(high(ir,220),5200); ir/=np.sqrt((ir**2).sum(0)).max()
def room(x,wet=.3): 
    y=np.stack([fftconvolve(x if x.ndim==1 else x[:,c],ir[:,c]) for c in (0,1)],1); d=np.zeros_like(y); d[:len(x)]=x[:,None] if x.ndim==1 else x
    return d+wet*y
# ---- voice
for i,s in S.items():
    a=np.fromfile(f'/home/claude/voice/run3/out/{i}.cut','<f4').astype(float); a=resample_poly(a,2,1)
    a=high(a,75); a=a+.35*band(a,2500,6500)-.12*band(a,250,500)
    env=np.sqrt(np.convolve(a**2,np.ones(960)/960,'same'))+1e-5; g=np.minimum(1,(.13/env)**.45); a=a*g
    a*=.15/np.sqrt((a[env>.02]**2).mean() if (env>.02).any() else 1)
    big=i in('o1','o2','c3','e1','e2')
    put('voice',room(a,.16 if big else .05),s,1.0)
# ---- noises
def boom(s=1.8,f=46,drive=1): t=clock(s); x=np.sin(2*np.pi*(f*t+38*(1-np.exp(-t*16))/16*2))*np.exp(-t*2.6); return np.tanh(x*2.2*drive)
def hit(): t=clock(.5); return boom(.9,52)[:len(t)]*.8+low(noise(.5),2600)*np.exp(-t*26)*.9
def whoosh(s=.55,up=True,a=500,b=5200):
    n=noise(s); t=np.linspace(0,1,len(n)); out=np.zeros_like(n); K=7
    for k in range(K): 
        f=a*(b/a)**(k/(K-1)); c=k/(K-1); w=np.exp(-((t if up else 1-t)-c*.85-.1)**2/.012); out+=band(n,f*.75,min(f*1.35,20000))*w
    return out*np.sin(np.pi*t)**.7
def riser(s=1.4): t=clock(s); k=t/s; return (band(noise(s),900,9000)*k**2.4*.6+np.sin(2*np.pi*np.cumsum(110*2**(k*2.6))/SR)*k**2*.35)*np.minimum(1,(s-t)/.02)
def tick(f=2300): t=clock(.05); return np.sin(2*np.pi*f*t)*np.exp(-t*130)
def ding(n=88,s=1.4): t=clock(s); f=hz(n); return (np.sin(2*np.pi*f*t)+.4*np.sin(2*np.pi*2.76*f*t)*np.exp(-t*6)+.2*np.sin(2*np.pi*5.4*f*t)*np.exp(-t*12))*np.exp(-t*3.6)
def buzz(): t=clock(.38); return np.tanh(3*np.sin(2*np.pi*98*t)+2*np.sin(2*np.pi*103*t))*np.minimum(1,(.38-t)/.03)*np.minimum(1,t/.004)
def glitch(s=.3): n=noise(s); h=np.repeat(rng.random(int(s*60)+1),SR//60)[:len(n)]; return high(n,1500)*(h>.5)*.7+np.sign(np.sin(2*np.pi*np.repeat(rng.integers(200,2400,int(s*60)+1),SR//60)[:len(n)]*clock(s)[:len(n)]))*(h>.72)*.3
def flutter(): x=np.zeros(int(.8*SR)); [x.__setitem__(slice(int(j*.085*SR),int(j*.085*SR)+2400),x[int(j*.085*SR):int(j*.085*SR)+2400]+band(noise(.05),1800,7500)*np.hanning(2400)) for j in range(8)]; return x
def clang(): t=clock(1.6); return sum(a*np.sin(2*np.pi*f*t)*np.exp(-t*d) for a,f,d in((.6,164,5),(.5,391,6),(.4,747,8),(.3,1213,11),(.2,2207,16)))+low(noise(1.6),900)*np.exp(-t*30)
def spring(): t=clock(.4); return np.sin(2*np.pi*np.cumsum(190+240*np.abs(np.sin(t*62))*np.exp(-t*7))/SR)*np.exp(-t*9)
E=lambda i: S[i]+D[i]
fx=lambda x,at,g,p=0,wet=.18: put('fx',room(x,wet),at,g,p)
# the money goes in, one friend holds it, and runs
for j in range(5): fx(flutter()[:int(.5*SR)],.15+j*.28,.30,(j-2)/3,.05); fx(ding(67+[0,2,4,7,9][j],.7),.75+j*.28,.07)
fx(tick(500),S['h2']-.05,.5); fx(whoosh(.35),S['h2']-.25,.18)
a=W['h3'][2][1]; fx(whoosh(.9,True,300,3000),a+.05,.40,.5); put('low',boom(1.7,40),a+1.15,.8); fx(tick(420),a+1.15,.5)
fx(riser(1.0),drop-1.05,.26)
put('low',boom(2.4,44,1.4),drop,1.1); fx(hit(),drop,.8,0,.3); fx(ding(74,2.2),S['o2']+.1,.10)
fx(whoosh(.45),S['c1']-.25,.25); fx(tick(900),S['c1']+.75,.4); fx(whoosh(.35),S['c2']-.2,.2); fx(ding(86,.5),S['c2']+.9,.12); fx(ding(91,1.0),S['c2']+1.02,.12); fx(whoosh(.35,False),S['c2']+1.25,.25,.4)
for w in (0,2): fx(hit(),W['c3'][w][1]-.05,.7); put('low',boom(1.0,50),W['c3'][w][1]-.05,.65)
fx(whoosh(.35),S['c4']-.25,.2); fx(ding(79,1.0),S['c4']+.6,.09)
fx(whoosh(.5,False),S['s1']-.3,.3); put('low',boom(1.3,44),W['s1'][3][1]-.04,.8)
G=W['s2'][3][1]-1.9; fx(whoosh(.45),G+.1,.35,-.4)
for q in range(4): fx(spring(),G+.65+q*.3,.16,-.2)
fx(buzz(),G+1.88,.34); fx(hit(),G+1.86,.9); put('low',boom(1.8,42,1.4),G+1.86,1.0); fx(whoosh(.5,False),G+2.1,.3,-.5)
fx(whoosh(.35),S['s3']-.3,.2); fx(ding(83,.6),S['s3']+.7,.11); fx(ding(79,1.0),S['s3']+.82,.10)
b=S['b1']-.1
for j in range(5): fx(ding(76+[0,2,4,7,9][j],.6),b+.35+.28*j,.10,(j-2)/3)
for j in range(6): fx(flutter()[:int(.3*SR)],b+2.0+j*.11,.24,.3,.05)
fx(hit(),b+3.15,.7); put('low',boom(1.2,52),b+3.15,.7); fx(ding(86,1.6),b+3.2,.12)
fx(flutter(),S['b2']+.4,.3,.1); fx(ding(81,1.2),S['b2']+1.3,.08)
c=W['k1'][7][1]; fx(whoosh(.35,False),c-.35,.3); fx(clang(),c,.75,-.5); fx(hit(),c,.8,-.3); put('low',boom(1.8,42,1.4),c,.9)
for j in range(4): fx(np.sin(2*np.pi*(740 if j%2 else 560)*clock(.26))*np.minimum(1,(.26-clock(.26))/.03)*.5,c+.35+j*.28,.05,0,.1)
fx(flutter(),c+1.4,.34,-.3); fx(flutter(),c+2.0,.30,-.1); HM=c+HOME; fx(hit(),HM,.7); put('low',boom(1.6,48),HM,.9); fx(ding(74,2.2),HM,.14); fx(ding(81,2.0),HM+.12,.12); fx(ding(86,2.0),HM+.24,.12)
fx(hit(),S['k3']-.12,.5)
for w in (3,5,7,12): put('low',boom(1.0,44),W['x1'][w][1]-.05,.45); fx(tick(700),W['x1'][w][1]-.05,.35)
fx(riser(.6),S['e1']-.66,.22); put('low',boom(2.6,44,1.4),S['e1']-.06,1.05); fx(hit(),S['e1']-.06,.8,0,.3); fx(ding(74,2.6),S['e2']+1.15,.12); fx(ding(81,2.2),S['e2']+1.3,.08)
# ---- music. Before the drop: a low drone and a heartbeat. After it: a tight beat with a plucked bass line.
def pad(notes,s,bright=900):
    t=clock(s); x=np.zeros((len(t),2))
    for k,n in enumerate(notes):
        for d,c in((-.06,0),(.06,1)):
            f=hz(n+d); x[:,c]+=sum(np.sin(2*np.pi*f*h*t+k+h)/h for h in(1,2,3,4,5))
    return low(x,bright)*np.sin(np.pi*np.clip(t/s,0,1))[:,None]**.5
step=B*8; k=0; a=0.
while a<drop-.5: n=[[41,48,53,57],[36,43,52,55],[38,45,50,57],[34,41,50,53]][k%4]; put('music',pad(n,min(step+1.2,drop-.35-a),1100),a,.046); a+=step; k+=1
a=drop-round((drop-S['h2'])/B)*B
while a<drop-1.2:
    put('low',boom(.45,48)*np.exp(-clock(.45)*6),a,.30); put('music',high(noise(.05),6500)*np.exp(-clock(.05)*110),a+B/2,.05,.2); a+=B
def kick(): t=clock(.42); return np.tanh(2.4*np.sin(2*np.pi*(48*t+ (1-np.exp(-t*34))*5.2))*np.exp(-t*7.5))+high(noise(.42),3000)*np.exp(-t*420)*.3
def snare(): t=clock(.28); return band(noise(.28),900,8200)*np.exp(-t*17)*.75+np.sin(2*np.pi*190*t)*np.exp(-t*26)*.6
def hat(o=False): s=.2 if o else .05; return high(noise(s),7600)*np.exp(-clock(s)*(20 if o else 95))
def bass(n,s): t=clock(s); f=hz(n); x=sum(np.sin(2*np.pi*f*h*t)/h**1.15 for h in range(1,9)); return np.tanh(low(x,680)*1.5)*np.exp(-t*3.4)*np.minimum(1,t/.004)*np.minimum(1,(s-t)/.02)
def stab(ns): t=clock(.3); return sum(np.sign(np.sin(2*np.pi*hz(n)*t))*.3+np.sin(2*np.pi*hz(n)*t) for n in ns)*np.exp(-t*13)
K,SN,H,HO=kick(),snare(),hat(),hat(True); root=[41,36,38,34]; line=[0,None,12,None,7,None,12,None]; chord=[[65,69,72],[64,67,72],[62,65,69],[62,65,70]]
bar=0; a=drop
while a<S['e1']-.3:
    r=root[bar%4]; quiet=S['x1']-.3<=a+B<S['e1'] or S['k1']-.2<=a+B<S['k2']
    for q in range(16):
        at=a+q*B/4
        if at>=S['e1']-.25: break
        if q in(0,8,10 if bar%2 else 0) and not quiet: put('low',K,at,.50)
        if q in(4,12) and not quiet: put('music',room(SN,.12),at,.20)
        put('music',HO if q%8==6 else H,at,(.08,.03,.06,.03)[q%4]*(.4 if quiet else 1),.35 if q%2 else -.2)
        if q%2==0 and line[q//2] is not None: put('music',bass(r+line[q//2],B/2*.95),at,.20 if not quiet else .10)
        if q in(3,6,11,14) and not quiet: put('music',room(stab(chord[bar%4]),.3),at,.028,(.4,-.4)[q%2])
    a+=B*4; bar+=1
a=S['e1']-.06; put('music',pad([41,48,53,57,60],T['total']-a+.6,1500),a-.3,.070)
for q in range(6): put('music',bass(41+(0,12,7,12,0,12)[q],B/2),a+q*B/2,.18); put('low',K,a+q*B/2,.4 if q%2==0 else 0)

# ---- the voice comes first: the rest steps back while somebody speaks
v=np.abs(bus['voice']).max(1); e=np.convolve(v,np.hanning(int(.24*SR))/(.12*SR),'same'); duck=1-.52*np.clip(e/.09,0,1); duck2=1-.26*np.clip(e/.09,0,1)
out=bus['voice']*1.0+bus['music']*duck[:,None]*.95+bus['fx']*duck2[:,None]*.8+bus['low']*duck2[:,None]*.62
out=out[:int(total*SR)]; fade=int(.6*SR); out[-fade:]*=np.linspace(1,0,fade)[:,None]
out=high(out,28); out=np.tanh(out/.95)*.95
out*=.84/np.abs(out).max()
rest=bus['music']*duck[:,None]*.95+bus['fx']*duck2[:,None]*.8+bus['low']*duck2[:,None]*.62
for i in S:
    q=slice(int(S[i]*SR),int((S[i]+D[i])*SR)); f=lambda x: 20*np.log10(np.sqrt((band(x[q].mean(1),300,5000)**2).mean())+1e-9); print(i,'voice over the rest, 300-5000 Hz:',round(f(bus['voice'])-f(rest),1),'dB')
wavfile.write('mix.wav',SR,(out*32767).astype('<i2'))
for k,x in bus.items(): print(k,'rms',round(float(np.sqrt((x**2).mean())),4),'peak',round(float(np.abs(x).max()),3))
