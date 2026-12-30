# Cuts the waits out of the recording, writes short captions and the date on it, and puts quiet music under it.
import json, subprocess, sys
from PIL import Image, ImageDraw, ImageFont
src,marks,out=sys.argv[1:4]
d=json.load(open(marks)); m=d['marks']; total=float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',src]))
cuts=[(0,.9)]+[(a+.9,b-1.0) for a,b in d['waits'] if b-a>2.8]
keep,at=[],0.
for a,b in sorted(cuts):
    if b-a<.5 and a>0: continue
    if a>at: keep.append((at,a))
    at=b
keep.append((at,total))
def new(t): return sum(min(t,b)-a for a,b in keep if a<t)
length=sum(b-a for a,b in keep)
import datetime
day=datetime.datetime.fromisoformat(d['read'].replace('Z','+00:00')).astimezone(datetime.timezone(datetime.timedelta(hours=5.5)))
DAY=f"The live site on {day.day} {day.strftime('%B %Y')}. Play money."
import re
sec=re.search(r'(\d+) seconds later',d['said']['home'])[1]
W=[(m['open']+.3,m['make']-.2,'Give the pot a name, and put in some play money'),
 (m['made'],m['scan']-.2,'The pot is on Stellar. This code lets a friend in'),
 (m['scan']+.4,m['in']-.3,"On the right: the friend's phone, here a second browser"),
 (m['in'],m['run']-.4,'She is in. Both screens see it'),
 (m['run'],m['no']-.3,'A real call to the contract: give me everything'),
 (m['no'],m['told']+2.8,'No, twice. Every try is on the ledger'),
 (m['ask']-2.5,m['yes']-.3,"A bill needs everybody's yes"),
 (m['paid'],m['close']-.4,'Everybody said yes, so the hotel gets $200'),
 (m['close'],m['home']-.3,'Now we close the pool where the money works'),
 (m['home'],m['take']-.3,f'{sec} seconds later, all of it was home'),
 (m['take'],m['back']+2.4,'Her own part she can take back whenever she likes'),
 (m['limits']-.6,m['end']+.1,'ashuujha.github.io/opensafe')]
words=[(a,min(b,a+4.2) if i<len(W)-1 else b,t) for i,(a,b,t) in enumerate(W)] # a caption leaves again, so that it hides nothing for long
def label(text,size,path,pad=(34,16)):
    f=ImageFont.truetype('/tmp/londrina.ttf',size); x0,y0,x1,y1=f.getbbox(text); im=Image.new('RGBA',(x1-x0+2*pad[0],size+2*pad[1]),(26,17,16,255)); ImageDraw.Draw(im).text((pad[0]-x0,pad[1]-size*.10),text,font=f,fill='white'); im.save(path)
files=[]
label(DAY,34,'/tmp/day.png',(20,8)); 
for i,(a,b,t) in enumerate(words): label(t,58,f'/tmp/w{i}.png')
inputs=sum([['-loop','1','-t',str(length),'-i',f'/tmp/w{i}.png'] for i in range(len(words))],[])
f=''.join(f"[0:v]trim={a:.3f}:{b:.3f},setpts=PTS-STARTPTS[v{i}];" for i,(a,b) in enumerate(keep))+''.join(f'[v{i}]' for i in range(len(keep)))+f'concat=n={len(keep)}:v=1,fps=30[c0];'
f+='[1:v]format=rgba[day];[c0][day]overlay=W-w-22:H-h-18[c1];'
for i,(a,b,t) in enumerate(words): f+=f"[{i+2}:v]format=rgba[l{i}];[c{i+1}][l{i}]overlay=(W-w)/2:H-h-90:enable='between(t,{new(a):.2f},{new(b):.2f})'[c{i+2}];"
f+=f'[c{len(words)+1}]format=yuv420p[v]'
subprocess.check_call(['python3','bed.py',f'{length:.2f}'])
subprocess.check_call(['ffmpeg','-v','error','-y','-i',src,'-loop','1','-t',str(length),'-i','/tmp/day.png',*inputs,'-i','bed.wav','-filter_complex',f,'-map','[v]','-map',f'{len(words)+2}:a','-t',f'{length:.3f}','-c:v','libx264','-preset','slow','-crf','19','-c:a','aac','-b:a','160k','-movflags','+faststart',out])
print('length',round(length,1),'kept',[(round(a,1),round(b,1)) for a,b in keep])
