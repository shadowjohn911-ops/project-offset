import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { DataLoader } from '../src/core/DataLoader.js';
import { DEFAULT_BOOT_LINES, PRE_LANDING_BOOT_LINES } from '../src/core/BootSequenceManager.js';
import { isFirebaseConfigured } from '../src/core/firebase-config.js';

test('Chinese shell and runtime labels', async () => {
  const html = await readFile('index.html', 'utf8');
  assert.match(html, /lang="zh-CN"/);
  for (const label of ['开始游戏','调查员注册','任务简报','设置']) assert.ok(html.includes(label), label);
  assert.ok(DEFAULT_BOOT_LINES.some(l => l.text.includes('就绪')));
  assert.ok(PRE_LANDING_BOOT_LINES.some(l => l.text.includes('硬件自检')));
});
test('all ten case files are loadable and their solution/terminal contracts remain valid', async () => {
  const names = (await readdir('public/data/cases')).filter(n=>/^case\d{3}\.json$/.test(n)).sort();
  assert.equal(names.length,10);
  for (const [i,name] of names.entries()) {
    const data = JSON.parse(await readFile('public/data/cases/'+name,'utf8'));
    assert.equal(data.id,name.replace('.json',''));
    assert.ok(data.suspects.some(s=>s.id===data.solution.culpritId), name);
    assert.ok(data.solution.evidenceId || data.solution.evidenceIds?.length, name);
    if(i<9) assert.equal(data.solution.nextCase,names[i+1].replace('.json',''));
    const loader = new DataLoader();
    loader.currentCaseData = data;
    for (const puzzle of data.puzzles || []) {
      if (puzzle.triggerCommand) assert.equal(loader.checkTerminalCommand('  '+puzzle.triggerCommand.toUpperCase()+'  ')?.id,puzzle.id,name);
    }
  }
});
test('cloud config optional', () => {
  if(!process.env.VITE_FIREBASE_API_KEY && !process.env.VITE_FIREBASE_PROJECT_ID) assert.equal(isFirebaseConfigured(), false);
});
