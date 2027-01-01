const {chromium}=require('playwright-core');
const {pathToFileURL}=require('node:url'),assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.BROWSER_PATH||undefined,headless:true,args:['--disable-gpu','--no-first-run']});
 const errors=[];
 try{
 const page=await b.newPage({reducedMotion:'reduce'});page.setDefaultTimeout(5000);
 page.on('pageerror',e=>errors.push(e.name));
 await page.context().route(/^https?:/,r=>r.abort());
 for(const width of [360,1366]){
 await page.setViewportSize({width,height:780});
 await page.goto(pathToFileURL('docs/index.html').href+'?check='+width);
 assert.deepEqual(await page.evaluate(()=>Array.from(document.querySelectorAll('a[href^="#"]')).filter(a=>!document.querySelector(a.hash)).map(a=>a.hash)),[]);
 assert(await page.evaluate(()=>document.querySelectorAll('a[href^="tel:"]').length===2&&document.querySelector('a[href^="mailto:"]')&&document.querySelector('form').action===document.querySelector('a[href*="wa.me"]').href));
 if(width===360){await page.click('#menu');await page.keyboard.press('Escape');assert.equal(await page.getAttribute('#menu','aria-expanded'),'false')}
 const tiles=page.locator('.tile'),n=await tiles.count();assert(n>=4);
 for(let i=0;i<n;i++){
 const t=tiles.nth(i);await t.click();assert.equal(await page.getAttribute('#fullPhoto','aria-label'),await t.getAttribute('data-label'));
 await page.click('#photoNext');assert.equal(await page.getAttribute('#fullPhoto','aria-label'),await tiles.nth((i+1)%n).getAttribute('data-label'));
 await page.keyboard.press('ArrowLeft');await page.click('#photoPrev');await page.keyboard.press('ArrowRight');
 assert.equal(await page.getAttribute('#fullPhoto','aria-label'),await t.getAttribute('data-label'));await page.keyboard.press('Escape');
 }
 await page.click('.join');await page.fill('#name','   ');await page.click('#form .btn');assert(await page.isVisible('#enquiry'));
 await page.evaluate(()=>document.querySelector('#form').addEventListener('submit',e=>e.preventDefault(),{once:true}));
 await page.fill('#name','QA only');await page.click('#form .btn');assert((await page.inputValue('#draft')).includes('Could you share more details?'));
 console.log('Gallery, site links and form validation',width,n)
 }
 for(const [title,id] of Object.entries({'Dashboard':'dashboard','Members':'members','Attendance':'attendance','Coach AI':'coach','Preface AI':'fit','Staff':'staff'})){
 await page.goto(pathToFileURL('docs/dashboard.html').href+'#'+id);await page.waitForURL('**/dashboard.html#'+id);await page.waitForSelector('#ownerLogin');
 }
 console.log('All six dashboard routes resolve to the expected login screen.');
 assert.deepEqual(errors,[]);
 }finally{await b.close()}
})().catch(e=>{console.error(e.stack.slice(0,740));process.exitCode=1})
