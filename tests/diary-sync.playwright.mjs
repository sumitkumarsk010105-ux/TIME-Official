// Build with VITE_SUPABASE_URL=https://isolated.invalid and VITE_SUPABASE_ANON_KEY=isolated-test.
// The real client performs REST upserts and pulls. No requests reach external services.
import fs from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { preview } from 'vite';

const account = {id:'11111111-1111-4111-8111-111111111111',username:'diary-check',isCloud:true,isGuest:false};
const day = '2027-01-02';
const key = 'chronolog_act_' + day;
const start = Date.parse(day+'T17:04:00+05:30');
const read = p => p.evaluate(k => JSON.parse(localStorage.getItem(k) || '[]'), key);
const click = (p,name) => p.getByRole('button',{name,exact:true}).first().click();
const wait = async fn => {
  for(let i=0;i<60;i++) {
    if(await fn()) return;
    await new Promise(resolve=>setTimeout(resolve,100));
  }
  assert.fail('condition not reached');
};

test('isolated phone and laptop diary round trip', async t => {
  assert.ok(fs.readdirSync('dist-diary-verified/assets').some(file =>
    file.endsWith('.js') && fs.readFileSync('dist-diary-verified/assets/' + file, 'utf8').includes('https://isolated.invalid')
  ), 'Use the isolated test build');
  const server = await preview({build:{outDir:'dist-diary-verified'},preview:{host:'127.0.0.1',port:5187,strictPort:true}});
  t.after(()=>server.close());
  const browser = await chromium.launch();
  t.after(()=>browser.close());
  let remote=null, fail=false, stamp=Date.now(), uploads=0, reads=0;
  async function device(width, timezoneId='Asia/Kolkata') {
    const context=await browser.newContext({viewport:{width,height:820},isMobile:width<600,hasTouch:width<600,timezoneId,serviceWorkers:'block'});
    const p=await context.newPage();
    p.setDefaultTimeout(6000);
    await p.clock.install({time:start});
    await p.addInitScript(({account})=>{
      if(sessionStorage.init) return;
      sessionStorage.init='1';
      localStorage.active_app_mode='flow';
      localStorage.time_daily_targets_prompted__device='1';
      localStorage.radial_auth_user=JSON.stringify(account);
      localStorage['sb-isolated-auth-token']=JSON.stringify({access_token:'test',refresh_token:'test',expires_at:2000000000,user:{id:account.id,email:'test@example.invalid',user_metadata:{username:account.username}}});
    },{account});
    await p.route('**/*',route=>{
      const req=route.request(),u=new URL(req.url());
      if(u.hostname==='127.0.0.1'){
        if(req.method()==='HEAD')return route.fulfill({headers:{Date:new Date(start).toUTCString()}});
        return route.continue();
      }
      if(u.hostname!=='isolated.invalid')return route.abort();
      const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'POST,PATCH,GET,OPTIONS'};
      const reply=(json,status=200)=>route.fulfill({headers,json,status});
      if(req.method()==='OPTIONS')return route.fulfill({headers,status:204});
      if(u.pathname==='/auth/v1/user')return reply({id:account.id,email:'test@example.invalid',user_metadata:{username:account.username}});
      if(u.pathname!=='/rest/v1/user_workspaces')return route.abort();
      if(req.method()==='PATCH'){
        uploads++;
        if(fail)return reply({message:'offline'},503);
        if(!remote || u.searchParams.get('user_id')!=='eq.'+remote.user_id ||
            u.searchParams.get('updated_at')!=='eq.'+remote.updated_at)return reply([]);
        remote={...remote,...req.postDataJSON(),updated_at:new Date(++stamp).toISOString()};
        return reply([{updated_at:remote.updated_at}]);
      }
      if(req.method()==='POST'){
        uploads++;
        if(fail)return reply({message:'offline'},503);
        remote={...req.postDataJSON(),updated_at:new Date(++stamp).toISOString()};
        return reply({updated_at:remote.updated_at});
      }
      reads++;
      return reply(remote?[remote]:[]);
    });
    await p.goto('http://127.0.0.1:5187/');
    await p.locator('.diary-card').waitFor();
    await p.waitForTimeout(350);
    return p;
  }
  const phone=await device(390), laptop=await device(1366);
  const pull=async p=>{
    await p.clock.fastForward(2000);
    await p.evaluate(()=>window.dispatchEvent(new Event('online')));
    await p.waitForTimeout(350);
  };
  const cloud=()=>remote?.payload.timelog_activities[day]||[];
  async function verify(a,b,title){
    const entry=(await read(a)).find(x=>x.title===title);
    assert.ok(entry,title+' local');
    await wait(()=>cloud().some(x=>x.id===entry.id));
    assert.equal(remote.user_id,account.id);
    await pull(b);
    assert.deepEqual((await read(b)).find(x=>x.id===entry.id),entry);
    const block=b.locator('.activity-block[title="'+title+'"]').first();
    assert.equal(await b.locator('input[type=date]').first().inputValue(),day);
    if(entry.endMinute-entry.startMinute<40){
      const target=b.getByRole('group',{name:'Short activities'}).getByRole('button',{name:title});
      const box=await target.boundingBox();
      assert.ok(box && box.height>=24 && box.width>30);
      if(title.endsWith('Timer60')){
        await target.click();
        await b.getByRole('button',{name:'Delete',exact:true}).last().waitFor();
        await click(b,'Cancel');
      }
    }
    const size=await block.evaluate(n=>n.getBoundingClientRect().height);
    console.log(title,entry.date,entry.endMinute-entry.startMinute,'min, height',size,'px',uploads,reads);
    return size;
  }
  async function manual(p,title) {
    await click(p,'Log Activity');
    await p.getByPlaceholder(/Deep Work on Operating/i).fill(title);
    if (title === 'mobile' || title === 'desktop') {
      const fields = p.locator('form select');
      const minute = title === 'mobile' ? 780 : 825;
      await fields.nth(0).selectOption(String(minute));
      await fields.nth(1).selectOption(String(minute + 15));
    }
    await click(p,/Save Diary Block/i);
    await p.waitForTimeout(400);
  }
  async function focus(p,mode,seconds,title){
    await click(p,p.viewportSize().width<600?'Focus':/Focus & Daily Plan/i);
    await click(p,mode);
    await p.getByPlaceholder(/Optional label/i).fill(title);
    await click(p,'Start Focus');
    await p.clock.fastForward(seconds*1000);
    await click(p,/Finish & Log/i);
    await click(p,p.viewportSize().width<600?'Diary':/24h Time Diary/i);
    await p.waitForTimeout(400);
  }
  for(const [a,b,label] of [[phone,laptop,'mobile'],[laptop,phone,'desktop']]){
    await manual(a,label);
    await verify(a,b,label);
    assert.equal((await read(a)).find(x=>x.title===label).endMinute-(await read(a)).find(x=>x.title===label).startMinute,15);
    for(const mode of ['Timer','Stopwatch'])for(const sec of [20,60,180,300,720]){
      const title=label+mode+sec;
      await focus(a,mode,sec,title);
      await verify(a,b,title);
      const session=(await read(b)).find(x=>x.title===title);
      assert.equal(session.endMinute-session.startMinute,Math.max(1,Math.round(sec/60)));
    }
  }
  const other=await device(1366,'Pacific/Auckland');
  assert.equal((await read(other)).length,22);
  assert.equal(await other.locator('input[type=date]').first().inputValue(),'2027-01-03');
  await other.getByRole('button',{name:'Previous day'}).click();
  await other.locator('.activity-block[title="mobileTimer60"]').first().waitFor({state:'attached'});
  fail=true;
  await focus(phone,'Stopwatch',60,'failed upload');
  assert.ok((await read(phone)).some(x=>x.title==='failed upload'));
  assert.ok(!cloud().some(x=>x.title==='failed upload'));
  assert.ok(uploads>22);
  await phone.reload();
  await phone.locator('.diary-card').waitFor();
  assert.ok((await read(phone)).some(x=>x.title==='failed upload'));
  fail=false;
  await manual(laptop,'other device while disconnected');
  await wait(()=>cloud().some(x=>x.title==='other device while disconnected'));
  await pull(phone);
  await verify(phone,laptop,'failed upload');
  assert.equal(cloud().length,24);
  assert.equal((await read(phone)).length,24);
  assert.equal((await read(laptop)).length,24);
  assert.equal(new Set(cloud().map(x=>x.id)).size,24);
  await phone.reload();
  await phone.locator('.diary-card').waitFor();
  assert.equal((await read(phone)).length,24);
  assert.equal(await phone.evaluate(()=>JSON.parse(localStorage.radial_auth_user).id),account.id);
});
