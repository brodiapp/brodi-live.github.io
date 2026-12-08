import asyncio, io, json, sys, math
from playwright.async_api import async_playwright
from PIL import Image
import os
URL=os.environ.get('BRODI_URL','http://localhost:8766/index.html')
OUT=os.environ.get('BRODI_SHOTS','/tmp/brodi-shots')
os.makedirs(OUT,exist_ok=True)
HERE=os.path.dirname(os.path.abspath(__file__))
buf=io.BytesIO(); Image.new('RGB',(256,256),(232,230,224)).save(buf,'PNG'); TILE=buf.getvalue()
mock=open(os.path.join(HERE,'mock-backend.js')).read()
vlc=[tuple(map(float,p.split(','))) for p in open(os.path.join(HERE,'valencia-points.txt')).read().strip().split(';')]
def hav(a,b):
    R=6371000;la1,lo1,la2,lo2=map(math.radians,[*a,*b]);h=math.sin((la2-la1)/2)**2+math.cos(la1)*math.cos(la2)*math.sin((lo2-lo1)/2)**2;return 2*R*math.asin(math.sqrt(h))
cum=[0]
for i in range(1,len(vlc)): cum.append(cum[-1]+hav(vlc[i-1],vlc[i]))
def at(d):
    for i in range(1,len(cum)):
        if cum[i]>=d:
            f=(d-cum[i-1])/((cum[i]-cum[i-1]) or 1); a,b=vlc[i-1],vlc[i]; return (a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f)
    return vlc[-1]
errs=[]
# catálogo de prueba: tres carreras reales del catálogo (sin trazado), para ver la lista de próximas
SEED='''(()=>{if(localStorage.__mockdb)return;localStorage.__mockdb=JSON.stringify({races:[
{id:'mlg-maraton',name:'Maratón Málaga',city:'Málaga',country:'ES',kind:'marathon',dist_m:42195,date:'2026-12-13',search:'maraton malaga',meta:{}},
{id:'bcn-mitja',name:'Mitja Marató Barcelona',city:'Barcelona',country:'ES',kind:'half',dist_m:21097,date:'2027-02-14',search:'mitja marato barcelona',meta:{}},
{id:'bcn-marato',name:'Marató Barcelona',city:'Barcelona',country:'ES',kind:'marathon',dist_m:42195,date:'2027-03-14',search:'marato barcelona',meta:{}}]})})()'''
async def ev(p,code):
    return await p.evaluate('(c)=>{with(__brodi){return eval(c)}}',code)
async def page(ctx,ns,w=393,h=852):
    p=await ctx.new_page(); await p.set_viewport_size({'width':w,'height':h})
    p.on('pageerror',lambda e:errs.append(f'[{ns}] '+str(e)))
    p.on('console',lambda m:errs.append(f'[{ns}] console.'+m.type+': '+m.text) if m.type in('error','warning') and 'GL Driver Message' not in m.text else None)
    await p.goto(URL+'?p='+ns); await p.wait_for_function('window.__brodi'); await p.wait_for_timeout(1200); return p
