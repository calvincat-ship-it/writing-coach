// 以 node 模擬 Google 服務與試算表，測試 backend/Code.gs 的老師審核與班級設定（不連網、不呼叫 AI）。
// 用法：node tests/gs_review_test.js backend/Code.gs
const fs = require('fs'), vm = require('vm');
const props = { TEACHER_PIN: '1234' }, cache = {}, sheets = {};
function makeSheet(name) {
  const rows = [];
  const sh = {
    rows, getName: () => name, getLastRow: () => rows.length, appendRow: r => rows.push(r.slice()), setFrozenRows() {},
    getRange: (r, c, nr, nc) => ({
      getValues: () => rows.slice(r - 1, r - 1 + nr).map(x => { const y = x.slice(c - 1, c - 1 + nc); while (y.length < nc) y.push(''); return y; }),
      setValues: v => v.forEach((x, i) => { rows[r - 1 + i] = x.slice(); }), setFontWeight() { return this; },
    }),
  };
  return sh;
}
const ss = { getSheetByName: n => sheets[n] || null, insertSheet: n => (sheets[n] = makeSheet(n)), getUrl: () => 'https://example.invalid/sheet', getId: () => '1TestSheetId000' };
const ctx = {
  PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] || null, setProperty: (k, v) => { props[k] = v; } }) },
  LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
  CacheService: { getScriptCache: () => ({ get: k => cache[k] || null, put: (k, v) => { cache[k] = v; } }) },
  ContentService: { MimeType: { JSON: 'json' }, createTextOutput: t => ({ setMimeType: () => ({ text: t }) }) },
  SpreadsheetApp: { getActiveSpreadsheet: () => ss },
  Utilities: { formatDate: (d) => `${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}` },
  UrlFetchApp: {}, console,
};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(process.argv[2], 'utf8'), ctx);
const post = body => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(body) } }).text);
const checks = [];
const ok = (name, cond, extra) => checks.push([cond ? 'PASS' : 'FAIL', name, extra || '']);

let r = post({ action: 'config' }); ok('預設開啟老師審核與 AI 小教練', r.ok && r.config.gate === true && r.config.aiCoach === true);
r = post({ action: 't_setconfig', pin: '1234', config: { className: '四年忠班', band: 'mid', seats: 28, assignments: [], gate: false, aiCoach: false } });
ok('設定可以關閉審核與 AI', r.ok && r.config.gate === false && r.config.aiCoach === false);
r = post({ action: 't_setconfig', pin: '1234', config: { className: '四年忠班', band: 'mid', seats: 28, assignments: [] } });
ok('沒帶欄位時維持開啟', r.config.gate === true && r.config.aiCoach === true);
r = post({ action: 'status', seat: '12', aid: 'm1' }); ok('還沒審核時是空的', r.ok && JSON.stringify(r.reviews) === '{}');
r = post({ action: 't_review', pin: '0000', seat: '12', aid: 'm1', stage: 1, decision: 'ok', score: 5 }); ok('密碼錯誤擋下', !r.ok && /密碼/.test(r.error), r.error);
r = post({ action: 't_review', pin: '1234', seat: '12', aid: 'm1', stage: 1, decision: 'redo', score: 3, comment: '再想想題目要你寫什麼', round: 1 });
ok('請再修改', r.ok && r.list.length === 1 && r.list[0].decision === 'redo' && r.list[0].score === 3 && r.list[0].round === 1);
r = post({ action: 't_review', pin: '1234', seat: '12', aid: 'm1', stage: 1, decision: 'ok', score: 9, comment: '想得很清楚', round: 2 });
ok('同意，分數限制在 5 顆星內', r.ok && r.list.length === 2 && r.list[1].decision === 'ok' && r.list[1].score === 5 && r.list[1].round === 2);
r = post({ action: 't_review', pin: '1234', seat: '12', aid: 'm1', stage: 7, decision: 'ok' }); ok('環節錯誤擋下', !r.ok, r.error);
r = post({ action: 'status', seat: '12', aid: 'm1' }); ok('學生讀回自己的審核', r.ok && r.reviews[1].length === 2 && r.reviews[1][1].comment === '想得很清楚');
r = post({ action: 'status', seat: '3', aid: 'm1' }); ok('只回傳該座號的審核', JSON.stringify(r.reviews) === '{}');
r = post({ action: 't_reviews', pin: '1234' }); ok('老師讀全部審核', r.ok && r.reviews['12|m1'][1].length === 2);
ok('試算表有「老師審核」工作表與表頭', !!sheets['老師審核'] && sheets['老師審核'].rows[0][3] === '環節' && /^1 題目分析$/.test(sheets['老師審核'].rows[1][3]));
r = post({ action: 't_review', pin: '1234', seat: '12', aid: 'm1', stage: 41, decision: 'redo', score: 3, comment: '多寫一點', round: 1 });
ok('寫作室第 1 段請再修改', r.ok && r.list.length === 1 && r.list[0].decision === 'redo', r.error);
r = post({ action: 't_review', pin: '1234', seat: '12', aid: 'm1', stage: 41, decision: 'ok', score: 5, comment: '', round: 2 });
r = post({ action: 't_review', pin: '1234', seat: '12', aid: 'm1', stage: 42, decision: 'ok', score: 4, comment: '', round: 1 });
{ const n = sheets['老師審核'].rows.length, last = sheets['老師審核'].rows[n - 1][3]; ok('試算表寫得出第幾段', last === '4-2 作文第 2 段', last); }
{ const before = JSON.stringify((post({ action: 'status', seat: '12', aid: 'm1' }).reviews || {})[4] || null);
  r = post({ action: 'status', seat: '12', aid: 'm1' }); ok('每一段分開讀回，不會混進整篇作文', r.reviews[41].length === 2 && r.reviews[41][1].decision === 'ok' && r.reviews[42].length === 1 && JSON.stringify(r.reviews[4] || null) === before); }
for (const bad of [0, 5, 40, 50]) { r = post({ action: 't_review', pin: '1234', seat: '12', aid: 'm1', stage: bad, decision: 'ok', score: 5 }); ok('不存在的環節擋下：' + bad, !r.ok, r.error); }
r = post({ action: 'config' }); ok('後端版本可以判斷每段審核', r.ver >= 3);
checks.forEach(c => console.log(c.join('  ')));
console.log(checks.every(c => c[0] === 'PASS') ? 'ALL PASS' : 'SOME FAIL');
