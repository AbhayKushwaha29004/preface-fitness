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
 const login=async p=>{
  p.on('pageerror',e=>errors.push(e.name));
  await p.goto(url+'#members');
  await p.fill('#email','owner@example.invalid');await p.fill('#pass','test-no-real-password');await p.click('#unlockBtn');
  await p.waitForSelector('.photoCount');
 };
 await login(page);
 const second=await context.newPage();second.setDefaultTimeout(6000);await login(second);
 await page.evaluate(async()=>{db.members.push({id:'PF-1',name:'Test',plan:'Monthly',date:'2025-01-01',expiry:'2027-01-01',fee:0,phone:''});putPhoto('PF-1','data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=');await finish('saved')});
 assert.equal(server.rev,1);assert.equal(server.records.members.length,1);assert(server.photos['PF-1']);
 await second.evaluate(async()=>{db.owner='Must not overwrite';await finish('saved')});
 await second.waitForSelector('#reloadCloud');assert.equal(server.records.owner,'Gym');
 await second.click('#reloadCloud');await second.waitForSelector('.photoCount');
 assert.equal(await second.evaluate(()=>db.members.length===1&&faces.size===1),true);
 await second.evaluate(async()=>{db.attendance.push({id:'att',member:'PF-1',date:'2026-01-01',time:'10:30'});await finish('Check-in saved')});
 assert.equal(server.records.attendance.length,1);
 await page.evaluate(()=>refreshCloud());
 assert.equal(await page.evaluate(()=>db.attendance.length),1);
 for(let id of await page.evaluate(()=>pages.map(p=>p[0])))await page.evaluate(id=>go(id),id);
 const publicPage=fs.readFileSync('docs/index.html','utf8');
 const photo=publicPage.split('--pic15:url(')[1].split(')')[0];
 server.records.staff=Array.from({length:5},(_,i)=>({id:'s'+i,name:'Test trainer '+i,phone:'5550000000',status:'Active',role:'Trainer',salary:i?9000:0,staffPhoto:photo,specialty:'Group Classes',date:'',access:'Not assigned',tier:'Silver',experience:6}));
 server.records.staffAccounts=[{name:'Test profile',email:'example@example.invalid',status:'Active'},{name:'Test trainer 4',email:'trainer@example.invalid',status:'Active',staffId:'s4'}];
 server.rev++;await page.evaluate(async()=>{await refreshCloud();go('staff')});
 const verifyRows=async n=>{
 await page.waitForSelector('td .staffName img');
 assert.equal(await page.locator('td .staffName img').count(),n);
 await page.waitForFunction(()=>Array.from(document.querySelectorAll('td .staffName img')).every(img=>img.naturalWidth>0));
 const bad=await page.locator('td .staffName').evaluateAll(els=>els.filter(e=>{
   const img=e.querySelector('img').getBoundingClientRect(),label=e.querySelector('span').getBoundingClientRect();
   const overlap=Array.from(e.closest('tr').querySelectorAll('.rowBtns button')).some(b=>{const r=b.getBoundingClientRect();return r.top<label.bottom&&r.bottom>label.top&&r.left<label.right&&r.right>label.left});
   return img.width<24||label.left<img.right||overlap||img.x<0||label.right>window.innerWidth;
 }).length);
 assert.equal(bad,0,'photo or label hidden at '+page.viewportSize().width);
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
 };
 for(const width of [1366,860,768,700,440,393,360,320]){
 await page.setViewportSize({width,height:860});await verifyRows(5);
 }
 await page.click('td .staffName[data-id=s4]');
 await page.waitForSelector('#memberPhoto img');await page.keyboard.press('Escape');
 await page.click('td [data-a=staffPortrait][data-id=s4]');
 await page.waitForSelector('#photoEditor #originalFace img');await page.click('#photoEditor [data-a=exitPhoto]');
 await page.selectOption('#photoFilter','no');assert.equal(await page.locator('td .staffName').count(),0);
 await page.selectOption('#photoFilter','yes');await verifyRows(5);
 await page.click('[data-a=layout][data-id=grid]');
 await page.waitForSelector('.teamCard');
 assert.equal(await page.locator('.teamCard').count(),5);
 await page.waitForFunction(()=>Array.from(document.querySelectorAll('.teamCard img')).every(el=>el.naturalWidth>0));
 assert.equal(await page.locator('.teamCard img').count(),5);
 for(const width of [1366,768,360]){
   await page.setViewportSize({width,height:860});
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth&&Array.from(document.querySelectorAll('.teamCard')).every(el=>el.scrollWidth<=el.clientWidth+1)));
 }
 await page.fill('#query','trainer@example.invalid');assert.equal(await page.locator('.teamCard').count(),1);
 await page.fill('#query','');await page.selectOption('#filter','Trainer');assert.equal(await page.locator('.teamCard').count(),5);
 await page.click('[data-a=edit][data-id=s4]');
 assert.equal(await page.inputValue('dialog [name=date]'),'');
 assert.equal(await page.inputValue('dialog [name=salary]'),'9000');
 assert.equal(await page.locator('#memberPhoto img').count(),1);
 assert.equal(await page.locator('#memberPhoto [data-a=takeDraft]').count(),1);
 await page.fill('dialog [name=specialty]','Test skill');await page.click('dialog .submit .primary');
 await page.waitForSelector('dialog[open]',{state:'hidden'});
 const rec=server.records.staff.find(x=>x.id==='s4');assert.equal(rec.specialty,'Test skill');assert.equal(rec.date,'');assert.equal(rec.staffPhoto===photo,true);
 await page.click('[data-a=salary][data-id=s4]');assert.equal(await page.inputValue('dialog [name=amount]'),'9000');await page.keyboard.press('Escape');
 await page.evaluate(()=>go('access'));
 assert.equal(await page.locator('.legacyTeam .teamCard').count(),2);
 assert.equal(await page.locator('.legacyTeam .teamCard img').count(),1);
 assert.equal(await page.locator('.legacyTeam .teamCard .avatar').count(),2);
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
 await verifyRows(5);
 await page.click('[data-a=accountPortrait]');await page.waitForSelector('#photoEditor');await page.click('#photoEditor [data-a=exitPhoto]');
 await page.evaluate(()=>{db.training.push({id:'t0',staff:'s1',name:'Test group',date:'2026-01-01',status:'Booked'});db.pt.push({id:'pt0',staff:'s2',member:'PF-1',date:'2026-01-01',status:'Booked'});go('training')});
 for(let id of ['training','pt']){
  await page.evaluate(p=>go(p),id);await verifyRows(1);
  await page.click('td [data-a=edit]');await page.waitForSelector('dialog [name=staff]');assert.equal(await page.locator('dialog .verifyFace img').count(),id==='pt'?2:1);await page.keyboard.press('Escape');
 }
 await page.evaluate(()=>go('members'));await page.waitForSelector('td .person img');
 assert.equal(server.records.expenses.length,0);
 console.log('Verified staff cards, photos, contacts, edit, dates, expense preview, linked access and mobile widths');
 failure=true;await page.evaluate(async()=>{db.owner='Unsynced';await finish('Saved')});await page.waitForSelector('#reloadCloud');
 assert.equal(server.records.owner,'Gym');
 for(const p of [page,second])assert.deepEqual(await p.evaluate(async()=>[localStorage.length,sessionStorage.length,(await indexedDB.databases()).length]),[0,0,0]);
 await page.reload();await page.waitForSelector('#ownerLogin');assert.equal(await page.locator('.photoCount').count(),0);
 assert.deepEqual(errors,[]);console.log('Mock backend checks passed: two sessions, version conflict, photos, attendance, 22 pages, offline fail closed, no persistent storage, requests',requests);
 }finally{await b.close()}
})().catch(e=>{console.error(e.stack.slice(0,480));process.exitCode=1})
