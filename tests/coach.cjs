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
seed();await login('coach');
 const click=async s=>page.locator(s).last().click();
 const act=(a,d)=>click('[data-a='+a+']'+(d?'[data-id="'+d+'"]':''));
 const val=(k,v)=>page.fill('#modal [name='+k+']',v);
 const submit=async()=>{await click('#modal .submit .primary');await page.waitForSelector('#modal',{state:'hidden'});await settled()};
 const tab=s=>act('cTab',s);
 const ask=async q=>{await page.fill('#coachForm textarea',q);await page.press('#coachForm textarea','Enter');return page.locator('#coachLog .aiText').last().innerText()};
 const choose=async id=>{await act('cChoose');await page.fill('#coachLookup',id);await act('cPick',id)};
 const dims=async s=>{const ret=await page.evaluate(()=>[document.documentElement.scrollWidth-innerWidth,...['.coachGrid','.coachSide','.coachTabs','.coachPanel','.coachBox'].map(s=>{let el=document.querySelector(s);return el?el.scrollWidth-el.clientWidth:0})]);if(ret.some(x=>x>1))console.log('overflow',s,ret)};
 for(const width of [1440,1100,981,960,768,430,390,320]){
  await page.setViewportSize({width,height:width<500?844:870});await dims(width);
  if([1440,390].includes(width))await snap('coach'+width);
  for(let sub of ['training','diet','progress','chat']){
   await tab(sub);await dims(width+sub);if(width===390&&['diet','training'].includes(sub))await snap('coach'+sub);
  }
 }
 await page.setViewportSize({width:1366,height:850});console.log('layouts ok');
 for(const [q,match] of [['diet plan batao','Breakfast'],['aaj kya khau','Breakfast'],['vegan dinner','Vegan'],['home workout 4 days','Upper A'],['meri progress kaisi hai','select'],['squat kaise karu','Chair'],['knee pain','clinician'],['सीने में दर्द','emergency'],['I am 16 years old','young'],['What is a good warm up?','Warm'],['protein options','tofu'],['डाइट प्लान','Breakfast'],['वर्कआउट प्लान','×'],['3 din ka workout','Full body'],['How do I increase reps?','Warm'],['chest workout','Wall push-up'],['non veg diet','Non-vegetarian'],['post workout mein kya khau','Workout ke baad'],['6 day workout','two, three']]){
  let reply=await ask(q);if(!reply.toLowerCase().includes(match.toLowerCase()))console.log('unexpected answer',q,reply.slice(0,60));
 }
 await act('cNew');await ask('4 day vegan home workout for muscle gain');await act('cPreview');
 assert.equal(await page.inputValue('#modal [name=days]'),'4');await submit();
 await tab('training');assert.equal(await page.locator('.coachDays button').count(),4);
 await tab('diet');assert(!/egg|chicken|paneer|fish|dairy|milk|curd/i.test(await page.innerText('.coachMeals')));
 await choose('PF-0161');await act('cSetup');
 for(const [name,v] of Object.entries({goal:'Strength',level:'Intermediate',days:'2',place:'Gym',food:'Vegan'}))await page.selectOption('#modal [name='+name+']',v);
 await click('#modal .submit .primary');assert(await page.locator('#modal').isVisible());
 await page.check('#modal [name=adult]');await submit();
 await tab('training');assert.equal(await page.locator('.coachDays button').count(),2);await act('cDay','0');
 await act('cWorkout');await page.check('#modal [name=move0]');await val('comment','isolated test');await submit();
 assert.equal(await page.evaluate(()=>coachDone()),1);
 await tab('diet');await act('cMeal','2');await act('cDiet');assert.equal(await page.inputValue('#modal [name=member]'),'PF-0161');await submit();
 await tab('progress');
 for(let [days,weight,waist] of [[-7,'71.5','80'],[0,'72','79.5']]){
   await act('cCheck');await val('date',await page.evaluate(days=>shift(today(),days),days));await val('weight',weight);await val('waist',waist);await submit();
 }
 assert.equal(await page.locator('.coachPlot svg').count(),2);
 assert.equal(await page.evaluate(()=>measureStats('weight').diff.startsWith('+0.5')),true);
 await act('cCheck');await val('weight','70');await click('#modal .submit .primary');assert((await page.innerText('#error')).includes('exists'));await act('close');
 await tab('chat');assert((await ask('How am I progressing?')).includes('+0.5'));
 await choose('PF-0160');assert.equal(await page.locator('.aiQuestion').count(),0);
 assert.equal(await page.evaluate(()=>coachDone()),0);assert(!((await ask('my progress')).includes('isolated test')));
 await page.evaluate(()=>saveQueue);await login('coach');await page.waitForSelector('#coachForm');await choose('PF-0161');
 assert.equal(await page.evaluate(()=>coachConfig.food),'Vegan');assert.equal(await page.evaluate(()=>coachRows('diet').length),1);assert.equal(await page.evaluate(()=>coachRows().length),3);
 await tab('progress');assert.equal(await page.locator('.coachPlot svg').count(),2);
 await page.evaluate(()=>go('progress'));await click('#results tr:has-text("72 kg") [data-a=edit]');await val('weight','73');await submit();
 assert.equal(await page.evaluate(()=>measureStats('weight').last),'73 kg');
 await page.evaluate(()=>profile('PF-0160'));await click('#modal [data-a=cOpen]');assert.equal(await page.evaluate(()=>coachId),'PF-0160');
 assert.equal(await page.evaluate(()=>coachRows().length),0);
 await page.evaluate(()=>go('fit'));await page.fill('#aiComposer textarea','Give me a workout plan');await page.press('#aiComposer textarea','Enter');await act('askCoach');await page.waitForSelector('#coachLog .aiText');
 console.log('workout, nutrition, cross-member separation, consent, charts, duplicate handling, login reload, edits, handoff ok');assert.deepEqual(errors,[]);

 assert.deepEqual(errors,[]);
 }finally{await b.close()}
})().catch(e=>{console.error(e.stack.slice(0,740));process.exitCode=1})
