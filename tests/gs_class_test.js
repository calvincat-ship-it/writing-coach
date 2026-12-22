// 以 node 模擬 Google 服務與試算表，測試 backend/Code.gs 的換班：備份、重置、還原（不連網、不呼叫 AI）。
// 用法：node tests/gs_class_test.js backend/Code.gs
const fs = require('fs'), vm = require('vm');
const props = { TEACHER_PIN: '1234', AI_KEY: 'test-key', AI_PROVIDER: 'claude', AI_MODEL: 'm' }, cache = {}, sheets = {};
let locked = 0, midAI = null;
function makeSheet(name) {
  const rows = [];
  const filled = () => { let n = rows.length; while (n && rows[n - 1].every(v => v === '')) n--; return n; };   // 和真的試算表一樣，只算有內容的列
  return {
    rows, getName: () => name, getLastRow: filled, getLastColumn: () => rows.reduce((m, r) => Math.max(m, r.length), 0),
    appendRow: r => { rows.length = filled(); rows.push(r.slice()); }, setFrozenRows() {},
    getRange: (r, c, nr, nc) => ({
      getValues: () => { const out = []; for (let i = 0; i < nr; i++) { const x = rows[r - 1 + i] || []; out.push(Array.from({ length: nc }, (_, k) => x[c - 1 + k] === undefined ? '' : x[c - 1 + k])); } return out; },
      setValues: v => v.forEach((x, i) => { if (x.length !== nc) throw new Error('欄數不符'); rows[r - 1 + i] = x.slice(); }),
      clearContent: () => { for (let i = 0; i < nr; i++) rows[r - 1 + i] = (rows[r - 1 + i] || []).map(() => ''); },
      setFontWeight() { return this; },
    }),
  };
}
const ss = { getSheetByName: n => sheets[n] || null, insertSheet: n => (sheets[n] = makeSheet(n)), getUrl: () => 'https://example.invalid/sheet', getId: () => '1TestSheetId000' };
const ctx = {
  PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] || null, setProperty: (k, v) => { props[k] = v; } }) },
  LockService: { getScriptLock: () => ({ waitLock() { if (locked) throw new Error('重複上鎖'); locked = 1; }, releaseLock() { locked = 0; } }) },
  CacheService: { getScriptCache: () => ({ get: k => cache[k] || null, put: (k, v) => { cache[k] = v; } }) },
  ContentService: { MimeType: { JSON: 'json' }, createTextOutput: t => ({ setMimeType: () => ({ text: t }) }) },
  SpreadsheetApp: { getActiveSpreadsheet: () => ss },
  Utilities: { formatDate: d => `${d.getMonth() + 1}/${d.getDate()}` },
  UrlFetchApp: { fetch: () => { throw new Error('測試不連網'); } }, console,
};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(process.argv[2], 'utf8'), ctx);
const post = body => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(body) } }).text);
const T = (action, more) => post(Object.assign({ action, pin: '1234' }, more));
const checks = [];
const ok = (name, cond, extra) => checks.push([cond ? 'PASS' : 'FAIL', name, extra || '']);
const work = (seat, epoch, essay) => post({ action: 'save', epoch, summary: { seat, aid: 'm1', title: '題目', essay: essay || '內容', essayTitle: '篇名', status: '已繳交' }, state: { seat, a: 1 } });
const count = n => sheets[n] ? sheets[n].getLastRow() - 1 : 0;
const snap = () => JSON.stringify(['作品', '歷程', '老師審核'].map(n => sheets[n].rows.slice(1, sheets[n].getLastRow())));

let r = post({ action: 'config' }); const e0 = r.config.epoch;
ok('設定帶有後端版本與班級代號', r.ver >= 2 && /:0$/.test(e0), e0);
T('t_setconfig', { config: { className: '四年忠班', band: 'high', seats: 26, assignments: [{ id: 'x1', title: '自訂題', desc: '說明' }], gate: false, aiCoach: false } });
r = post({ action: 'config' }); ok('儲存設定不會改變班級代號', r.config.epoch === e0 && !/epoch/i.test(props.CONFIG || ''));
ok('舊版學生端（沒有代號）換班前可以存檔', work('1').ok);
ok('新版學生端可以存檔', work('2', e0, '=.= 我好累').ok);
ok('「=」開頭的作文不會變成公式', sheets['作品'].rows[2][15] === ' =.= 我好累');
ok('同一位學生再存檔是更新不是新增', work('2', e0, '第二版').ok && count('作品') === 2);
vm.runInContext(`appendLog_(epoch_(), '2', 'm1', 'chat', '問', '答', 'm', 1)`, ctx);
T('t_review', { seat: '2', aid: 'm1', stage: 1, decision: 'ok', score: 5, comment: '很好', round: 1 });
T('t_wall', { key: '2|m1', on: true }); post({ action: 'sticker', key: '2|m1', kind: 'heart' });
ok('準備資料', count('作品') === 2 && count('歷程') === 1 && count('老師審核') === 1, [count('作品'), count('歷程'), count('老師審核')].join());

