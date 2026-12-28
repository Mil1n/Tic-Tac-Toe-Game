const assert = require('node:assert/strict');
const fs=require('node:fs/promises');
const { chromium }=require('playwright');
const base=process.env.NEOTAC_URL||'http://127.0.0.1:4183/';
const seed={lang:'en',xp:37,opponent:'human',sound:false,motion:false,history:[]};
async function run(){
 const browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
 for(const width of [1366,390,320]){
  const context=await browser.newContext({viewport:{width,height:width===320?740:900},acceptDownloads:true});
  await context.addInitScript(s=>{if(!localStorage.getItem('neotac-v2'))localStorage.setItem('neotac-v2',JSON.stringify(s));},seed);
  const page=await context.newPage();const errors=[];page.on('pageerror',err=>errors.push(err.message));
  await page.goto(base);await page.locator('#board .cell').first().waitFor();
  await page.locator('#board .cell').nth(7).click();const before=await page.locator('#board').innerHTML();
  const old=await page.evaluate(()=>localStorage.getItem('neotac-v2'));
  await page.locator('nav [data-act="grand"]').click();await page.locator('#ga-tab-campaign').waitFor();
  assert.equal(await page.locator('.ga-campaign-level').count(),10);
  await page.locator('.ga-campaign-level').first().click();await page.locator('.ga-campaign-board .ga-cell').nth(2).click();
  await page.getByText('Challenge cleared!',{exact:false}).waitFor();assert((await page.locator('.ga-campaign-level').nth(1).isEnabled()));
  await page.locator('#ga-tab-replays').click();await page.getByText('Pinned: 1/60',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Watch',exact:true}).first().click();await page.getByRole('button',{name:'Next →',exact:true}).click();
  const download=page.waitForEvent('download');await page.getByRole('button',{name:'Export entire archive',exact:true}).click();const exported=await download;const path=await exported.path();const archive=JSON.parse(await fs.readFile(path,'utf8'));assert.equal(archive.records.length,1);assert(!JSON.stringify(archive).includes('player'));
  await page.locator('#ga-content input[type=file]').setInputFiles(path);await page.getByText('Duplicates: 1',{exact:false}).waitFor();assert(await page.getByRole('button',{name:'Confirm import'}).isDisabled());
  await page.locator('#ga-tab-tournament').click();await page.locator('.ga-form textarea').fill('Alex\nSam');await page.getByRole('button',{name:'Create tournament'}).click();
  for(const i of [0,1,4,2,8])await page.locator('.ga-tournament-board .ga-cell').nth(i).click();
  await page.getByText('Champion:',{exact:false}).waitFor();await page.getByRole('button',{name:'Save replay',exact:true}).click();await page.getByText('Replay saved.',{exact:true}).waitFor();
  await page.locator('#ga-tab-workshop').click();const share=await page.getByLabel('Puzzle link').inputValue();assert(share.includes('#grand-puzzle=g1.'));
  await page.getByRole('button',{name:'Save to library',exact:true}).click();await page.locator('#ga-content').getByRole('button',{name:'Solve',exact:true}).click();await page.locator('.ga-workshop-cell').nth(2).click();await page.getByText('Result: X',{exact:false}).waitFor();
  await page.locator('#ga-tab-bots').click();const bot=page.locator('.ga-bots');await bot.getByLabel('Matches',{exact:true}).selectOption('1');await bot.getByLabel('Speed',{exact:true}).selectOption('100');
  await bot.getByRole('button',{name:'⏭ Step',exact:true}).click();assert.equal(await page.locator('.ga-bot-grid .ga-x').count(),1);
  await bot.getByRole('button',{name:'▶ Play',exact:true}).click();await page.getByText('Series complete',{exact:false}).waitFor({timeout:15000});
  assert.equal(await page.locator('.ga-bot-results li').count(),1);
  await bot.getByRole('button',{name:'Save replay',exact:true}).click();
  await page.locator('#ga-tab-replays').click();await page.getByText(/Pinned: [23]\/60/).waitFor();
  assert.equal(await page.evaluate(()=>localStorage.getItem('neotac-v2')),old);
  const over=await page.evaluate(()=>{const d=document.querySelector('dialog');const body=d.querySelector('.modal-body');return {page:document.documentElement.scrollWidth>innerWidth+1,dialog:body.scrollWidth>body.clientWidth+2}});
  assert(!over.page&&!over.dialog,JSON.stringify(over));
  await page.locator('dialog [data-act=close]').click();assert.equal(await page.locator('#board').innerHTML(),before);
  await page.goto(share);await page.reload();await page.locator('#ga-tab-workshop[aria-selected=true]').waitFor();assert.equal(await page.getByLabel('Puzzle code').inputValue(),'g1.xx_oo____.w');
  await page.evaluate(async()=>{await navigator.serviceWorker.ready});await page.reload();await page.locator('#ga-tab-workshop').waitFor();
  await context.setOffline(true);await page.reload();await page.locator('#ga-tab-workshop').waitFor();
  await page.locator('#ga-tab-campaign').click();assert.equal(await page.locator('.ga-campaign-level').count(),10);
  assert.deepEqual(errors,[]);console.log(width+'px: campaign, tournament, replay import/export, workshop link, bot series, old match/XP, offline pass');
  await context.close();
 }
 }finally{await browser.close();}
}
run().catch(e=>{console.error(e);process.exit(1)});
