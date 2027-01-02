// Run against the public web build. Only loopback connections are allowed.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {createServer} from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

test('Android-sized browser startup with a service worker and failed navigation',async t=>{
  let mode='ok';
  const requests=[];
  const server=createServer((req,res)=>{
    const u=new URL(req.url,'http://localhost');
    const file=u.pathname==='/'?'/index.html':u.pathname;
    if(req.method==='HEAD'){res.end();return;}
    if(file==='/index.html'){
      console.log('launch',mode);
      if(mode==='hang')return;
      if(mode==='503'){res.writeHead(503);res.end('Service unavailable');return;}
      if(mode==='404'){res.writeHead(404);res.end('Deployment unavailable');return;}
    }
    if(file.endsWith('.js') && mode==='broken' && file!=='/sw.js'){
      res.writeHead(503);res.end();return;
    }
    const root=path.resolve(process.env.TIME_CHECK_DIR||'dist');
    const target=path.resolve(root,'.'+file);
    if(!target.startsWith(root+path.sep)||!fs.existsSync(target)||!fs.statSync(target).isFile()){
      requests.push(file);
      res.writeHead(404);res.end();return;
    }
    const type={'.js':'application/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.svg':'image/svg+xml','.png':'image/png'}[path.extname(file)];
    if(type)res.setHeader('Content-Type',type);
    fs.createReadStream(target).pipe(res);
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>{server.closeAllConnections();server.close();});
  const origin='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({args:['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']});
  t.after(()=>browser.close());
  async function mobile(){
    const c=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    const page=await c.newPage();
    page.on('pageerror',e=>console.log('startup error',e.message));
    page.on('console',m=>{if(m.text().includes('[PWA]')||m.text().includes('[TIME boot]'))console.log(m.text())});
    page.on('requestfailed',r=>console.log('failed',new URL(r.url()).pathname,r.failure().errorText));
    return page;
  }
  const p=await mobile();
  await p.goto(origin);
  await p.locator('header').waitFor();
  await p.evaluate(()=>{localStorage.setItem('test-login-preservation','isolated');});
  assert.ok(await p.evaluate(async()=>!!(await Promise.race([navigator.serviceWorker.ready,new Promise(r=>setTimeout(()=>r(null),7000))]))),requests.join(','));
  await p.waitForFunction(()=>navigator.serviceWorker.controller !== null);
  for(const state of ['503','404','offline','hang']){
    mode=state;
    await p.context().setOffline(state==='offline');
    await p.reload({timeout:6500,waitUntil:'domcontentloaded'});
      await p.locator('header').waitFor({timeout:3000});
      assert.equal(await p.evaluate(()=>localStorage.getItem('test-login-preservation')),'isolated');
      console.log(state,'loaded');

  }
  mode='broken';
  const cold=await mobile();
  await cold.goto(origin);
  await cold.getByRole('button',{name:'Retry'}).waitFor({timeout:15000});
  console.log('bundle failure',await cold.locator('#root').innerText(),await cold.locator('button').count());
  mode='ok';
  await cold.getByRole('button',{name:'Retry'}).click();
  await cold.locator('header').waitFor();
  mode='hang';
  const noCache=await mobile();
  await assert.rejects(noCache.goto(origin,{timeout:1800}),/Timeout/);
  assert.equal(noCache.url(),'about:blank');
  console.log('cold navigation stalled before any HTML could run');
});
