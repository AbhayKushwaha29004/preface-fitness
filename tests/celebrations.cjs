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
 const add=(id,name,date,birthday,anniversary='')=>R().members.push({id,name,phone:'000000000'+id.slice(-1),date,birthday,anniversary,expiry:'2030-01-01',fee:1000,plan:'Annual'});
 add('PF-0001','QA One','2024-12-31','2000-01-01');
 add('PF-0002','QA Two','2025-01-01','','2025-02-01');
 add('PF-0003','QA Three','2026-12-31','2000-02-29');
 const before=structuredClone(R().members);
 await page.clock.setFixedTime(new Date('2026-12-30T20:00:00Z'));
 const notice=page.locator('.birthdayWelcome');
 await login('birthdays');
 assert.deepEqual(await notice.locator('.when').allTextContents(),['Tomorrow']);
 await act('viewBirthdays');
 assert.equal(await page.inputValue('#eventType'),'Birthday');
 assert.equal(await page.inputValue('#eventFrom'),'2026-12-31');
 assert.equal(await page.inputValue('#eventTo'),'2027-01-02');
 assert.equal(await page.locator('#results .person').count(),1);
 await go('birthdays');
 assert(!await notice.isVisible());
 const count=async n=>assert.equal(await page.locator('#results .person').count(),n);
 await count(2);
 await act('alerts');await act('dateToday');await count(1);
 await act('dateRange','next');await page.selectOption('#eventType','Birthday');await count(1);
 await act('birthdayDraft');assert.match(await page.inputValue('#modal textarea'),/Happy birthday, QA One/);
 await act('close','','#modal');assert.equal(server.rev,0);
 await page.selectOption('#eventType','Membership anniversary');await count(1);
 await page.fill('#eventFrom','2027-01-02');await page.fill('#eventTo','2027-02-01');await count(1);
 assert.match(await page.innerText('#results'),/QA Two/);
 await page.fill('#eventTo','2027-01-01');assert.match(await page.innerText('#results'),/valid dates/);
 await page.selectOption('#eventType','Birthday');
 await page.fill('#eventTo','2027-02-28');await count(1);assert.match(await page.innerText('#results'),/28 Feb/);
 await act('dateDirectory','missing');await count(1);
 await act('dateEdit','PF-0002');await submit({birthday:'2030-02-15'},'future');await submit({birthday:'1999-12-31'});await count(0);
 before[1].birthday='1999-12-31';assert.deepEqual(R().members,before);
 await login('birthdays');
 assert.deepEqual(await notice.locator('.when').allTextContents(),['Today','Tomorrow']);
 await act('close','','#modal');await count(3);
 await page.fill('#query','0000000002');await count(1);
 await page.fill('#query','PF-0001');await count(2);
 await page.fill('#query','');await act('dateRange','month');await count(2);
 await act('dateRange','year');await count(5);
 await page.setViewportSize({width:360,height:790});
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await act('dateDirectory','everyone');await count(3);
 await act('dateEdit','PF-0002');await submit({anniversary:''});
 await act('dateRange','next');await count(4);
 add('PF-0004','QA Four','2025-01-01','1998-01-02');
 add('PF-0005','QA Five','2025-01-01','1998-01-03');
 await page.emulateMedia({reducedMotion:'no-preference'});
 await login();
 assert.deepEqual(await notice.locator('.when').allTextContents(),['Today','Tomorrow','In 2 days']);
 assert(await notice.evaluate(el=>el.scrollWidth<=el.clientWidth));
 assert.equal(await notice.locator('.birthdayTimer').evaluate(el=>getComputedStyle(el).animationDuration),'10s');
 await page.waitForTimeout(9000);
 assert(await notice.isVisible());
 await notice.waitFor({state:'detached',timeout:2000});
 await page.clock.setFixedTime(new Date('2027-05-10T00:00:00Z'));
 await login();assert(!await notice.isVisible());
 assert.deepEqual(errors,[]);
 console.log('Birthday and anniversary search, editing, reminders, mobile, leap day and year boundaries OK');
 }finally{await b.close()}
})().catch(e=>{console.error(e.stack.slice(0,740));process.exitCode=1})
