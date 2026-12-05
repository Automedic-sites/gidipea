import subprocess,sys,time,json
import os as _os
ROOT=_os.path.dirname(_os.path.dirname(_os.path.abspath(__file__)))
PUB=_os.path.join(ROOT,'public')
OUT=_os.path.join(ROOT,'tests','out')+'/'
_os.makedirs(OUT,exist_ok=True)
from playwright.sync_api import sync_playwright
which=sys.argv[1]
root={'before':_os.environ.get('BEFORE_DIR',PUB),'after':PUB}[which]
port=8771 if which=='before' else 8772
srv=subprocess.Popen([sys.executable,'-m','http.server',str(port),'--directory',root],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
out=OUT+which+'/'; _os.makedirs(out,exist_ok=True); errs=[]
B='http://localhost:%d/'%port
def page(br,w,h,touch=False):
    c=br.new_context(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=touch,is_mobile=touch)
    p=c.new_page(); p.on('console',lambda m: errs.append(m.text) if m.type=='error' else None); p.on('pageerror',lambda e: errs.append(str(e))); return p
with sync_playwright() as pw:
    br=pw.chromium.launch()
    p=page(br,820,1180,True); p.goto(B); p.wait_for_timeout(1200); p.evaluate("document.querySelectorAll('.x-reveal').forEach(e=>e.classList.add('is-in'))"); p.wait_for_timeout(700); p.screenshot(path=out+'1-home-ipad.png',full_page=True)
    p=page(br,375,812,True); p.goto(B); p.wait_for_timeout(800)
    p.evaluate("G.openLesson('GDP-FND-101','Shop Safety','Foundations')"); p.wait_for_timeout(800); p.screenshot(path=out+'2-lesson-phone.png')
    p.click('#tab-quiz'); p.wait_for_timeout(300)
    for i in range(5):
        opts=p.locator('#ls-quiz .x-opt'); 
        ans=p.evaluate("i=>GDP_LESSONS['GDP-FND-101'].quiz[i].answer",i)
        opts.nth((ans+1)%4 if i==0 else ans).click(); p.wait_for_timeout(150)
        p.locator('#ls-quiz [data-q=next]').click(); p.wait_for_timeout(200)
    p.screenshot(path=out+'3-quiz-result-phone.png',full_page=False)
    p.evaluate("location.hash='learn'"); p.wait_for_timeout(600); p.screenshot(path=out+'4-learn-phone.png')
    p=page(br,820,1180,True); p.goto(B+'sim-preview/'); p.wait_for_timeout(2500); p.screenshot(path=out+'5-shopbay-ipad.png',full_page=True)
    br.close()
srv.terminate(); print(which,'errors:',errs)