for (const a of ['t_backup', 't_reset', 't_restore']) { r = post({ action: a, pin: '0000' }); ok(a + ' 密碼錯誤擋下', !r.ok && /密碼/.test(r.error) && count('作品') === 2, r.error); }
r = T('t_backup'); const b = r.backup;
ok('備份包含三張表、作品牆與設定', r.ok && b.sheets.works.length === 2 && b.sheets.log.length === 1 && b.sheets.reviews.length === 1 && b.wall.pub.join() === '2|m1' && b.config.className === '四年忠班');
ok('備份沒有金鑰與密碼', !JSON.stringify(b).includes('test-key') && !JSON.stringify(b).includes('1234'));
const before = snap(), wallBefore = props.WALL;
r = T('t_reset'); ok('沒有備份不能重置', !r.ok && count('作品') === 2, r.error);
r = T('t_reset', { stamp: b.stamp + 'x' }); ok('備份代碼不對不能重置', !r.ok && count('作品') === 2, r.error);
work('3', e0);
r = T('t_reset', { stamp: b.stamp }); ok('備份後有新作品就不給重置', !r.ok && count('作品') === 3, r.error);
const b2 = T('t_backup').backup;
T('t_review', { seat: '3', aid: 'm1', stage: 1, decision: 'ok', score: 4, comment: '', round: 1 });
r = T('t_reset', { stamp: b2.stamp }); ok('備份後有新審核就不給重置', !r.ok && count('老師審核') === 2, r.error);
const b3 = T('t_backup').backup, keep = snap();
r = T('t_reset', { stamp: b3.stamp }); const e1 = r.config && r.config.epoch;
ok('重置清空三張表，標題列還在', r.ok && !count('作品') && !count('歷程') && !count('老師審核') && sheets['作品'].rows[0][1] !== '');
ok('重置清掉班名與題目，保留其他設定', r.config.className === '' && !r.config.assignments.length && r.config.band === 'high' && +r.config.seats === 26 && r.config.gate === false && r.config.aiCoach === false);
ok('密碼與金鑰保留', props.TEACHER_PIN === '1234' && props.AI_KEY === 'test-key' && props.AI_MODEL === 'm');
r = post({ action: 'wall' }); ok('作品牆清空', !r.items.length && !r.pub.length);
r = post({ action: 'status', seat: '2', aid: 'm1' }); ok('新學生看不到前一班的審核', r.ok && JSON.stringify(r.reviews) === '{}');
ok('重置換了班級代號', e1 && e1 !== e0, e1);
r = work('2', e0); ok('前一班還開著的網頁存不進來', !r.ok && /換班/.test(r.error) && !count('作品'), r.error);
r = work('2'); ok('換班後，沒帶代號的舊版學生端也擋下', !r.ok && !count('作品'), r.error);
r = post({ action: 'ai', epoch: e0, task: 's1_comment', seat: '2', aid: 'm1', data: {} }); ok('前一班的網頁不能再用 AI', !r.ok && /換班/.test(r.error), r.error);
vm.runInContext(`appendLog_('${e0}', '2', 'm1', 'chat', '問', '答', 'm', 1)`, ctx); ok('換班時還在跑的 AI 紀錄不會記到新班', !count('歷程'));
ok('新班級可以存檔', work('2', e1, '新班級').ok && count('作品') === 1);
r = T('t_restore', { backup: b3 }); ok('還有學生資料時不給還原', !r.ok && count('作品') === 1, r.error);
T('t_reset', { stamp: T('t_backup').backup.stamp });
for (const [name, bad] of [['空的', null], ['別的檔案', { a: 1 }], ['示範備份', Object.assign({}, b3, { demo: true })], ['欄數不對', Object.assign({}, b3, { sheets: { works: [['x']] } })]]) {
  r = T('t_restore', { backup: bad }); ok('還原擋下：' + name, !r.ok && !count('作品'), r.error);
}
r = T('t_restore', { backup: JSON.parse(JSON.stringify(b3)) });
ok('還原後內容和備份時完全相同', r.ok && snap() === keep && r.config.className === '四年忠班' && r.config.assignments.length === 1);
ok('還原後時間仍是日期', Object.prototype.toString.call(sheets['作品'].rows[1][0]) === '[object Date]');
r = post({ action: 'wall' }); ok('還原後作品牆與貼紙回來', r.items.length === 1 && r.items[0].stickers.heart === 1 && props.WALL === wallBefore);
ok('還原後可以繼續存檔', work('2', r = post({ action: 'config' }).config.epoch).ok, r);
r = post({ action: 'nope' }); ok('未知動作照舊回覆', !r.ok && /未知/.test(r.error));
checks.forEach(c => console.log(c.join('  ')));
console.log(checks.every(c => c[0] === 'PASS') ? `ALL PASS (${checks.length})` : 'SOME FAIL');
