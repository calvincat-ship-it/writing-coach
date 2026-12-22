// 以 node 模擬 Google 服務，測試 backend/Code.gs 的作品牆（不連網、不呼叫 AI）。用法：node tests/gs_wall_test.js backend/Code.gs
const fs = require('fs'), vm = require('vm');
const props = { TEACHER_PIN: '1234' }, cache = {};
const ctx = {
  PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] || null, setProperty: (k, v) => { props[k] = v; } }) },
  LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
  CacheService: { getScriptCache: () => ({ get: k => cache[k] || null, put: (k, v) => { cache[k] = v; } }) },
  ContentService: { MimeType: { JSON: 'json' }, createTextOutput: t => ({ setMimeType: () => ({ text: t }) }) },
  SpreadsheetApp: { getActiveSpreadsheet: () => ({ getId: () => '1TestSheetId000', getSheetByName: () => null }) }, Utilities: {}, UrlFetchApp: {}, console,
};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(process.argv[2], 'utf8'), ctx);
ctx.listWorks_ = () => [
  { seat: '1', aid: 'm1', title: 'T', essayTitle: 'E1', essay: '第一段\n第二段', genre: '記敘文' },
  { seat: '2', aid: 'm1', title: 'T', essayTitle: 'E2', essay: '', genre: '記敘文' },
];
vm.runInContext('listWorks_ = this.listWorks_', ctx);
const post = body => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(body) } }).text);
const checks = [];
const ok = (name, cond, extra) => { checks.push([cond ? 'PASS' : 'FAIL', name, extra || '']); };
let r = post({ action: 'wall' }); ok('空的作品牆', r.ok && r.items.length === 0 && r.pub.length === 0);
r = post({ action: 't_wall', pin: '0000', key: '1|m1', on: true }); ok('密碼錯誤擋下', !r.ok && /密碼/.test(r.error), r.error);
r = post({ action: 't_wall', pin: '1234', key: '1|m1', on: true }); ok('放上作品牆', r.ok && r.pub.join() === '1|m1');
r = post({ action: 't_wall', pin: '1234', key: '2|m1', on: true }); ok('放第二篇', r.ok && r.pub.length === 2);
r = post({ action: 'wall' }); ok('沒有作文的作品不顯示', r.items.length === 1 && r.items[0].key === '1|m1' && r.items[0].essay === '第一段\n第二段');
ok('作品牆不含寫作歷程', r.items[0].state === undefined && r.items[0].helps === undefined);
r = post({ action: 'sticker', key: '1|m1', kind: 'heart' }); ok('送貼紙', r.ok && r.stickers.heart === 1);
r = post({ action: 'sticker', key: '1|m1', kind: 'heart' }); ok('貼紙累加', r.stickers.heart === 2);
r = post({ action: 'sticker', key: '1|m1', kind: 'bomb' }); ok('不明貼紙擋下', !r.ok, r.error);
r = post({ action: 'sticker', key: '9|m1', kind: 'like' }); ok('不在牆上的作品擋下', !r.ok, r.error);
r = post({ action: 'wall' }); ok('貼紙數回傳', r.items[0].stickers.heart === 2);
r = post({ action: 't_wall', pin: '1234', key: '1|m1', on: false }); ok('拿下作品', r.ok && r.pub.join() === '2|m1');
for (let i = 0; i < 205; i++) post({ action: 't_wall', pin: '1234', key: '1|m1', on: true }) && 0;
let blocked = 0; for (let i = 0; i < 205; i++) { const x = post({ action: 'sticker', key: '1|m1', kind: 'like' }); if (!x.ok && /太快/.test(x.error)) blocked++; }
ok('每分鐘超過 200 張貼紙會擋', blocked > 0, `擋下 ${blocked} 次`);
checks.forEach(c => console.log(c.join('  ')));
console.log(checks.every(c => c[0] === 'PASS') ? 'ALL PASS' : 'SOME FAIL');
