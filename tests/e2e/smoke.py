"""Prueba rápida (≈40 s): arrancar con el botón principal, seguir por código, mandar mensaje y nota de voz."""
import asyncio, json, os
from playwright.async_api import async_playwright
HERE=os.path.dirname(os.path.abspath(__file__))
URL=os.environ.get('BRODI_URL','http://localhost:8766/index.html')
STYLE=json.dumps({'version':8,'sources':{},'layers':[{'id':'background','type':'background','paint':{'background-color':'#EFEDE6'}}]})
errs=[]
async def main():
    async with async_playwright() as pw:
        b=await pw.chromium.launch(executable_path=os.environ.get('CHROME','/usr/bin/google-chrome'),args=['--no-sandbox','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream'])
        ctx=await b.new_context(viewport={'width':393,'height':852},permissions=['geolocation','microphone'],geolocation={'latitude':41.364,'longitude':2.15,'accuracy':6})
        await ctx.add_init_script(open(os.path.join(HERE,'mock-backend.js')).read())
        await ctx.route('**/tiles.openfreemap.org/**',lambda r:r.fulfill(body=STYLE,content_type='application/json') if '/styles/' in r.request.url else r.fulfill(status=404,body=''))
        async def page(ns):
            p=await ctx.new_page(); p.on('pageerror',lambda e:errs.append(ns+': '+str(e)))
            await p.goto(URL+'?p='+ns); await p.wait_for_function('window.__brodi'); await p.wait_for_timeout(900); return p
        ev=lambda p,c:p.evaluate('(c)=>{with(__brodi){return eval(c)}}',c)
        A=await page('sa'); await ev(A,"S.nick='Ignasi';S.vis='link';save();push()")
        await A.click('#hbody [data-act=fab]'); await A.wait_for_timeout(4500)
        ok_start=await ev(A,"!!(S.me&&S.me.raceId==='free'&&!S.me.done)")
        code=await ev(A,'S.code')
        B=await page('sb'); await ev(B,f"followCode('{code}')"); await B.wait_for_timeout(2000)
        rid=await ev(B,"Object.keys(runtime.remote)[0]")
        await ev(B,f"openRunner('{rid}')"); await B.wait_for_timeout(800)
        await B.click('#tcard [data-act=msg]'); await B.wait_for_timeout(300)
        has_name=await B.evaluate("!!document.querySelector('#mname')")
        await B.fill('#mname','Marta'); await B.fill('#mtext','Vamos máquina'); await B.click('#msend'); await B.wait_for_timeout(800)
        await B.click('#tcard [data-act=voice]'); await B.wait_for_timeout(300); await B.click('#ov [data-act=recStart]'); await B.wait_for_timeout(1800); await B.click('#ov [data-act=recStop]'); await B.wait_for_timeout(600); await B.click('#ov [data-act=recSend]'); await B.wait_for_timeout(800)
        await ev(A,'sync()'); await A.wait_for_timeout(1500)
        inbox=await ev(A,"JSON.stringify(runtime.inbox.map(x=>[x.k,x.a,x.m,!!x.au]))")
        print(json.dumps({'start':ok_start,'name_field':has_name,'inbox':json.loads(inbox),'errors':errs},ensure_ascii=False))
        await b.close()
asyncio.run(main())
