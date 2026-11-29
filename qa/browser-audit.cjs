const {chromium}=require('playwright');
const fs=require('node:fs');
(async()=>{
 const browser=await chromium.launch({headless:true});
 const reports=[];
 const personas=['first-visit','keyboard-navigation','small-screen','large-text','returning-visitor'];
 for(const profile of [{name:'mobile',width:390,height:844},{name:'desktop',width:1440,height:900},{name:'tablet',width:768,height:1024}]){
 const context=await browser.newContext({viewport:{width:profile.width,height:profile.height},serviceWorkers:'block'});
 await context.route('**/*',r=>{const u=new URL(r.request().url());return u.hostname==='127.0.0.1'&&['GET','HEAD'].includes(r.request().method())?r.continue():r.abort()});
 const page=await context.newPage();const errors=[];const blocked=[];page.on('requestfailed',r=>{if(!r.url().startsWith('http://127.0.0.1:8765/'))blocked.push(new URL(r.url()).hostname)});
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/',{waitUntil:'domcontentloaded'});
 await page.evaluate(async()=>{await Promise.race([Promise.allSettled(document.getAnimations().filter(a=>a.effect?.getTiming().iterations!==Infinity).map(a=>a.finished)),new Promise(r=>setTimeout(r,2500))]);});
 await page.addScriptTag({path:require.resolve('axe-core/axe.min.js')});
 const axe=await page.evaluate(async()=>await axe.run());
 await page.screenshot({path:'audit-'+profile.name+'.png',fullPage:true,timeout:15000});
 reports.push({profile:profile.name,title:await page.title(),overflow:await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),errors,blockedHosts:[...new Set(blocked)],accessibility:axe.violations.map(v=>({id:v.id,impact:v.impact,count:v.nodes.length,targets:v.nodes.map(n=>({target:n.target,summary:n.failureSummary}))}))});
 for(const persona of personas){
 const p=await context.newPage(); await p.goto('http://127.0.0.1:8765/',{waitUntil:'domcontentloaded'});
 if(persona==='keyboard-navigation') await p.keyboard.press('Tab');
 if(persona==='large-text') await p.evaluate(()=>document.documentElement.style.fontSize='125%');
 if(persona==='small-screen') await p.setViewportSize({width:320,height:640});
 if(persona==='returning-visitor') await p.reload({waitUntil:'domcontentloaded'});
 reports.push({profile:profile.name,persona,title:await p.title(),overflow:await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),errors:[],accessibility:[],coverage:'viewport only; not a full customer journey'});await p.close();
 }
 await context.close();
 }
 await browser.close();fs.writeFileSync('audit-report.json',JSON.stringify(reports,null,2));console.log(JSON.stringify(reports,null,2));
 if(reports.some(r=>r.overflow||r.errors.length||r.accessibility.some(v=>v.impact==='critical'||v.impact==='serious')))process.exitCode=1;
})().catch(e=>{console.error(e);process.exit(1)});
