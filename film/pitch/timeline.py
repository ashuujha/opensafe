# When every line is spoken, and when every word of it starts. Writes timeline.json for the picture and the sound.
import json, math, re
V='/home/claude/voice/run3/'
D=json.load(open(V+'dur.json')); L={i:t for i,t,_ in json.load(open(V+'lines.json'))}
log={}
for l in open(V+'out.log'):
    m=re.match(r'(\w+) [\d.]+s (.*)',l)
    if m: log[m[1]]=m[2].strip()
BEAT=0.6
gap={'h1':.75,'h2':.55,'h3':2.3,'o1':.25,'o2':1.0,'c1':1.0,'c2':1.9,'c3':.35,'c4':.8,'s1':1.6,'s2':1.5,'s3':1.6,'b1':2.3,'b2':1.0,'k1':1.6,'k2':1.0,'k3':.9,'x1':.7,'e1':.5,'e2':3.4}
t=.7; S={}
order=list(L)
for i in order[:order.index('o1')]:
    S[i]=round(t,3); t+=D[i]+gap[i]
drop=round(t,3)
def snap(x): return drop+math.ceil((x-drop)/(BEAT/2)-.12)*(BEAT/2)
for i in order[order.index('o1'):]:
    t=snap(t+(.5 if i=='o1' else 0)); S[i]=round(t,3); t+=D[i]+gap[i]
W={}
for i in order:
    text=L[i].split(); ph=log[i].split()
    if len(ph)!=len(text): ph=text
    wt=[len(re.sub('[ˈˌ.,?!]','',p))+1.2 for p in ph]
    pause=[7 if x[-1] in '.?!' else 3 if x[-1]==',' else 0 for x in text]; pause[-1]=0
    tot=sum(wt)+sum(pause); c=0; W[i]=[]
    for w,a,b in zip(text,wt,pause):
        W[i].append([w,round(S[i]+c/tot*D[i],3)]); c+=a+b
json.dump(dict(start=S,dur=D,words=W,drop=drop,total=round(t,2),beat=BEAT),open('timeline.json','w'))
print('drop',drop,'total',round(t,2)); print(S)
