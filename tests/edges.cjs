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


 seed();server.records.members=server.records.members.slice(0,5);const ms=R().members;
 for(const [i,delta] of [-1,0,6,7,30].entries())Object.assign(ms[i],{date:'',expiry:day(delta),sourceStatus:['Active','Expired','Active','Expiring','Expiring'][i],fee:250});
 ms[4].date=day(2);
 await login('members');
 const findings=[];
 const expect=(a,b,n)=>{if(JSON.stringify(a)!==JSON.stringify(b))findings.push([n,a,b])};
 expect(await page.evaluate(()=>db.members.map(m=>status(m))),['Expired','Expiring','Expiring','Active','Upcoming'],'status by expiry');
 expect(await page.evaluate(()=>db.members.map(m=>active(m))),[false,true,true,true,false],'current plan selection');
 expect(await page.evaluate(()=>db.members.map(m=>expiring(m))),[false,true,true,false,false],'reminder window');
 await act('edit','PF-0001');await fields({plan:'Annual'});expect(await page.inputValue('#modal [name=fee]'),'250','opening dues retained');await cancel();
 await act('edit','PF-0003');await fields({date:day(-20)});expect(await page.inputValue('#modal [name=expiry]'),day(6),'editing missing joining date retains expiry');await cancel();
 await go('staff');let staff=await create('staff',{name:'QA',role:'Trainer'});await go('pt');
 let pt=await create('pt',{member:ms[0].id,staff,time:'09:45',expiry:day(2),status:'Cancelled'});
 await page.selectOption('#filter','Expiring');expect(await page.locator('#results tbody tr').count(),0,'cancelled PT excluded from notifications');
 await go('dashboard');expect(await page.evaluate(()=>metrics()[11][1]),0,'cancelled PT excluded from total');
 await go('members');await act('directoryFilter','Expiring');expect(await page.locator('#results tbody tr').count(),2,'expiring directory count');
 console.log('Edge case differences',JSON.stringify(findings));assert.equal(findings.length,0);
 assert.deepEqual(errors,[]);
 }finally{await b.close()}
})().catch(e=>{console.error(e.stack.slice(0,740));process.exitCode=1})
