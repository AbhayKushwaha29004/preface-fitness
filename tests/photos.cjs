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
 const action=(name,id)=>page.locator('[data-a="'+name+'"]'+(id?'[data-id="'+id+'"]':'')).first().click();
 const submit=async()=>{await page.locator('dialog .submit .primary').click();await settled()};
 const val=(k,v)=>page.fill('dialog [name='+k+']',v);
 const nav=async id=>{if(page.viewportSize().width<981)await page.locator('header [data-a=menu]').click(); await page.locator('nav a[href="#'+id+'"]').click()};

 await page.addInitScript(()=>{
  window.tracks=[];
  Object.defineProperty(navigator,'mediaDevices',{value:{getUserMedia:async options=>{
   if(options.audio!==false||!options.video)throw Error('wrong constraints');
   if(window.block)throw new DOMException('Denied','NotAllowedError');
   let cv=document.createElement('canvas');cv.width=720;cv.height=560;
   let ctx=cv.getContext('2d');
   ctx.fillStyle='#333';ctx.fillRect(0,0,720,560);
   ctx.fillStyle='#fc3';ctx.fillRect(0,65,360,430);
   ctx.fillStyle='white';ctx.beginPath();ctx.arc(360,280,190,0,Math.PI*2);ctx.fill();
   let stream=cv.captureStream(10);
   window.tracks.push(...stream.getTracks());
   setTimeout(()=>ctx.fillRect(190,190,100,100),100);
   if(window.delay)await new Promise(r=>setTimeout(r,400));
   return stream;
  }}});
 });
 page.on('pageerror',e=>console.error(e));
 const a=async name=>page.locator('#photoEditor [data-a='+name+']:visible').first().click();
 const noCamera=async()=>assert(await page.evaluate(()=>tracks.every(t=>t.readyState==='ended')));
 const snap=async()=>{await page.waitForFunction(()=>document.querySelector('video')?.readyState>=2);await a('snap');await noCamera();await page.waitForSelector('#photoEditor canvas:visible')};
 const browse=async trigger=>{
   const [file]=await Promise.all([page.waitForEvent('filechooser'),trigger()]);
   await file.setFiles({name:'qa.png',mimeType:'image/png',buffer:await page.screenshot()});await page.waitForSelector('#photoEditor canvas:visible');
 };
 const closeEditor=async()=>page.waitForSelector('#photoEditor',{state:'detached'});
 const profileAction=async name=>page.locator('#modal [data-a='+name+']').first().click();
 seed();await login('members');await action('layout','grid');
 await page.setViewportSize({width:390,height:844});
 await page.selectOption('#photoFilter','no');assert.equal(await page.locator('.memberGrid img.portrait').count(),0);
 await page.selectOption('#photoFilter','yes');assert.equal(await page.locator('.memberGrid img.portrait').count(),25);
 await page.selectOption('#photoFilter','');await page.fill('#query','PF-0161');await action('portrait','PF-0161');
 await page.setInputFiles('#filePhoto',{name:'broken.jpg',mimeType:'image/jpeg',buffer:Buffer.from('oops')});
 await page.waitForFunction(()=>document.querySelector('#photoError').textContent.includes('Unable'));
 await browse(()=>a('upload'));await a('rotate');await page.locator('.zoom input').press('ArrowRight');await page.locator('canvas').press('ArrowLeft');await shot('crop');
 await a('saveFace');await closeEditor();await page.waitForSelector('.memberGrid img.portrait');
 await login('members');await page.fill('#query','PF-0161');await page.waitForSelector('#results img.portrait');
 await action('profile','PF-0161');await shot('profile390');await profileAction('portrait');
 await a('removeFace');await a('saveFace');await closeEditor();
 assert.equal(await page.locator('.identity .portrait').count(),0);
 await action('close');await login('members');assert(!server.photos['PF-0161']);
 console.log('filter, grid, upload, rotation, zoom, reload, profile photo deletion passed');
 await action('layout','list');await action('new','members');await val('name','Demo Camera');
 await action('takeDraft');await snap();await a('camera');await snap();await shot('snap');
 await a('saveFace');await closeEditor();assert.equal(await page.inputValue('#modal [name=name]'),'Demo Camera');await submit();
 await page.fill('#query','Demo Camera');await page.waitForSelector('#results img.portrait');
 const src=await page.locator('#results img.portrait').getAttribute('src');
 assert(src.startsWith('data:image/webp'));assert.equal(await page.evaluate(()=>document.querySelector('#results img.portrait').naturalWidth),512);
 await login('members');await page.fill('#query','Demo Camera');await page.waitForSelector('#results img.portrait');
 await action('edit');await action('clearDraft');await action('close');assert.equal(await page.locator('#results img.portrait').getAttribute('src'),src);
 await action('edit');await browse(()=>action('uploadDraft'));await a('saveFace');await closeEditor();await submit();
 await page.waitForSelector('#modal',{state:'hidden'});
 assert.notEqual(await page.locator('#results img.portrait').getAttribute('src'),src);
 console.log('camera capture, retake, new member save, edit cancel and replace passed');
 await action('portrait');await page.evaluate(()=>window.block=true);await a('camera');
 assert((await page.innerText('#photoError')).includes('blocked'));
 await page.evaluate(()=>window.block=false);await a('camera');await page.waitForFunction(()=>document.querySelector('video').readyState>=2);
 await a('flip');await page.waitForFunction(()=>document.querySelector('video').readyState>=2);
 await page.keyboard.press('Escape');await closeEditor();await noCamera();
 await action('portrait');await page.evaluate(()=>window.delay=true);await a('camera');await a('exitPhoto');await page.waitForTimeout(550);await noCamera();
 console.log('permission denied, switch, cancel, late stream cleanup passed');
 await action('search');await page.fill('#find','Demo Camera');await page.waitForSelector('.found .person img');await page.locator('.found .person').click();await profileAction('checkin');await page.waitForSelector('.verifyFace img');await shot('verify');await submit();await nav('attendance');await page.fill('#query','Demo Camera');await page.waitForSelector('#results .person img:visible');
 await nav('members');await page.fill('#query','Demo Camera');await action('portrait');await a('removeFace');await a('saveFace');await closeEditor();
 await login('members');await page.fill('#query','Demo Camera');await page.waitForTimeout(150);
 assert.equal(await page.locator('#results img.portrait').count(),0);
 console.log('search, attendance, delete passed');
 for(let width of [320,360,390,768,800,1024,1280]){
  await page.setViewportSize({width,height:780});await page.fill('#query','');
  await page.fill('#query','PF-0161');await action('portrait','PF-0161');
  console.log(width,await page.evaluate(()=>[document.documentElement.scrollWidth-innerWidth,...['#photoEditor','.directory','.directory .tableWrap'].map(s=>{const n=document.querySelector(s);return n.scrollWidth-n.clientWidth})]));
  await a('exitPhoto');await action('edit','PF-0161');if(width===320)await shot('edit320');
  assert(await page.evaluate(()=>document.querySelector('#modal').scrollWidth<=document.querySelector('#modal').clientWidth+1));
  await action('close');
 }
 assert.deepEqual(errors,[]);
 console.log('photo checks completed');

 assert.deepEqual(errors,[]);
 }finally{await b.close()}
})().catch(e=>{console.error(e.stack.slice(0,740));process.exitCode=1})
