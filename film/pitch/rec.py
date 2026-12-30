# The pieces of the recording that the film shows, and the numbers that go with them.
import json, subprocess, os, glob, re, datetime, shutil
F='/home/claude/film-branch/film/'; d=json.load(open(F+'person.json')); m=d['marks']
P={'make':(m['make']-1.3,2.2),'made':(m['made']+.3,1.8),'in':(m['in']-.6,3.4),'told':(m['no']+.2,3.8)}
frames={}
for n,(a,l) in P.items():
    shutil.rmtree(f'rec/{n}',ignore_errors=True); os.makedirs(f'rec/{n}')
    subprocess.check_call(['ffmpeg','-v','error','-ss',f'{a:.3f}','-t',str(l),'-i',F+'person.mp4','-vf','fps=30','-start_number','0','-q:v','2',f'rec/{n}/%04d.jpg']); frames[n]=len(glob.glob(f'rec/{n}/*'))
sec=re.search(r'(\d+) seconds later',d['said']['home']); day=datetime.datetime.fromisoformat(d['read'].replace('Z','+00:00')).astimezone(datetime.timezone(datetime.timedelta(hours=5.5)))
json.dump(dict(frames=frames,seconds=int(sec[1]) if sec else 0,day=f"{day.day} {day.strftime('%B %Y')}"),open('marks.json','w')); print(open('marks.json').read())
