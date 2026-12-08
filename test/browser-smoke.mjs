import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';

const url = 'http://127.0.0.1:4173/';
const server = spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port','4173','--strictPort'],{stdio:'inherit'});
let browser;
try {
  for(let i=0;i<100;i++){
    try { if((await fetch(url)).ok) break; } catch {}
    if(i===99) throw Error('Preview server unavailable');
    await new Promise(r=>setTimeout(r,200));
  }
  browser = await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const page = await browser.newPage({viewport:{width:1440,height:900}});
  const errors=[];
  page.on('pageerror', e=>errors.push(e.message));
  await page.goto(url);
  await page.locator('#btn-skip-boot').click({timeout:30000});
  assert.equal((await page.locator('#btn-landing-play').innerText()).trim(),'开始游戏');
  await page.locator('#btn-landing-play').click();
  await page.locator('#btn-skip-boot').click({timeout:30000});
  await page.locator('#btn-login').click();
  await page.locator('#operator-name-input').fill('测试调查员');
  await page.locator('#btn-operator-continue').click();
  await page.locator('#briefing-page-title').waitFor({state:'visible'});
  assert.match(await page.locator('#briefing-page-title').innerText(),/欢迎/);
  await page.locator('#btn-briefing-next').click();
  assert.match(await page.locator('#briefing-page-title').innerText(),/调查与证据/);
  await page.locator('#btn-briefing-skip').click();
  await page.locator('#btn-skip-boot').click({timeout:30000});
  await page.locator('#desktop-environment').waitFor({state:'visible'});
  const icon=page.locator('.desktop-icon[data-app-id="case-files"]');
  await icon.waitFor({state:'visible'});
  assert.match(await icon.innerText(),/案件资料/);
  await icon.dblclick();
  await page.getByText('案件资料库',{exact:true}).waitFor({state:'visible'});
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('offset_save_data')));
  assert.equal(saved.operator_name,'测试调查员');
  assert.equal(saved.currentCase,'case001');
  await page.reload();
  await page.locator('#btn-skip-boot').click({timeout:30000});
  await page.locator('#btn-landing-continue').waitFor({state:'visible'});
  assert.match(await page.locator('#landing-continue-caption').innerText(),/测试调查员/);
  assert.deepEqual(errors,[]);
  console.log('Browser acceptance passed: Chinese boot, onboarding, desktop, case files, save/resume');
} finally {
  await browser?.close();
  server.kill();
}