async def main():
    async with async_playwright() as pw:
        b=await pw.chromium.launch(executable_path=os.environ.get('CHROME','/usr/bin/google-chrome'),args=['--no-sandbox','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--autoplay-policy=no-user-gesture-required'])
        ctx=await b.new_context(device_scale_factor=2,color_scheme='light',has_touch=True,permissions=['geolocation'],geolocation={'latitude':vlc[0][0]-0.0006,'longitude':vlc[0][1]+0.0004,'accuracy':8})
        await ctx.add_init_script(mock)
        STYLE=json.dumps({'version':8,'sources':{},'layers':[{'id':'background','type':'background','paint':{'background-color':'#EFEDE6'}}]})
        await ctx.route('**/tiles.openfreemap.org/**',lambda r:r.fulfill(body=STYLE,content_type='application/json') if '/styles/' in r.request.url else r.fulfill(status=404,body=''))
        await ctx.add_init_script(SEED)
        A=await page(ctx,'a'); await A.screenshot(path=OUT+'/v_hoy.png')
        # A: nombre y visibilidad con enlace
        await A.click('#tabs [data-t=per]'); await A.fill('#nick','Ignasi'); await A.press('#nick','Enter'); await A.wait_for_timeout(400)
        await A.screenshot(path=OUT+'/v_per.png')
        await A.click('#per [data-act=share]'); await A.wait_for_timeout(300); await A.click('#ov [data-act=vis][data-id=link]'); await A.wait_for_timeout(300)
        await A.screenshot(path=OUT+'/v_share.png'); codeA=await ev(A,'S.code'); await A.click('#ov .sh button')
        # A empieza carrera real con GPS simulado junto a la salida
        await A.click('#tabs [data-t=car]'); await A.wait_for_timeout(500); await A.screenshot(path=OUT+'/v_car.png')
        await A.click('#clist [data-id=vlc]'); await A.wait_for_timeout(900); await A.screenshot(path=OUT+'/v_course.png')
        await A.click('[data-act=choose][data-id=vlc]'); await A.wait_for_timeout(500); await A.screenshot(path=OUT+'/v_hoy_race.png')
        await A.click('#hoy [data-act=start]'); await A.wait_for_timeout(4800)
        st=await ev(A,'JSON.stringify({pre:S.me&&S.me.pre,p:S.me&&S.me.pings.length,d:S.me&&S.me.dStart})'); print('A after start',st)
        await A.screenshot(path=OUT+'/v_pre.png')
        # B sigue a A
        B=await page(ctx,'b'); await B.click('#tabs [data-t=per]'); await B.fill('#nick','Marta'); await B.press('#nick','Enter')
        await B.click('#tabs [data-t=vivo]'); await B.fill('#fcode',codeA); await B.click('#folf button'); await B.wait_for_timeout(1500)
        # mover a A por el recorrido: 35 m cada segundo
        d=0
        for i in range(42):
            d+=35; la,lo=at(d); await ctx.set_geolocation({'latitude':la,'longitude':lo,'accuracy':6}); await A.wait_for_timeout(1000)
            if i==6: print('A t+7',await ev(A,'JSON.stringify({pre:S.me.pre,p:S.me.pings,cur:runtime.cur})'))
        print('A end',await ev(A,'JSON.stringify({p:S.me.pings.length,last:S.me.pings[S.me.pings.length-1],sent:S.sentSeq,off:S.me.off})'))
        await A.screenshot(path=OUT+'/v_run.png')
        await A.click('[data-m="1"]'); await A.wait_for_timeout(400); await A.screenshot(path=OUT+'/v_run_ritmos.png')
        await A.click('[data-m="2"]'); await A.wait_for_timeout(400); await A.screenshot(path=OUT+'/v_run_proj.png')
        await ev(B,'sync()'); await B.wait_for_timeout(1500)
        print('B remote',await ev(B,'JSON.stringify(Object.values(runtime.remote).map(r=>({n:r.name,race:r.raceId,p:r.pings.length,d:lastP(r).d,pre:r.pre})))'))
        await B.screenshot(path=OUT+'/v_b_vivo.png')
        await B.click('#vbody [data-act=open]'); await B.wait_for_timeout(1800); await B.screenshot(path=OUT+'/v_b_runner.png')
        # B le manda a A un ánimo, un mensaje escrito y una nota de voz
        await B.click('#tcard [data-act=cheer]'); await B.wait_for_timeout(900)
        await B.click('#tcard [data-act=msg]'); await B.wait_for_timeout(500); await B.fill('#mtext','Vas como un tiro, sigue así'); await B.screenshot(path=OUT+'/v_b_msg.png')
        await B.click('#msend'); await B.wait_for_timeout(900)
        await B.click('#tcard [data-act=voice]'); await B.wait_for_timeout(400); await B.click('#ov [data-act=recStart]'); await B.wait_for_timeout(2500); await B.screenshot(path=OUT+'/v_b_rec.png')
        await B.click('#ov [data-act=recStop]'); await B.wait_for_timeout(700); await B.screenshot(path=OUT+'/v_b_rec_done.png')
        await B.click('#ov [data-act=recSend]'); await B.wait_for_timeout(900)
        await ev(A,'sync()'); await A.wait_for_timeout(1800); await A.screenshot(path=OUT+'/v_a_banner.png')
        print('A inbox',await ev(A,'JSON.stringify(runtime.inbox.map(x=>[x.k,x.a,x.m,!!x.au,x.mt]))'))
        await A.click('[data-m="0"]'); await A.wait_for_timeout(400); await A.click('#tcard [data-act=inbox]'); await A.wait_for_timeout(500); await A.screenshot(path=OUT+'/v_a_inbox.png'); await ev(A,"ACT.ovx()")
        # liebre con tiempo exacto
        await ev(A,"goalSheet('vlc')"); await A.wait_for_timeout(300); await A.type('#gtime','25959'); await A.wait_for_timeout(200); await A.screenshot(path=OUT+'/v_a_hare.png')
        await A.click('#gsave'); await A.wait_for_timeout(300); print('A hare',await ev(A,"S.goals.vlc"))
        await B.click('[data-m="2"]'); await B.wait_for_timeout(500); await B.screenshot(path=OUT+'/v_b_proj.png')
        await B.click('[data-act=back]'); await B.wait_for_timeout(500)
        # B también corre (simulada) para ver dos en el mismo mapa desde C
        await ev(B,"chooseRace('vlc')"); await B.wait_for_timeout(300); await B.click('#fab'); await B.wait_for_timeout(300); await B.click('#ov [data-act=go][data-id=sim]'); await B.wait_for_timeout(9000)
        await ev(B,"S.vis='public';save();push()"); await B.wait_for_timeout(800)
        C=await page(ctx,'c',1440,900); await ev(C,f"followCode('{codeA}')"); await C.wait_for_timeout(2500)
        print('C remote',await ev(C,'JSON.stringify(Object.values(runtime.remote).map(r=>({n:r.name,p:r.pings.length,d:Math.round(lastP(r).d),sim:r.sim})))'))
        await C.screenshot(path=OUT+'/v_c_desk_vivo.png')
        await C.click('#vbody [data-act=vseg][data-id="1"]'); await C.wait_for_timeout(400); await C.screenshot(path=OUT+'/v_c_desk_ritmos.png')
        await C.click('#vbody [data-act=vseg][data-id="2"]'); await C.wait_for_timeout(400); await C.screenshot(path=OUT+'/v_c_desk_pasos.png')
        await C.click('#tabs [data-t=hoy]'); await C.wait_for_timeout(500); await C.screenshot(path=OUT+'/v_c_desk_hoy.png')
        await C.click('#tabs [data-t=car]'); await C.wait_for_timeout(500); await C.screenshot(path=OUT+'/v_c_desk_car.png')
        # amigos: A pasa a solo amigos; B pide; A acepta
        await A.click('[data-act=back]'); await ev(A,"ACT.vis(null,'friends')"); await A.wait_for_timeout(600); await ev(A,"ov('')")
        D=await page(ctx,'d'); await D.click('#tabs [data-t=per]'); await D.fill('#nick','Pau'); await D.press('#nick','Enter'); await ev(D,f"followCode('{codeA}')"); await D.wait_for_timeout(2000)
        print('D locked',await ev(D,'JSON.stringify(runtime.locked)'),await ev(D,'Object.keys(runtime.remote).length'))
        await D.screenshot(path=OUT+'/v_d_locked.png')
        await D.click('#vbody [data-act=ask]'); await D.wait_for_timeout(1500)
        await ev(A,'sync()'); await A.wait_for_timeout(1200); print('A reqs',await ev(A,'JSON.stringify(pendingReqs().map(x=>x.alias))'))
        rid=await ev(A,'pendingReqs()[0]&&pendingReqs()[0].id'); await ev(A,f"accept('{rid}')"); await A.wait_for_timeout(1200)
        await ev(D,'sync()'); await D.wait_for_timeout(1500); print('D after accept',await ev(D,'JSON.stringify(Object.values(runtime.remote).map(r=>({n:r.name,p:r.pings.length})))'))
        # A termina: el GPS debe pararse y no mandar nada más
        print('canClaim early',await ev(A,'canClaim()')); await ev(A,"finishRun('manual')"); await A.wait_for_timeout(800)
        n0=await ev(A,'S.me.pings.length'); 
        for k in range(4):
            d+=35; la,lo=at(d); await ctx.set_geolocation({'latitude':la,'longitude':lo,'accuracy':6}); await A.wait_for_timeout(700)
        print('A after finish',await ev(A,'JSON.stringify({watch:watchId,done:S.me.done,pings:S.me.pings.length,sent:S.sentSeq,last:S.me.pings[S.me.pings.length-1]})'),'before',n0)
        print('server state',await ev(A,"JSON.stringify(JSON.parse(localStorage.__mockdb).entries.filter(e=>e.runner_id===runtime.myId).map(e=>[e.race_id,e.state]))"))
        await ev(A,"openRunner('me')"); await A.wait_for_timeout(1200); await A.screenshot(path=OUT+'/v_a_done.png')
        await A.click('[data-m="2"]'); await A.wait_for_timeout(400); await A.screenshot(path=OUT+'/v_a_sum.png')
        await A.click('#tbin [data-act=newRun]'); await A.wait_for_timeout(500)
        # modo libre en una pista de 400 m: 3 vueltas a 12 m/s
        import math as M
        c=(41.3640,2.1500); R=63.66
        def tr(m): 
            a=m/R; return (c[0]+R*M.cos(a)/110540, c[1]+R*M.sin(a)/(111320*M.cos(M.radians(c[0]))))
        la,lo=tr(0); await ctx.set_geolocation({'latitude':la,'longitude':lo,'accuracy':5}); await A.wait_for_timeout(300)
        await A.click('#fab'); await A.wait_for_timeout(300); await A.click('#ov [data-act=go][data-id=free]'); await A.wait_for_timeout(4600)
        m=0
        for k in range(104):
            m+=12; la,lo=tr(m); await ctx.set_geolocation({'latitude':la,'longitude':lo,'accuracy':5}); await A.wait_for_timeout(1000)
        print('A free',await ev(A,'JSON.stringify({p:S.me.pings.length,d:Math.round(lastP(S.me).d),laps:laps(meNow()).map(l=>[Math.round(l.lap),Math.round(l.dist)]),sent:S.sentSeq})'))
        await A.screenshot(path=OUT+'/v_free_map.png'); await A.click('[data-m="1"]'); await A.wait_for_timeout(400); await A.screenshot(path=OUT+'/v_free_ritmos.png')
        await ev(D,'sync()'); await D.wait_for_timeout(1500)
        print('D sees',await ev(D,'JSON.stringify(Object.values(runtime.remote).map(r=>({n:r.name,race:r.raceId,p:r.pings.length,d:Math.round(lastP(r).d),laps:laps(r).length})))'))
        await D.click('#tabs [data-t=vivo]'); await D.wait_for_timeout(600); await D.screenshot(path=OUT+'/v_d_vivo_free.png')
        await A.click('[data-m="0"]'); await A.wait_for_timeout(500)
        # pausa: el GPS se para, quien sigue ve "En pausa" y no se suma distancia
        await A.click('#tcard [data-act=pause]'); await A.wait_for_timeout(500)
        d0=await ev(A,'lastP(S.me).d')
        for k in range(5):
            m+=12; la,lo=tr(m); await ctx.set_geolocation({'latitude':la,'longitude':lo,'accuracy':5}); await A.wait_for_timeout(700)
        await ev(D,'sync()'); await D.wait_for_timeout(1500)
        print('pause',await ev(A,'JSON.stringify({p:!!S.me.pausedAt,watch:watchId,d:Math.round(lastP(S.me).d)})'),round(d0),'D pill',await ev(D,"pillOf(runtime.remote[Object.keys(runtime.remote).find(k=>runtime.remote[k].free)])"))
        await A.click('#tcard [data-act=resume]'); await A.wait_for_timeout(600)
        for k in range(8):
            m+=12; la,lo=tr(m); await ctx.set_geolocation({'latitude':la,'longitude':lo,'accuracy':5}); await A.wait_for_timeout(1000)
        print('resume',await ev(A,'JSON.stringify({p:!!S.me.pausedAt,d:Math.round(lastP(S.me).d),mv:Math.round(movingTime(S.me)),breaks:S.me.pings.filter(p=>p.b).length})'))
        await A.click('[data-m="1"]'); await A.wait_for_timeout(500); await A.screenshot(path=OUT+'/v_free_splits.png'); await A.click('[data-m="0"]')
        await ev(A,"finishRun('stop')"); await A.wait_for_timeout(600); print('A free done',await ev(A,'JSON.stringify({watch:watchId,done:S.me.done})'))
        await A.click('#tabs [data-t=car]'); await A.wait_for_timeout(500); await A.screenshot(path=OUT+'/v_calendar.png')
        await D.click('#tabs [data-t=vivo]'); await D.wait_for_timeout(500); await ev(D,"ACT.vscope(null,'all')"); await D.wait_for_timeout(300); await D.screenshot(path=OUT+'/v_d_all.png')
        print('ERRORS:\n'+'\n'.join(errs[:25]) if errs else 'NO ERRORS')
        await b.close()
asyncio.run(main())
