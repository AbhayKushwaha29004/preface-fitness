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
 
 let mode=400,refresh=0;
 await page.route('https://*.supabase.co/**',async route=>{
  const req=route.request(),u=new URL(req.url());
  const reply=status=>route.fulfill({json:{},status,headers:{'access-control-allow-origin':'*'}});
  if(u.searchParams.get('grant_type')==='refresh_token')refresh++;
  if(mode==='offline')return route.abort('failed');
  if((u.pathname.includes('/token')&&[400,429].includes(mode))||(u.pathname.endsWith('pf_read')&&mode===403))return reply(mode);
  return route.fallback()
 });
 await page.goto(url+'#staff');assert.equal(await page.locator('#switchLogin').count(),0);
 await page.click('#unlockBtn');assert.equal(requests,0);
 for(const [err,tip] of [[400,'not accepted'],[429,'Too many'],[403,'Owner access'],['offline','Cloud unavailable']]){
 mode=err;await page.fill('#email','qa@example.invalid');await page.fill('#pass','test-password');await page.click('#unlockBtn');
 await page.waitForFunction(t=>document.querySelector('#accessNote').textContent.includes(t),tip);
 assert.equal(await page.inputValue('#pass'),'');assert.equal(await page.locator('.register').count(),0);
 }
 mode=null;await login('members');await page.evaluate(async()=>{session.until=0;await Promise.all([callDB('read',{known_rev:rev}),callDB('read',{known_rev:rev})])});assert.equal(refresh,1);
 mode=403;await page.evaluate(()=>{refreshCloud()});await page.waitForSelector('#ownerLogin');
 assert.equal(await page.locator('.register').count(),0);
 console.log('OK empty login, failed login, rate limit, denied owner, offline, refresh, lock after access lost');

 assert.deepEqual(errors,[]);
 }finally{await b.close()}
})().catch(e=>{console.error(e.stack.slice(0,740));process.exitCode=1})
