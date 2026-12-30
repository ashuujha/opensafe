# When every line is spoken, and when every word of it starts. Writes timeline.json for the picture and the sound.
import json, math, re
V='/home/claude/voice/run2/'
D=json.load(open(V+'dur.json')); L={i:t for i,t,_ in json.load(open(V+'lines.json'))}
log={}
for l in open(V+'out.log'):
    m=re.match(r'(\w+) [\d.]+s (.*)',l)
    if m: log[m[1]]=m[2].strip()
BEAT=0.6
gap={'h1':.55,'h2':.75,'p1':.45,'p2':.45,'p3':.9,'p4':.7,'d1':.45,'d2':.85,'w1':1.0,
'o1':1.7,'c1':.5,'m1':.1,'m2':.1,'m3':.55,'c2':.45,'c3':.5,'c4':1.9,'l1':.45,'l2':.8,'t1':1.7,'x1':.55,'x2':.45,'x3':1.0,'x4':.75,'e1':.35,'e2':3.6}
t=.9; S={}
order=list(L)
for i in order[:order.index('o1')]:
    S[i]=round(t,3); t+=D[i]+gap[i]
drop=round(t,3)
def snap(x): return drop+math.ceil((x-drop)/(BEAT/2)-.12)*(BEAT/2)
for i in order[order.index('o1'):]:
    t=snap(t); S[i]=round(t,3); t+=D[i]+gap[i]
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
