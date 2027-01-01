const {chromium}=require('playwright-core');
const {pathToFileURL}=require('node:url'),assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.BROWSER_PATH||undefined,headless:true,args:['--disable-gpu','--no-first-run']});
 const errors=[];
 try{
 const browserCtx=await b.newContext({reducedMotion:'reduce',viewport:{width:1366,height:860}});
 const page=await browserCtx.newPage();page.setDefaultTimeout(7000);
 page.on('pageerror',e=>{errors.push(e.name);console.log('page error',e.name,(e.stack||'').split('\n').slice(1,3).map(l=>l.slice(-18)))});


 const url=pathToFileURL(process.argv[2]||'docs/dashboard.html').href;
 let server={rev:0,photos:{},records:{owner:'Gym',members:[],attendance:[],payments:[],staff:[],leads:[],expenses:[],training:[],pt:[],progress:[],diet:[],messages:[],feedback:[],coaching:[],terminalLinks:[]}};
 let failure=false,requests=0;
 const context=page.context();
 await context.route('https://*.supabase.co/**',async route=>{
  requests++;
  const req=route.request(),path=new URL(req.url()).pathname;
  if(failure)return route.abort('failed');
  const reply=(json,status=200)=>route.fulfill({json,status,headers:{'access-control-allow-origin':'*','cache-control':'no-store'}});
  if(path.includes('/token'))return reply({user:{id:'test-user'},access_token:'test-access',refresh_token:'test-refresh',expires_in:3600});
  if(req.headers().authorization!=='Bearer test-access')return reply({},403);
  if(path.includes('/logout'))return reply({});
  const v=req.postDataJSON();
  if(path.endsWith('pf_read'))return reply(v.known_rev===server.rev?{rev:server.rev}:server);
  if(path.endsWith('pf_save')){
   if(v.expected_rev!==server.rev)return reply({code:'40001'},400);
   server.records=v.next_records;Object.assign(server.photos,v.photo_changes);return reply(++server.rev);
  }
  return reply({},404);
 });

 const day=n=>new Date(Date.now()+19800000+n*86400000).toISOString().slice(0,10);
 const seed=()=>{
 for(let i=1;i<=161;i++){
 const id='PF-'+String(i).padStart(4,'0');
 server.records.members.push({id,name:'QA Person '+i,phone:'',date:'2025-01-01',expiry:day(i<=6?-5:i<=54?4:41),fee:i<=9?250:0,plan:i<=42?'Monthly':i<=105?'Annual':'Quarterly'});
 if(i<=115)server.photos[id]='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
 }
 };
 const login=async(id='dashboard')=>{
 if(page.url()!=='about:blank'){await page.evaluate(()=>saveQueue);await page.goto('about:blank')}
 await page.goto(url+'#'+id);
 await page.fill('#email','test@example.invalid');await page.fill('#pass','QA-only-password');
 await page.click('#unlockBtn');await page.waitForSelector('nav a',{state:'attached'});await page.waitForSelector('main h1');
 };
 const shot=async()=>{};const settled=async()=>{await page.evaluate(()=>saveQueue);await page.waitForFunction(()=>stored&&!writing)};

 const R=()=>server.records;
 const act=(a,id='',where='')=>page.locator(where+' [data-a="'+a+'"]'+(id?'[data-id="'+id+'"]':'')+':visible').first().click();
 const go=async id=>{await page.click('nav a[href="#'+id+'"]');assert.equal(await page.evaluate(()=>page),id)};
 const fields=async values=>{for(const [name,v] of Object.entries(values)){let q=page.locator('#modal [name="'+name+'"]');if(await q.evaluate(el=>el.tagName)==='SELECT')await q.selectOption(v);else await q.fill(v)}};
 const submit=async(values={},bad='')=>{
  await fields(values);const prior=server.rev;
  await page.click('#modal .submit .primary');
  if(bad){assert.match(await page.innerText('#error'),new RegExp(bad,'i'));assert.equal(server.rev,prior);return}
  await settled();assert(!await page.isVisible('#modal'),await page.locator('#modal').innerText({timeout:800}).catch(()=>''));assert.equal(server.rev,prior+1)
 };
 const create=async(p,data)=>{let n=R()[p].length;await act('new',p);await submit(data);assert.equal(R()[p].length,n+1);return R()[p][0].id};
 const change=async(p,id,data)=>{await act('edit',id);await submit(data);let r=R()[p].find(x=>x.id===id);for(let k in data)assert.equal(String(r[k]),data[k]);};
 const remove=async(p,id)=>{await act('remove',id);await submit();assert(!R()[p].some(r=>r.id===id))};
 const cancel=()=>act('close','','#modal');
 await page.addInitScript(()=>{window.print=()=>window.printed=true;Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>window.copied=text}})});
 await login();

 const pages=await page.evaluate(()=>pages.map(p=>p[0]));assert.equal(pages.length,22);
 for(const id of pages){await go(id);await page.waitForSelector('#main h1');}
 console.log('22 navigation links OK');
 await go('dashboard');await act('range');await submit({from:day(1),to:day(0)},'start date');await act('preset','1');await page.click('#modal .submit .primary');assert.equal((await page.innerText('.range')).trim(),'Today');
 for(let option of await page.locator('#chart option').evaluateAll(els=>els.map(e=>e.value)))await page.selectOption('#chart',option);
 await go('members');await act('new','members');await submit({name:'QA member',plan:'Quarterly',birthday:day(0),expiry:day(-1)},'expiry');await fields({plan:'Monthly',date:'2028-01-31'});assert.equal(await page.inputValue('#modal [name=expiry]'),'2028-02-29');await submit({date:day(0),plan:'Quarterly'});
 const member=R().members[0].id;assert.equal(R().members[0].fee,5000);
 await change('members',member,{phone:'0000000000',notes:'Test edit'});await go('birthdays');assert.equal(await page.locator('#results .person').count(),1);
 await go('memberships');await act('plan','Quarterly');assert.equal(await page.locator('#results .person').count(),1);
 await act('search');await page.fill('#find','QA member');await page.click('.found .person');await act('pay','','#modal');assert.equal(await page.inputValue('#modal [name=amount]'),'5000');
 await submit({date:day(1)},'earlier');await submit({date:day(0),amount:'3500',method:'Cash'});
 await go('payments');let pid=R().payments[0].id;await change('payments',pid,{amount:'5000',method:'Card'});assert.equal(await page.evaluate(()=>due(db.members[0])),0);
 let ptpay=await create('payments',{member,type:'Personal training',amount:'600'});assert.equal(await page.evaluate(()=>due(db.members[0])),0);
 await go('members');await act('profile',member);await act('checkin','','#modal');await submit({date:day(-1)},'predates');await submit({date:day(0)});
 await act('profile',member);await act('checkin','','#modal');await submit({},'already');await cancel();
 await act('profile',member);await act('renew','','#modal');await submit({plan:'Monthly'});assert.equal(await page.evaluate(()=>due(db.members[0])),2000);
 await go('attendance');let att=R().attendance[0].id;await change('attendance',att,{time:'10:35'});
 console.log('member lifecycle, dates, check-ins, membership fee and payment edits OK');
 await go('staff');let staff=await create('staff',{name:'QA Trainer',role:'Trainer',salary:'7500'});await go('access');await change('staff',staff,{access:'Requested'});
 await go('staff');await act('salary',staff);assert.equal(await page.inputValue('#modal [name=amount]'),'7500');await submit();assert.equal(R().expenses[0].category,'Salary');
 await go('expenses');let cost=await create('expenses',{name:'QA rent',amount:'300',category:'Rent'});await change('expenses',cost,{amount:'400'});
 await go('training');let cls=await create('training',{name:'QA group',staff,time:'10:00'});
 await go('pt');await act('new','pt');await submit({member,staff,time:'10:00'},'another booking');await submit({time:'11:00',expiry:day(3)});let pt=R().pt[0].id;await change('pt',pt,{notes:'QA PT'});
 await go('website');let lead=await create('leads',{name:'QA Trial',follow:day(0)});assert.equal(R().leads[0].source,'Website');
 await go('leads');await change('leads',lead,{status:'Contacted'});await act('alerts');await act('drill','leads:Due','#modal');assert.equal(await page.locator('#results tbody tr').count(),1);
 await act('convert',lead);await submit();assert.equal(R().leads[0].status,'Converted');assert.equal(R().members.length,2);
 console.log('staff, access tracker, salary, expenses, group/PT schedule conflicts, lead conversion OK');
 for(const p of ['progress','diet','messages','feedback']){
  await go(p);let id=await create(p,{member,notes:'QA '+p});await change(p,id,{notes:'Updated '+p});
  if(p==='messages'){await act('copy',id);assert.equal(await page.evaluate(()=>window.copied),'Updated messages')}
  await remove(p,id);
 }
 await go('reports');let totals=await page.evaluate(()=>Object.fromEntries(reportRows()));assert.equal(totals.Collections,'₹5,600');assert.equal(totals.Expenses,'₹7,900');assert.equal(totals['Net income'],'₹-2,300');
 await act('print');assert(await page.evaluate(()=>window.printed));
 await go('dashboard');if(await page.locator('.stat').count()<16)await act('expand');
 const links=await page.locator('.stat').evaluateAll(els=>els.map(x=>x.dataset.id));assert.equal(links.length,16);
 for(const link of links){await act('drill',link);assert.equal(await page.evaluate(()=>page),link.split(':')[0]);await go('dashboard')}
 console.log('all notes/feedback, clipboard, 16 dashboard links and report arithmetic OK');
 await go('training');await change('training',cls,{status:'Completed'});
 for(const [p,id] of [['attendance',att],['payments',ptpay],['payments',pid],['expenses',cost],['training',cls],['pt',pt],['leads',lead]]){await go(p);await remove(p,id)}
 assert.equal(await page.evaluate(()=>due(db.members.find(m=>m.name==='QA member'))),7000);
 await go('settings');await page.fill('#settings input','QA Gym');await page.click('#settings button');await settled();assert.equal(R().owner,'QA Gym');
 await act('lock','','main');await page.waitForSelector('#email');assert.equal(await page.locator('.person').count(),0);
 await login('settings');assert.equal(await page.inputValue('#settings input'),'QA Gym');
 await page.evaluate(()=>{lastActive=Date.now()-timeoutMs-1;scheduleLock()});await page.waitForSelector('#ownerLogin');
 console.log('record removal, balance recalculation, settings, manual and idle lock OK');

 assert.deepEqual(errors,[]);
 }finally{await b.close()}
})().catch(e=>{console.error(e.stack.slice(0,740));process.exitCode=1})
