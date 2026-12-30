import sys, base64, json, subprocess
from playwright.sync_api import sync_playwright
part,parts=int(sys.argv[1]),int(sys.argv[2]); T=json.load(open('timeline.json')); N=round(T['total']*30)
a,b=N*part//parts,N*(part+1)//parts
ff=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','image2pipe','-framerate','30','-c:v','mjpeg','-i','-','-c:v','libx264','-preset','veryfast','-crf','16','-pix_fmt','yuv420p','-color_range','tv','-vf','scale=out_color_matrix=bt709:out_range=tv','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',f'part{part}.tmp.mp4'],stdin=subprocess.PIPE)
with sync_playwright() as p:
    br=p.chromium.launch(); pg=br.new_page(); pg.on('pageerror',lambda e:print('ERR',e,flush=True))
    pg.goto('http://localhost:8092/film.html'); pg.wait_for_function('window.ready',timeout=60000)
    for f in range(a,b):
        ff.stdin.write(base64.b64decode(pg.evaluate('t=>jpeg(t)',f/30)))
        if (f-a)%300==0: print(part,f-a,b-a,flush=True)
    br.close()
ff.stdin.close(); assert ff.wait()==0
import os; os.rename(f'part{part}.tmp.mp4',f'part{part}.mp4'); print('done',part,flush=True)
