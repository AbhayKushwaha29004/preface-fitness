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
seed();await login('attendance');
 const action=async(name,id)=>page.locator('[data-a="'+name+'"]'+(id?'[data-id="'+id+'"]':'')).first().click();
 const loadLog=(name,text)=>page.setInputFiles('#gateInput',{name,mimeType:'text/plain',buffer:Buffer.from(text)});
 const lines='1234\t2026-05-05 18:30:10\t1\t0\t1\t0\n1234\t2026-05-05 09:21:32\t1\t0\t1\t0\n2222\t2026-05-06 12:05:13\t1\t0\t1\t0\n1234\t2026-05-06 10:22:50\t1\t0\t1\t0\n1234\t2026-02-31 01:00:00\t1\t0\t1\t0';
 const getPreview=async()=>page.evaluate(()=>{let a=gatePreview(gateBatch);return [a.items.length,a.duplicate,a.unmatched,a.skipped]});
 const select=async(code,member)=>{await action('gatePair',code);await page.fill('#gatePickSearch',member);await page.locator('#modal .submit .primary').click()};
 const check=async w=>{await page.setViewportSize({width:w,height:860});const result=await page.evaluate(()=>[document.documentElement.scrollWidth-innerWidth,...[...document.querySelectorAll('.gateCard,.gateLine,.gateReview,.gatePair,.gateTools')].map(el=>el.scrollWidth-el.clientWidth)]);if(result.some(v=>v>1))console.log(w,result)};
 for(const w of [1366,1050,850,390,320]){
  await check(w);if(w===1366||w===390)await shot('att'+w);
 }
 await loadLog('users.dat', 'data\0here');await page.waitForSelector('#gateIssue:not(:empty)');
 await loadLog('attlog.dat',lines);await page.waitForSelector('#gateAgree');
 assert.deepEqual(await getPreview(),[0,0,4,1]);
 for(const w of [320,390,760,1366])await check(w);
 await select('1234','PF-0161');assert.deepEqual(await getPreview(),[2,1,1,1]);
 await select('2222','PF-0161');assert((await page.innerText('#error')).includes('already'));await action('close');
 assert(await page.locator('[data-a=gateCommit]').isDisabled());
 await page.fill('#gateStart','2026-05-06');await page.dispatchEvent('#gateStart','change');assert.deepEqual(await getPreview(),[1,0,1,3]);
 await action('gateCancel');assert.equal(await page.evaluate(()=>gateLinks().size),0);
 await loadLog('attlog.dat',lines);await page.waitForSelector('#gateAgree');await select('1234','PF-0161');
 await page.check('#gateAgree');await action('gateCommit');await page.waitForSelector('#gateAgree',{state:'detached'});await settled();
 assert.deepEqual(await page.evaluate(()=>[db.attendance.length,db.attendance[0].time,gateLinks().size]),[2,'09:21',1]);
 await login('attendance');await page.waitForSelector('.gateCard');await loadLog('attlog.dat',lines);await page.waitForSelector('#gateAgree');
 assert.deepEqual(await getPreview(),[0,3,1,1]);await action('gateCancel');
 await loadLog('logs.csv','"User ID","Date","Time","Direction"\n1234,07/05/2026,09:41 AM,IN\n1234,08/05/2026,08:23 PM,OUT\n1234,09/05/2026,11:12 PM,IN\n1234,10/05/2035,09:44 PM,IN');
 await page.waitForSelector('#gateAgree');assert.deepEqual(await getPreview(),[2,0,0,2]);
 await page.check('#gateAgree');await action('gateCommit');await page.waitForSelector('#gateAgree',{state:'detached'});await settled();
 await page.selectOption('#filter','K45 Pro');assert.equal(await page.locator('#results .person').count(),4);
 await page.selectOption('#filter','Manual');assert.equal(await page.locator('#results .person').count(),0);
 await action('gateLinks');await action('gateEdit','1234');await action('gateUnlink');await page.waitForSelector('#modal',{state:'hidden'});
 assert.equal(await page.evaluate(()=>gateLinks().size),0);
 console.log('passed import, skip, link, cancel, deduplication, dates, filters, refresh and unlink',errors);assert.deepEqual(errors,[]);

 assert.deepEqual(errors,[]);
 }finally{await b.close()}
})().catch(e=>{console.error(e.stack.slice(0,740));process.exitCode=1})
