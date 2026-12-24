// With Playwright and Chrome installed: node scripts/regression.cjs [local preview URL]
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const url = process.argv[2] || 'http://127.0.0.1:8786/pbrmax-workshop-merged.html';
if (!['127.0.0.1','localhost'].includes(new URL(url).hostname)) throw Error('Local preview required');
const frame = p => p.frameLocator('#irise-prototype-frame');
const onPage = (p, field) => frame(p).locator('body').evaluate((el, code) => {
  const win = el.ownerDocument.defaultView;
  return win.PBRMAX_CREDITS.getState()[code];
},field);
const errors = [];
async function load(ctx, route) {
  const p = await ctx.newPage();
  p.on('pageerror', e => errors.push(e.message));
  await p.goto(url+'#'+route,{waitUntil:'domcontentloaded'});
  await p.waitForFunction(()=>document.querySelector('#irise-prototype-frame')?.contentWindow.PBRMAX_CHECKOUT);
  return p;
}
async function purchase(ctx) {
  const a=await load(ctx,'discover'), b=await load(ctx,'discover');
  for (const p of [a,b]) {
    const f=frame(p);
    await f.locator('.c-price').filter({hasText:/^\d+ 积分/}).first().click();
    await f.locator('#dv-buy-btn').click();
    await f.locator('#pco-pay-now').waitFor();
  }
  const balance=await onPage(a,'balance');
  const cost=Number((await frame(a).locator('#pco-pay-now').innerText()).match(/\d+/)[0]);
  await frame(a).locator('#pco-pay-now').click();
  await frame(a).locator('#pco-pay-now').waitFor({state:'hidden'});
  if(await frame(b).locator('#pco-pay-now').isVisible())
    await frame(b).locator('#pco-pay-now').evaluate(btn=>btn.click());
  await b.waitForTimeout(350);
  assert.equal(await onPage(b,'balance'),balance-cost,'Duplicate payment');
  await a.bringToFront();
  await a.locator('#rail-cr-pill').click();
  const points=a.frameLocator('#pq-frame');
  await points.locator('#tab-ledger').click();
  await points.locator('#ledger-tbody tr').first().getByText((balance-cost).toLocaleString('en-US'),{exact:true}).waitFor();
  await points.locator('#tab-ledger').press('Escape');
  await a.locator('#pq-modal-ov').waitFor({state:'hidden'});
  await a.close();await b.close();
}
async function studio(ctx) {
  const p=await load(ctx,'atlas'), f=frame(p);
  async function toggle(){
    const before=await onPage(p,'accountType');
    await p.locator('#user-menu-btn').click();
    await p.locator('#rail-acct-toggle').click();
    await p.waitForFunction(old=>document.querySelector('#irise-prototype-frame').contentWindow.PBRMAX_CREDITS?.getState().accountType!==old,before);
    await p.waitForTimeout(450);
  }
  async function create(){
    await f.locator('#hero-in').fill('门');await f.locator('#hero-in').press('Enter');
    await p.waitForTimeout(1100);
    await f.locator('#related-create').click();
    assert.equal(await f.locator('.s-start-input').inputValue(),'门');
    await f.locator('.s-generate').click();
    await f.locator('.s-view img[alt*="院门"]').waitFor();
    assert.equal(await f.locator('.s-sub-wrap.open').count(),0);
    await f.locator('[data-do=new]').click();
    await f.locator('.s-start-input').fill('月光下的星际花瓶');
    await f.locator('.s-start-input').press('Enter');
    await f.locator('.s-view img[alt*="星际花瓶"]').waitFor();
    assert.equal(await f.locator('.s-sub-wrap.open').count(),0);
    await f.locator('[data-do=new]').click();
    await f.locator('.s-plus-btn').click();
    await f.locator('.s-plus-item[data-do="pick:0"]').click();
    await f.locator('[data-do="shape:landmark-gate"]').waitFor();
    await f.locator('[data-do=close][aria-label="关闭图库"]').click();
    await f.locator('.s-start-input').fill('松石绿朱漆院门');
    await f.locator('.s-generate').click();
  }
  await toggle();await create();
  await f.locator('#studio [data-do=save]').click();
  await f.locator('#studio.open').waitFor({state:'hidden'});
  const mine=()=>f.locator('body').evaluate(el=>el.ownerDocument.defaultView.PBRMAX_STORE.list({owner:'me'}).filter(x=>x.title.includes('松石绿')));
  assert.equal((await mine()).length,1);
  await toggle();assert.equal((await mine()).length,0,'Private draft visible across spaces');
  await p.reload({waitUntil:'domcontentloaded'});await create();
  await f.locator('#studio [data-do=send]').click();
  await p.waitForURL('**#generate');
  await p.waitForFunction(()=>document.querySelector('#irise-prototype-frame').contentWindow.__PBRMAX_ACTIVE_ASSET_ID);
  const items=await mine();
  assert.equal(items.length,1);assert.equal(items[0].isPublic,false);
  assert.equal(await f.locator('body').evaluate(el=>el.ownerDocument.defaultView.__PBRMAX_ACTIVE_ASSET_ID),items[0].id);
  await p.goBack();await p.waitForURL('**#atlas');await f.locator('#hero-in').waitFor();
}
async function license(ctx){
  const p=await load(ctx,'discover'),f=frame(p),points=p.frameLocator('#pq-frame');
  await p.locator('#rail-cr-pill').click();
  await points.locator('#tab-ledger').click();
  await points.locator('#tab-ledger').press('Escape');
  await f.locator('.c-price').filter({hasText:/^\d+ 积分/}).first().click();
  await f.locator('#dv-lic-trigger').click();
  await f.locator('[data-lic=enterprise]').click();
  assert.equal(await onPage(p,'accountType'),'personal');
  await f.locator('#dv-switch-space').click();
  await f.locator('#dv-buy-btn').waitFor();
  assert.equal(await onPage(p,'accountType'),'enterprise');
  const before=await onPage(p,'balance');
  await f.locator('#dv-buy-btn').click();
  await f.locator('#pco-pay-now').click();
  await f.locator('#pco-pay-now').waitFor({state:'hidden'});
  assert.ok(await onPage(p,'balance')<before);
  const [download]=await Promise.all([p.waitForEvent('download'),f.locator('#dv-buy-btn').click()]);
  const config=JSON.parse(require('node:fs').readFileSync(await download.path(),'utf8'));
  assert.equal(config.kind,'export-settings');assert.ok(config.assets[0].id);
  const cert=await f.locator('body').evaluate(el=>{
    const api=el.ownerDocument.defaultView.PBRMAX_CHECKOUT;
    const id=api.getCertificates()[0].id;
    api.updateCertificateProject(id,'测试项目');
    return api.getOwnedItems().find(x=>x.certId===id).projectName;
  });
  assert.equal(cert,'测试项目');
}
async function credits(ctx){
  const p=await load(ctx,'discover'),f=frame(p),points=p.frameLocator('#pq-frame');
  await f.locator('body').evaluate(el=>{
    const api=el.ownerDocument.defaultView.PBRMAX_CREDITS;
    api.spend(api.getState().balance,'模拟消费');
  });
  await f.locator('.c-price').filter({hasText:/^\d+ 积分/}).first().click();
  await f.locator('#dv-buy-btn').click();
  await f.locator('#pco-go-topup').click();
  await p.locator('#pq-modal-ov').waitFor();
  await points.locator('#custom-in').fill('100');
  assert.equal(await points.locator('#hd-bal').textContent(),'0');
  p.once('dialog',dialog=>dialog.accept());
  await points.locator('#custom-buy-btn').click();
  await p.locator('#pq-modal-ov').waitFor({state:'hidden'});
  await f.locator('#pco-pay-now').waitFor();
  assert.equal(await onPage(p,'balance'),105);
  await p.locator('#rail-cr-pill').click();
  await points.locator('#tab-ledger').click();
  await points.locator('#ledger-tbody tr').first().locator('[data-inv]').click();
  assert.equal((await onPage(p,'ledger'))[0].invoiced,true);
}
async function language(ctx){
  const p=await load(ctx,'atlas');
  for(const lang of ['ja','en','zh']){
    await p.locator('#language-trigger').click();
    await p.locator('[data-locale='+lang+']').click();
    await p.locator('#rail-cr-pill').click();
    const pq=p.frameLocator('#pq-frame');
    await pq.locator('#tab-ledger').filter({hasText:{ja:'履歴・領収書',en:'History & Invoices',zh:'积分明细与开票'}[lang]}).waitFor();
    assert.equal(await pq.locator('#custom-curr').textContent(),'¥');
    await pq.locator('#tab-ledger').press('Escape');
    await p.locator('#pq-modal-ov').waitFor({state:'hidden'});
  }
}
async function routes(ctx){
  const p=await load(ctx,'home');
  for (const name of ['atlas','discover','generate','dashboard','creator_studio','creator_program','mcp','home']){
    await p.evaluate(id=>location.hash=id,name);
    await p.waitForFunction(id=>document.querySelector('#irise-prototype-frame').contentWindow.__IRISE_EXPORT_CURRENT_PAGE__===id &&
      history.state?.page===id && document.querySelector('#irise-prototype-frame').contentWindow.PBRMAX_CHECKOUT,name);
    await p.waitForFunction(()=>document.querySelector('#irise-prototype-frame').contentDocument?.body?.innerText.trim().length>5);
  }
}

(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try{
    for(const test of [routes,language,license,credits,purchase,studio]){
      const ctx=await browser.newContext({viewport:{width:1440,height:900}});
      ctx.setDefaultTimeout(12000);
      try{await test(ctx);console.log(test.name,'passed')}finally{await ctx.close()}
    }
    assert.deepEqual(errors,[]);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
