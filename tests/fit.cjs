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
const snap=shot;
seed();await login('fit');
 for(const w of [1440,1190,1050,950,820,720,390,320]){
  await page.setViewportSize({width:w,height:w<600?844:865});
  const dims=await page.evaluate(()=>[document.documentElement.scrollWidth-innerWidth,...['.aiLog','.aiBox','.aiSidebar','.aiGrid'].map(s=>{let el=document.querySelector(s);return el.scrollWidth-el.clientWidth}),document.querySelector('.aiLog').scrollHeight-document.querySelector('.aiLog').clientHeight]);
  if(dims.some(x=>x>1))console.log('AI overflow',w,dims);
  if([1440,390].includes(w))await snap('prefaceai'+w);
  await page.evaluate(()=>go('dashboard'));
  if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1))console.log('dash overflow',w);
  if([1440,390].includes(w))await snap('aidash'+w);
  await page.evaluate(()=>go('fit'));
 }
 const cases=[
 ['kitne members hai',161],['active members kitne hai',107],['kis ki membership expire ho rahi hai',48],['expired members',6],
 ['Fees kiski pending hai?',9],['Who has no photo?',46],['किसकी फोटो नहीं है',46],['with photos',115],['pending dues',9],
 ['All annual members',63],['Monthly members',42],['फीस किसकी बाकी है',9],['log jinki photo missing hai',46],['aaj ki attendance',0],
 ['How many people are part of the gym?',161],['how many members are in gym',161],['plan breakdown',161],['no pending fees',152],['What is our member count?',161],['annual membership',63],['What are our priorities today?',0],['Which memberships are about to end?',48],['Which members have outstanding balances?',9],
 ['Who has not paid their fees?',9],['Show expiring memberships',48],['renewals due',48],['aaj ka collection',0],['monthly plan',42],['How many members are expiring soon?',48],
 ['Unpaid fees',9],['who needs renewal?',48],['bina photo wale members',46],['कितने मेंबर हैं',161],['kiski fees baaki hai',9],['How many members are acitve?',107]
 ];
 let wrong=0;for(const [q,n] of cases){
  const [len,kind]=await page.evaluate(q=>{aiState={};aiReply(q);return [aiState?.ids?.length||0,aiState?.intent||'unknown']},q);if(len!==n)wrong++;if(len!==n)console.log('misclassified',q,n,len,kind)
 }
 await page.setViewportSize({width:1366,height:840});
 const ask=async q=>{await page.fill('#aiComposer textarea',q);await page.press('#aiComposer textarea','Enter')};
 const click=async s=>page.locator(s).last().click();
 await click('.aiHints button:nth-child(2)');assert.equal(await page.evaluate(()=>aiState.ids.length),9);
 await click('[data-a=aiResults]');assert.equal(await page.locator('#results .person').count(),9);
 await click('[data-a=allMembers]');assert((await page.innerText('.photoCount')).includes('161 members'));
 await click('nav a[href="#fit"]');await ask('PF-0161');assert.equal(await page.evaluate(()=>aiState.ids[0]),'PF-0161');
 await ask('draft renewal reminder');await click('[data-a=aiSaveDraft]');assert.equal(await page.inputValue('#modal [name=member]'),'PF-0161');
 await click('#modal [data-a=close]');await click('[data-a=aiNew]');await ask('Expiring plans');await ask('inme se sirf monthly wale');
 assert(await page.evaluate(()=>aiState.ids.length&&aiState.ids.every(id=>status(member(id))==='Expiring'&&member(id).plan==='Monthly')));
 await click('[data-a=aiNew]');await ask('Gym summary');await ask('plan breakdown');await snap('aiplans');
 await ask('<img src=x onerror=alert(1)>');assert.equal(await page.locator('.aiQuestion img').count(),0);
 await click('[data-a=aiNew]');await ask('Draft a renewal reminder');await click('.aiChips [data-a=askAI]');
 console.log('native ready',await page.evaluate(()=>aiReady));
 await page.setViewportSize({width:390,height:844});await snap('aidraft390');
 await login('fit');await page.waitForSelector('#aiComposer');assert.equal(await page.locator('.aiQuestion').count(),0);
 console.log('errors',errors,'verified',cases.length,'questions',wrong,'exceptions');assert.equal(wrong,0);assert.deepEqual(errors,[]);

 assert.deepEqual(errors,[]);
 }finally{await b.close()}
})().catch(e=>{console.error(e.stack.slice(0,740));process.exitCode=1})
