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
seed();await login('members');
 const ids=await page.evaluate(()=>pages.map(p=>p[0]));
 const issues=[];
 for(const width of [320,390,768,1024,1440]){
  await page.setViewportSize({width,height:830});
  for(const id of ids){
   await page.evaluate(id=>go(id),id);
   const delta=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);if(delta>1)issues.push([width,id,delta]);
   assert(await page.isVisible('main h1'));
  }
 }
 console.log('All pages at 5 widths. Document overflow:',issues);
 assert.deepEqual(issues,[]);
 await page.setViewportSize({width:390,height:844});
 for(const p of ['dashboard','members','staff','attendance','payments','coach','settings']){
 await page.click('header [data-a=menu]');await page.click('nav a[href="#'+p+'"]');assert.equal(await page.evaluate(()=>page),p);
 if(p==='members'){await page.click('[data-a=more]');assert.equal(await page.locator('#results .person').count(),50);await page.click('[data-a=directoryFilter][data-id=Expiring]');assert.equal(await page.locator('#results .person').count(),25)}
 }
 console.log('Mobile navigation and pagination OK');

 assert.deepEqual(errors,[]);
 }finally{await b.close()}
})().catch(e=>{console.error(e.stack.slice(0,740));process.exitCode=1})
