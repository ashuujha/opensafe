# Films the page's own jar up close, frame by frame, with the page's own code.
import sys, os, time, datetime
from playwright.sync_api import sync_playwright
T0=datetime.datetime(2026,12,30,12,0,0)
html='''<!doctype html><link rel=stylesheet href=style.css><link rel=stylesheet href=pot.css><style>html,body{margin:0;overflow:hidden;background:#ea4522}#jar{position:fixed;inset:0;width:1920px!important;height:1080px!important}</style><svg id=jar></svg><script type=module>
let list=[];const real=Element.prototype.animate;
Element.prototype.animate=function(k,o){const a=real.call(this,k,o);a.pause();a.currentTime=0;list.push([a,0,o.duration]);return a};
window.tick=(ms)=>{list=list.filter((e)=>{e[1]+=ms;if(e[1]>=e[2]){e[0].finish();return false}e[0].currentTime=e[1];return true})};
const {Jar}=await import("./jar.mjs");
Jar.prototype.frame=function(rows){this.rows=rows;this.svg.setAttribute("viewBox","-240 -4 960 540")};
window.J=new Jar(document.getElementById("jar"));
const S=(d)=>BigInt(Math.round(d*1e7));
const N=["Dev","Riya","Sam","Isha","Ashu"],H=[200,200,200,200,200];
window.party=(o={})=>{J.next=undefined;J.last={name:"Goa trip",members:N.slice(0,o.n??5).map((nick,i)=>({who:"w"+i,nick,has:S((o.has??H)[i]),yes:(o.yes??[]).includes(i)})),worth:S(o.worth??1000),me:undefined,place:o.place,payee:o.payee};J.paint()};
window.say=(i,yes)=>J.busts.get("w"+i).yes.setAttribute("opacity",yes?1:0);
window.sad=()=>[...J.busts.values()].forEach((b,i)=>b.body.querySelector('path[d^="M-8 -13"]').setAttribute("d","M-8 -9Q1 -17 9 -10"));
window.ok=1</script>'''
open('/home/claude/opensafe/site/closeup.html','w').write(html)
# He holds it, and then he runs with it.
HOLD="const b=J.busts.get('w0');J.at.people.append(b.node);const p=b.node.getAttribute('transform');b.node.setAttribute('transform',p.replace(/translate\\([^)]*\\)/,'translate(128 232)'));window.p0=p"
RUN="const b=J.busts.get('w0');b.mask.setAttribute('opacity',1);const go=(n,s)=>n.animate([{transform:'translate(0px,0px)'},{transform:'translate(-14px,0px)',offset:.18},{transform:`translate(${720/s}px,0px)`}],{duration:1150,easing:'ease-in'}).finished.then(()=>n.setAttribute('visibility','hidden'));go(J.at.shake,1);go(b.body,1.15);b.tag.setAttribute('opacity',0);b.name.textContent='';b.sum.textContent=''"
PAYIN=lambda i,sum: f"J.fly(J.busts.get('w{i}').spot,[240,60],4).then(()=>J.fill(BigInt({sum}e7)))"
SEQ={
 'collect':(3.4,[(-1,"party({worth:0})")]+[(.15+.28*i,PAYIN(i,200*(i+1))) for i in range(5)]),
 'hold':(2.4,[(-1,"party({});"+HOLD),(.2,"J.wobble(4)")]),
 'gone':(3.4,[(-1,"party({});"+HOLD),(.15,RUN),(1.35,"sad()")]),
 'safe':(3.0,[(-1,"party({place:'Better'})"),(.2,"J.wobble(5)")]),
 'steal':(4.6,[(-1,"party({place:'Better'})"),(.15,"window.w=J.thief('w0',new Promise(d=>setTimeout(d,1500)))")]),
 'paid':(4.8,[(-1,"party({place:'Better',payee:'Hotel'})")]+[(.35+.28*i,f"say({i},1);J.wobble(2)") for i in range(5)]+[(1.95,"party({place:'Better',payee:'Hotel',worth:250,has:[50,50,50,50,50]});J.paid('Hotel')")]),
 'took':(2.6,[(-1,"party({place:'Better',worth:1000})"),(.2,"J.took('w2');J.fill(8000000000n)")]),
 'closed':(5.2,[(-1,"party({place:'Sunny'})"),(.5,"J.last.place=undefined;J.closed()")]),
}
only=sys.argv[1:]
with sync_playwright() as p:
    b=p.chromium.launch()
    for name,(length,cues) in SEQ.items():
        if only and name not in only: continue
        os.makedirs(f'close/{name}',exist_ok=True)
        pg=b.new_page(viewport={'width':1920,'height':1080}); pg.on('pageerror',lambda e:print('ERR',name,e))
        pg.clock.install(time=T0); pg.clock.pause_at(T0+datetime.timedelta(seconds=1)); pg.goto('http://localhost:8095/closeup.html'); pg.wait_for_function('window.ok') if False else time.sleep(1.0)
        pg.evaluate("document.fonts.load('900 30px \"Londrina Solid\"')"); time.sleep(.3)
        cues=sorted(cues); t=min(0,cues[0][0]); n=0
        while t<length:
            while cues and cues[0][0]<=t+1e-6: pg.evaluate("()=>{"+cues.pop(0)[1]+"}")
            ms=33 if round(t*30)%3 else 34
            pg.clock.run_for(ms); pg.evaluate(f"()=>tick({1000/30})"); t+=1/30
            if t>0: pg.screenshot(path=f'close/{name}/{n:04d}.jpg',type='jpeg',quality=92); n+=1
        print(name,n,flush=True); pg.close()
    b.close()
