/* 寫作引導小教練：學生端＋老師專區 */
'use strict';

const APP_VERSION = 'v1.59';
const BACKEND_LATEST = 3;   // 最新的後端版本，和 Code.gs 的 BACKEND_VER 一起改（老師專區首頁顯示用）
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nl2br = s => esc(s).replace(/\n/g, '<br>');
const countChars = s => String(s || '').replace(/[\s　]/g, '').length;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 空間不足時略過 */ } },
  del(k) { try { localStorage.removeItem(k); } catch (e) { /* 略過 */ } },
};

function toast(msg, ms = 2600) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), ms);
}

const STAGE_NAMES = ['', '題目分析', '文體選擇', '文章架構', '寫作室', '完成'];

/* ======================================================================
   後端連線：有 Apps Script 網址就連線，沒有就用離線示範引擎
   ====================================================================== */
const API = {
  url: '', demo: true,
  init() {
    const p = new URLSearchParams(location.search);
    const u = p.get('api');
    if (u && /^https:\/\/script\.google(usercontent)?\.com\//.test(u)) LS.set('wc_api', u);
    this.url = p.get('demo') === '1' ? '' : (LS.get('wc_api', '') || '');
    this.demo = !this.url;
  },
  async call(action, payload = {}) {
    if (this.demo) return Offline.handle(action, payload);
    return API.post(this.url, Object.assign({ action, epoch: (App.cfg || {}).epoch }, payload));
  },
  async post(url, body) {
    let res;
    try {
      res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), redirect: 'follow' });
    } catch (e) { throw new Error('連不上網路或後端，請檢查網路後再試一次'); }
    let j;
    try { j = await res.json(); } catch (e) { throw new Error('後端回應格式不對（是否已部署成「網頁應用程式」？）'); }
    if (!j.ok) throw new Error(j.error || '後端發生錯誤');
    return j;
  },
};

/* ======================================================================
   離線示範引擎：沒有連線時，用內建題庫與規則模擬 AI，方便示範與測試
   ====================================================================== */
const Offline = {
  async handle(action, p) {
    if (action === 'config') return { ok: true, config: Object.assign({ className: '示範班級', band: 'mid', seats: 28, assignments: [], gate: true, aiCoach: true }, LS.get('wc_demo_config', {})), aiReady: true, ver: PARA_VER };
    if (action === 'status') return { ok: true, reviews: LS.get('wc_demo_reviews', {})[p.seat + '|' + p.aid] || {} };
    if (action === 't_reviews') return { ok: true, reviews: LS.get('wc_demo_reviews', {}) };
    if (action === 't_review') {
      const all = LS.get('wc_demo_reviews', {}), key = p.seat + '|' + p.aid, n = +p.stage;
      const l = ((all[key] = all[key] || {})[n] = all[key][n] || []);
      l.push({ time: fmtTime(new Date()), round: +p.round || 0, decision: p.decision === 'ok' ? 'ok' : 'redo', score: Math.max(0, Math.min(5, +p.score || 0)), comment: String(p.comment || '').slice(0, 500) });
      LS.set('wc_demo_reviews', all); return { ok: true, list: l };
    }
    if (action === 'save') { const m = LS.get('wc_demo_works', {}); m[p.summary.seat + '|' + p.summary.aid] = Object.assign({ updated: fmtTime(new Date()), state: JSON.stringify(p.state) }, p.summary); LS.set('wc_demo_works', m); return { ok: true }; }
    if (action === 't_login') return { ok: true, sheetUrl: '' };
    if (action === 't_list') return { ok: true, rows: Object.values(LS.get('wc_demo_works', {})) };
    if (action === 't_setconfig') { LS.set('wc_demo_config', p.config); return { ok: true, config: p.config }; }
    if (action === 't_backup' || action === 't_reset' || action === 't_restore') return ClassData.offline(action, p);
    if (action === 'wall') return OfflineWall.list();
    if (action === 't_wall') return OfflineWall.toggle(p.key, !!p.on);
    if (action === 'sticker') return OfflineWall.sticker(p.key, p.kind);
    if (action === 'ai') { await sleep(500 + Math.random() * 500); return { ok: true, data: Offline.ai(p.task, p.data, App.state), model: '離線示範' }; }
    throw new Error('未知的動作');
  },

  ai(task, d, st) {
    const t = TOPICS.find(x => x.id === st.bank || x.id === st.aid) || null;
    const band = st.band;
    switch (task) {
      case 's1_comment': {
        const kws = t ? t.keywords : [];
        const missed = kws.filter(k => !String(d.keywords).includes(k));
        const tips = [];
        if (missed.length) tips.push(`再讀一次題目，「${missed[0]}」也是很重要的詞喔，它告訴你要寫什麼？`);
        if (countChars(d.meaning) < 10) tips.push('「題目要我寫什麼」可以再說清楚一點：是要寫人、寫一件事、介紹東西，還是說出看法？');
        if (countChars(d.focus) < 8) tips.push('想一想：寫完以後，你最想讓讀者知道什麼？把重點說得更具體。');
        if (!tips.length) tips.push('你的分析很完整！接著看看小教練的分析，比較看看有沒有不一樣的地方。');
        return { good: `你有圈出「${d.keywords}」，知道先找題目裡的重要詞，這是審題的好習慣！`, tips: tips.slice(0, 2) };
      }
      case 's1_analysis':
        if (t) return { keywords: t.keywords, meaning: t.meaning, scope: t.scope, directions: t.directions, watch: t.watch };
        return { keywords: d.keywords ? String(d.keywords).split(/[、,，\s]+/).filter(Boolean) : [st.title],
          meaning: `題目「${st.title}」要你把題目裡的重點寫清楚，所有內容都要和題目有關。`,
          scope: '先確定要寫的是人、事、物、景，還是一個看法，範圍不要太大。',
          directions: ['寫自己親身經歷的事', '挑一個最有感覺的部分寫詳細', '寫出自己的想法或感受'],
          watch: '寫到後來變成別的事情，就會離題。寫每一段前，先回頭看一次題目。' };
      case 's2_comment': {
        const best = t ? t.best : '';
        if (best && d.genre === best) return { good: `你選了${d.genreLabel}，理由也說得出來，和題目很配合！`, tips: ['想一想：這個文體的文章通常分成哪幾個部分？下一步會用到喔。'] };
        const other = t ? t.others.find(o => o[0] === d.genre) : null;
        return { good: '你有想清楚自己為什麼選這個文體，很好！', tips: [other ? other[1] : '再讀一次題目，想想題目比較希望你「說一件事」「說出感受」「介紹東西」還是「說出看法」。'] };
      }
      case 's2_analysis': {
        const key = t ? t.best : (band === 'high' ? 'narrative' : 'narrative');
        const best = genreLabel(key, t && t.sub, band);
        const why = { narrative: '題目要你寫一件事或一個人，用記敘文把經過寫清楚最合適。', lyric: '題目重點在心情和感受，抒情文最能表達。',
          expository: '題目要你介紹或說明，說明文能讓讀者有條理地看懂。', argument: '題目問「該不該」，需要說出看法和理由，適合議論文。',
          practical: '題目指定了文章的用途，要用應用文的格式來寫。' }[key];
        const others = (t ? t.others : []).map(o => ({ genre: GENRES[o[0]].name, note: o[1] }));
        const same = d.genre === key;
        return { best, reason: why, others, about: same ? '你的選擇和小教練一樣，理由也合理，就用這個文體寫吧！' : `你選的是${d.genreLabel}，也有道理；不過${best}會更貼近題目。你可以再想一想，決定要不要換。` };
      }
      case 's3_comment': {
        const paras = st.s3.paras;
        let short = -1, min = 1e9;
        paras.forEach((p, i) => { const n = countChars(p.plan); if (n < min) { min = n; short = i; } });
        const tips = [];
        if (min < 8 && short >= 0) tips.push(`第 ${short + 1} 段「${paras[short].role}」想寫的內容還有點少，可以多想一個要寫的重點。`);
        tips.push('檢查一下：每一段的內容都有扣緊題目嗎？');
        return { good: '每一段都有想好要寫什麼，架構很清楚！', tips: tips.slice(0, 2) };
      }
      case 's3_analysis': {
        const key = structureKey(st.s2.genre, st.s2.sub);
        const order = STRUCTURES[key].map(p => p.role).join('→');
        return { paras: STRUCTURES[key].map(p => ({ role: p.role, hint: p.hint })),
          overall: `照「${order}」的順序寫，讀者最容易看懂。` + (t ? `可以把「${t.directions[0]}」當成主要內容，放在中間的段落寫詳細。` : '') };
      }
      case 'room_turn': {
        const r = st.room, i = r.idx, para = STRUCTURES[st.s3.key][i] || { open: '這一段你想寫什麼？', probes: [] };
        const redo = !!d.redo;
        const mine = (r.chats[i] || []).slice(redo ? r.redo.from : 0).filter(m => m.who === 'me' && !m.cheat && !m.hint);
        if (redo && !d.latest) return { reply: `稿紙上這一段已經有內容了，我們再加一點細節。${para.probes[0] || '當時你看到、聽到或心裡想到什麼？'}`, ready: false, focus: '補充細節' };
        if (redo && mine.length >= 1 && mine.reduce((a, m) => a + countChars(m.text), 0) >= 15) return { reply: '加得很好！把新的細節整理進這一段，再送回稿紙吧。', ready: true, focus: '整理成段' };
        if (!d.latest) return { reply: `我們來寫第 ${i + 1} 段「${st.s3.paras[i].role}」。${para.open}`, ready: false, focus: '主要內容' };
        if (/提示/.test(d.latest)) {
          const q = para.probes[mine.length % Math.max(1, para.probes.length)] || para.open;
          return { reply: `沒關係，我們換個方式想：${q}可以只說一兩句就好。`, ready: false, focus: '換個問法' };
        }
        const total = mine.reduce((a, m) => a + countChars(m.text), 0);
        const need = band === 'high' ? 60 : 40;
        if (mine.length >= 2 && total >= need) return { reply: '說得很具體！這一段的材料已經夠了，把你剛剛說的話整理成一段，送到稿紙吧。', ready: true, focus: '整理成段' };
        const praise = ['這個內容很具體！', '我好像看到那個畫面了！', '嗯，說得很清楚。'][mine.length % 3];
        const probe = para.probes[(mine.length - 1) % Math.max(1, para.probes.length)] || '可以再多說一點當時的情形嗎？';
        const focus = /看到|聽到|聞到|顏色|聲音|畫面/.test(probe) ? '五感細節' : /心|想|感覺/.test(probe) ? '心情想法' : /說/.test(probe) ? '人物對話' : '補充細節';
        return { reply: `${praise}${probe}`, ready: false, focus };
      }
      case 'review': {
        const paper = st.room.paper, words = countChars(paper.join('')), goal = BANDS[band].goal;
        const improve = [];
        let si = 0; paper.forEach((p, i) => { if (countChars(p) < countChars(paper[si])) si = i; });
        improve.push({ where: `第 ${si + 1} 段`, tip: '這一段比較短，可以再加一個看到、聽到或心裡想的細節。' });
        if (words < goal * 0.8) improve.push({ where: '全文', tip: `目前 ${words} 字，目標約 ${goal} 字，可以點稿紙上的「🔁 回寫作室加細節」，再多聊一些細節。` });
        else improve.push({ where: '結尾', tip: '最後一段可以再呼應題目，讓讀者知道你最想說的是什麼。' });
        const wordsTips = [];
        const then = (paper.join('').match(/然後/g) || []).length;
        if (then >= 3) wordsTips.push(`「然後」用了 ${then} 次，可以換成「接著」「後來」「於是」。`);
        paper.forEach((p, i) => { if (p && !/[。！？」]$/.test(p.trim())) wordsTips.push(`第 ${i + 1} 段最後記得加上句號。`); });
        return { good: ['每一段都有依照規劃的重點來寫，段落很分明。', '內容是你自己的經驗和想法，讀起來很真實。'],
          improve, words: wordsTips.slice(0, 3), cheer: '你已經完成一篇完整的作文了！照著建議改一改，會更棒！' };
      }
    }
    throw new Error('未知的 AI 環節');
  },
};

function fmtTime(d) { const z = n => String(n).padStart(2, '0'); return `${z(d.getMonth() + 1)}/${z(d.getDate())} ${z(d.getHours())}:${z(d.getMinutes())}`; }

/* ======================================================================
   學生端
   ====================================================================== */
const App = {
  cfg: null, state: null, busy: '', pick: { seat: '', aid: '', band: 'mid' }, pane: 'chat', syncErr: false,
  editingCompose: false,
};

// 草稿依班級代號分開存，換班或多班共用平板時不會看到別班的內容（舊版後端沒有代號，沿用原本的名稱）
function classNs() { const e = (App.cfg || {}).epoch; return API.demo ? 'demo_' : e ? e + '_' : ''; }
function stateKey(seat, aid) { return `wc_state_${classNs()}${seat}_${aid}`; }
function tidyDrafts() {   // 進入時整理：同一份試算表已經換班的舊草稿刪掉；第一次有代號時，把原本的草稿搬進來
  const e = (App.cfg || {}).epoch; if (API.demo || !e) return;
  const keys = Object.keys(localStorage).filter(k => k.startsWith('wc_state_')), base = e.split(':')[0] + ':';
  const old = keys.filter(k => k.startsWith('wc_state_' + base) && !k.startsWith(`wc_state_${e}_`));
  old.forEach(k => localStorage.removeItem(k));
  if (old.length) LS.del('wc_my_stickers');
  if (LS.get('wc_ns', 0)) return;
  keys.filter(k => /^wc_state_\d+_/.test(k)).forEach(k => { const v = localStorage.getItem(k); localStorage.removeItem(k); if (/:0$/.test(e)) localStorage.setItem(`wc_state_${e}_${k.slice(9)}`, v); });
  LS.set('wc_ns', 1);
}
function saveLocal() { const st = App.state; if (!st) return; st.updated = Date.now(); LS.set(stateKey(st.seat, st.aid), st); LS.set('wc_current', { seat: st.seat, aid: st.aid }); }

function assignmentsFor(cfg, band) {
  if (cfg.assignments && cfg.assignments.length) return cfg.assignments;
  return TOPICS.filter(t => t.band === band).map(t => ({ id: t.id, title: t.title, desc: t.desc, bank: t.id }));
}

function newState(seat, asg, band) {
  return { v: 1, seat: String(seat), aid: asg.id, bank: asg.bank || (TOPICS.some(t => t.id === asg.id) ? asg.id : ''), title: asg.title, desc: asg.desc || '', band,
    stage: 1, maxStage: 1,
    s1: { keywords: '', marks: [], meaning: '', focus: '', comment: null, comments: 0, skipped: false, analysis: null },
    s2: { genre: '', sub: '', reason: '', comment: null, comments: 0, skipped: false, analysis: null },
    s3: { key: '', paras: [], comment: null, comments: 0, skipped: false, analysis: null },
    room: { idx: 0, chats: [], ready: [], paper: [], essayTitle: asg.title, review: null, started: false },
    counts: { turns: 0, helps: 0, cheats: 0 }, time: { 1: 0, 2: 0, 3: 0, 4: 0 }, paraTime: [], submitted: false, created: Date.now(), updated: Date.now() };
}

/* ---------- 有效操作時間：兩次操作間隔在 2 分鐘內才計入（IDLE_MS 在 insight.js） ---------- */
function trackActive() {
  const st = App.state, now = Date.now();
  if (!st || location.hash.startsWith('#teacher') || st.stage > 4) { App.lastAct = 0; return; }
  if (!st.time) st.time = { 1: 0, 2: 0, 3: 0, 4: 0 };
  const gap = App.lastAct ? now - App.lastAct : 0;
  if (gap > 0 && gap <= IDLE_MS) {
    st.time[st.stage] = (st.time[st.stage] || 0) + gap;
    if (st.stage === 4 && st.room.idx < st.s3.paras.length) { st.paraTime = st.paraTime || []; st.paraTime[st.room.idx] = (st.paraTime[st.room.idx] || 0) + gap; }
  }
  App.lastAct = now;
}
['pointerdown', 'keydown', 'input', 'wheel', 'touchstart'].forEach(t => document.addEventListener(t, trackActive, { capture: true, passive: true }));
document.addEventListener('visibilitychange', () => { if (document.hidden) { trackActive(); App.lastAct = 0; if (App.state) saveLocal(); } });

/* ---------- 同步到老師的試算表 ---------- */
function paperText(st) { return st.room.paper.filter(p => p && p.trim()).map(p => p.trim()).join('\n'); }
function reviewText(rv) {
  if (!rv) return '';
  const j = a => a.map(s => String(s).trim().replace(/[。；]+$/, '')).filter(Boolean).join('；') + (a.length ? '。' : '');
  return `優點：${j(rv.good || [])}\n建議：${j((rv.improve || []).map(x => x.where + '：' + x.tip))}\n提醒：${j(rv.words || [])}\n鼓勵：${rv.cheer || ''}`;
}
function summaryOf(st) {
  const essay = paperText(st);
  return { seat: st.seat, aid: st.aid, title: st.title, band: st.band, genre: st.s2.genre ? genreLabel(st.s2.genre, st.s2.sub, st.band) : '',
    progress: st.submitted ? '已繳交' : STAGE_NAMES[st.stage], c1: st.s1.comments > 0, c2: st.s2.comments > 0, c3: st.s3.comments > 0,
    turns: st.counts.turns, helps: st.counts.helps, cheats: st.counts.cheats, words: countChars(essay), essayTitle: st.room.essayTitle,
    essay, review: reviewText(st.room.review), status: st.submitted ? '已繳交' : '寫作中' };
}
let syncTimer = null;
function sync(now) {
  saveLocal();
  clearTimeout(syncTimer);
  const run = async () => {
    const st = App.state; if (!st) return;
    try { await API.call('save', { summary: summaryOf(st), state: st }); App.syncErr = false; }
    catch (e) { App.syncErr = true; if (/換班/.test(e.message)) toast('老師已經換班了，請重新整理網頁', 6000); }
    const c = $('#syncChip'); if (c) c.classList.toggle('hidden', !App.syncErr);
  };
  if (now) return run();
  syncTimer = setTimeout(run, 4000);
}

/* ---------- AI 呼叫 ---------- */
// 老師關閉 AI，或還沒設 AI 金鑰：完全不呼叫 AI，寫作室改用內建規則提問（和示範模式同一套）
function aiOff() { return !aiOn(); }

async function askAI(task, data) {
  const st = App.state;
  if (aiOff()) { await sleep(500 + Math.random() * 500); return Offline.ai(task, data, st); }
  const r = await API.call('ai', { task, seat: st.seat, aid: st.aid, data: Object.assign({ title: st.title, desc: st.desc, band: st.band }, data) });
  return r.data;
}

/* ---------- 版面 ---------- */
function topbar() {
  const st = App.state, cfg = App.cfg || {};
  const mode = API.demo ? '<span class="chip demo">示範模式</span>' : `<span class="chip">已連線${cfg.className ? '：' + esc(cfg.className) : ''}</span>`;
  return `<header class="topbar">
    <div class="brand">${mascot('mini')}寫作引導小教練</div>
    <div class="top-right">${mode}
      <span id="syncChip" class="chip warn ${App.syncErr ? '' : 'hidden'}" title="作品還沒存到老師的試算表，會自動重試">⚠ 尚未同步</span>
      ${st ? `<span class="chip">${esc(st.seat)} 號｜${esc(st.title)}</span><button class="link-btn" data-act="home">換人／換題目</button>` : ''}
      <a class="link-btn" href="#wall">📚 作品牆</a><a class="link-btn" href="#teacher">老師專區</a>
    </div></header>`;
}

function stepper() {
  const st = App.state;
  const cls = n => st.stage === n ? 'now' : (n < st.stage || n <= st.maxStage && n !== st.stage && n < 5 ? 'done' : '');
  const steps = [1, 2, 3, 4, 5].map(n => {
    const m = STAGE_META[n], c = cls(n), can = n <= st.maxStage && n !== st.stage && n < 5;
    return `${n > 1 ? `<span class="trail ${cls(n - 1) === 'done' ? 'done' : ''}" aria-hidden="true"></span>` : ''}<button class="step ${c}" style="--c:${m.color};--s:${m.soft}" ${can ? `data-act="goto" data-n="${n}"` : 'disabled'}
      aria-label="第 ${n} 站 ${STAGE_NAMES[n]}${c === 'done' ? '（完成）' : c === 'now' ? '（現在在這裡）' : ''}"><span class="num">${m.icon}${c === 'done' ? '<i class="ok">✓</i>' : ''}</span><span class="label">${STAGE_NAMES[n]}</span></button>`;
  }).join('');
  return `<nav class="stepper">${steps}</nav>`;
}

function render() {
  const st = App.state;
  let body;
  if (!st) body = viewStart();
  else if (st.stage <= 3) body = viewStage(st.stage);
  else if (st.stage === 4) body = viewRoom();
  else body = viewDone();
  Voice.stop(); Mic.stop();
  $('#app').className = 'kid';
  $('#app').innerHTML = topbar() + (st ? stepper() : '') + `<main>${body}</main>`;
  if (st && st.stage === 4) afterRoomRender();
  schedulePoll();
}

/* ---------- 開始頁 ---------- */
function viewStart() {
  const cfg = App.cfg, pk = App.pick;
  const fixedBand = cfg.assignments && cfg.assignments.length;
  const band = fixedBand ? cfg.band : pk.band;
  const list = assignmentsFor(cfg, band);
  const seats = Array.from({ length: cfg.seats || 30 }, (_, i) => i + 1)
    .map(n => `<button class="${String(n) === pk.seat ? 'on' : ''}" data-act="seat" data-v="${n}" aria-label="${n} 號">${n}</button>`).join('');
  const topics = list.map(a => `<button class="topic ${a.id === pk.aid ? 'on' : ''}" data-act="topic" data-v="${esc(a.id)}"><span class="ti">${TOPIC_ICONS[a.bank || a.id] || '📝'}</span>
    <span class="tt"><b>${esc(a.title)}</b><span>${esc(a.desc || '')}</span></span>${a.id === pk.aid ? '<span class="tick">✓</span>' : ''}</button>`).join('');
  const saved = pk.seat && pk.aid ? LS.get(stateKey(pk.seat, pk.aid), null) : null;
  const bandSwitch = fixedBand ? `<p class="muted small">老師出的題目（${BANDS[cfg.band].name}）</p>`
    : `<div class="band-toggle">${['mid', 'high'].map(b => `<button class="${b === band ? 'on' : ''}" data-act="band" data-v="${b}">${BANDS[b].name}<small>${BANDS[b].grades}</small></button>`).join('')}</div>`;
  const ready = pk.seat && pk.aid;
  return `<section class="start">
    <div class="hero">
      <div class="hero-talk">${mascot('big')}<div class="bubble big">嗨！我是<b>小教練</b>。<br>我們一站一站完成作文，<br>作文要用<b>你自己的話</b>寫喔！${sayBtn('嗨！我是小教練。我們一站一站完成作文，作文要用你自己的話寫喔！')}</div></div>
      <ol class="journey">${[1, 2, 3, 4].map(n => `<li style="--c:${STAGE_META[n].color};--s:${STAGE_META[n].soft}"><span class="ji">${STAGE_META[n].icon}</span><b>${STAGE_META[n].kid}</b>
        <span>${['', '圈出題目的重要詞', '想想用哪種文章寫', '用故事山或漢堡排段落', '小教練問、你來寫'][n]}</span></li>`).join('')}</ol>
      <a class="wall-link" href="#wall"><span>📚</span><b>班級作品牆</b>讀讀同學的作文，送貼紙鼓勵他 ➜</a>
      ${API.demo ? '<p class="note demo-line">⚙ 示範模式：小教練的回應由內建規則產生，作品只存在這台電腦。</p>' : ''}
    </div>
    <div class="card pick">
      <h2><span class="tn">1</span>我是幾號？</h2>
      <div class="seat-grid">${seats}</div>
      <h2><span class="tn">2</span>選一個題目</h2>
      ${bandSwitch}
      <div class="topic-list">${topics || '<p class="muted">老師還沒出題目喔。</p>'}</div>
      ${saved ? `<div class="resume">🔖 你上次寫到「${STAGE_NAMES[saved.stage]}」，按「出發」會接著寫。<button class="link-btn" data-act="restart">從頭開始</button></div>` : ''}
      <button class="btn big orange go" data-act="begin" ${ready ? '' : 'disabled'}>${ready ? `🚀 ${esc(pk.seat)} 號，出發！` : (pk.seat ? '再選一個題目' : '先選座號和題目')}</button>
    </div>
  </section>`;
}

/* ---------- 三環節 ---------- */
const STAGE_INFO = {
  1: { title: '題目分析', lead: '先讀懂題目：找出關鍵詞，想清楚題目要你寫什麼。', code: { mid: '6-Ⅱ-3 學習審題、立意、選材、組織等寫作步驟', high: '6-Ⅲ-3 掌握寫作步驟，寫出表達清楚、段落分明、符合主題的作品' } },
  2: { title: '文體選擇', lead: '想一想：這個題目用哪一種文章來寫最合適？', code: { mid: '6-Ⅱ-4 書寫記敘、應用、說明事物的作品', high: '6-Ⅲ-5 書寫說明事理、議論的作品' } },
  3: { title: '文章架構', lead: '動筆之前，先規劃每一段要寫什麼。', code: { mid: '6-Ⅱ-3 學習審題、立意、選材、組織等寫作步驟', high: '6-Ⅲ-3 掌握寫作步驟，寫出表達清楚、段落分明、符合主題的作品' } },
};

/* 每一站的任務：[完成了嗎, 還差什麼]。勾勾、能不能往下走、提示都看這裡，條件只寫一次。
   要自己寫的字數不含句型提示，差幾個字要告訴學生，不然會不知道為什麼不能送出。 */
const OWN_MIN = { 's1.meaning': 3, 's1.focus': 4, 's2.reason': 2 };
function stageTasks(n) {
  const st = App.state, own = (path, name) => {
    const [a, b] = path.split('.'), k = ownChars(path, st[a][b]), lack = OWN_MIN[path] - k;
    return [lack <= 0, `「${name}」${k ? `再寫 ${lack} 個字` : countChars(st[a][b]) ? '接著提示，用自己的話寫下去' : '還沒寫'}`];
  };
  if (n === 1) return [[countChars(st.s1.keywords) >= 1, '圈出題目裡重要的詞'], own('s1.meaning', '這個題目要我寫什麼？'), own('s1.focus', '我最想讓讀者知道什麼？')];
  if (n === 2) return [[!!st.s2.genre && (st.s2.genre !== 'practical' || !!st.s2.sub), st.s2.genre ? '選一種應用文' : '選一種文體'], own('s2.reason', '我為什麼選它？')];
  if (n === 3) return st.s3.paras.map((p, i) => [countChars(p.plan) >= 3, `第 ${i + 1} 段「${p.role}」${countChars(p.plan) ? '再多寫一點' : '還沒寫'}`]);
  return [];
}
function stageReady(n) { const t = stageTasks(n); return t.length > 0 && t.every(x => x[0]); }
function todoHTML(n) { return `<div class="todo-box" id="todoBox">${todoItems(n)}</div>`; }
function todoItems(n) { const t = stageTasks(n).filter(x => !x[0]); return t.length ? `<b>還差這些：</b><ul>${t.map(x => `<li>${esc(x[1])}</li>`).join('')}</ul>` : ''; }

function viewStage(n) {
  const st = App.state, info = STAGE_INFO[n];
  const left = n === 1 ? leftS1() : n === 2 ? leftS2() : leftS3();
  const m = STAGE_META[n], tip = ['', '先點題目裡重要的字，把它圈起來！再完成下面兩個任務。', '題目要你做什麼？選一種最適合的文章來寫。', '先想好每一段要寫什麼，寫重點就好，不用寫成句子。'][n];
  return `<div class="stage-hero" style="--c:${m.color};--s:${m.soft}"><span class="sh-icon">${m.icon}</span>
      <div><div class="sh-kicker">第 ${n} 站・${m.kid}</div><h1>${info.title}</h1></div>
      <span class="code-tag" title="國語文課綱學習表現">課綱 ${esc(info.code[st.band])}</span></div>
    <div class="stage-grid">
      <div class="card mine" style="--c:${m.color};--s:${m.soft}"><div class="talk">${mascot()}<div class="bubble">${tip}${sayBtn(tip)}</div></div>${left}</div>
      <div class="card coach" id="coach">${coachPanel(n)}</div>
    </div>`;
}

function starterChips(path) {
  return `<div class="starters">${(STARTERS[path] || []).map(s => `<button type="button" data-act="starter" data-path="${path}" data-v="${esc(s[2])}"><span>${s[0]}</span>${esc(s[1])}</button>`).join('')}</div>`;
}
function task(no, title, body, done) {
  return `<div class="task ${done ? 'done' : ''}"><div class="task-h"><span class="tn">${done ? '✓' : no}</span>${title}${sayBtn(title)}</div>${body}</div>`;
}

function leftS1() {
  const s = App.state.s1, title = App.state.title;
  const chars = [...title].map((c, i) => /[\s，。、？！：「」（）]/.test(c) ? `<span>${esc(c)}</span>` : `<button class="${s.marks[i] ? 'on' : ''}" data-act="mark" data-i="${i}" aria-pressed="${!!s.marks[i]}">${esc(c)}</button>`).join('');
  return task(1, '圈出題目裡最重要的詞', `<div class="topic-box"><div class="char-pick">${chars}</div><div class="small muted">${esc(App.state.desc)}</div></div>
      <div class="kw-line"><span>🔑 我圈的詞</span><input type="text" id="kw" data-bind="s1.keywords" value="${esc(s.keywords)}" placeholder="點上面的字，或自己打"></div>`, stageTasks(1)[0][0])
    + task(2, '這個題目要我寫什麼？', `${starterChips('s1.meaning')}<textarea data-bind="s1.meaning" placeholder="點上面的提示，再接著寫。例如：題目要我寫一件讓我忘不了的事">${esc(s.meaning)}</textarea>`, stageTasks(1)[1][0])
    + task(3, '我最想讓讀者知道什麼？', `${starterChips('s1.focus')}<textarea data-bind="s1.focus" placeholder="寫完這篇作文，你最想讓讀者知道什麼？">${esc(s.focus)}</textarea>`, stageTasks(1)[2][0]);
}

function leftS2() {
  const st = App.state, s = st.s2;
  const cards = Object.keys(GENRES).filter(k => GENRES[k].bands.includes(st.band)).map(k => {
    const g = GENRES[k];
    return `<button class="genre ${s.genre === k ? 'on' : ''}" data-act="genre" data-v="${k}" aria-pressed="${s.genre === k}"><span class="gi">${g.icon}</span><span class="gn">${g.name}</span><span class="gk">${g.kid}</span><span class="gu">✔ ${g.use}</span></button>`;
  }).join('');
  const subs = s.genre === 'practical' ? `<div class="sub-pills"><span class="small">要寫哪一種？</span>${PRACTICAL_SUBS[st.band].map(x => `<button class="${s.sub === x.key ? 'on' : ''}" data-act="sub" data-v="${x.key}">${x.name}</button>`).join('')}</div>` : '';
  return `${st.s1.focus ? `<p class="remind">🔖 你想讓讀者知道：${esc(st.s1.focus)}</p>` : ''}`
    + task(1, '選一種文體', `<div class="genre-grid">${cards}</div>${subs}`, stageTasks(2)[0][0])
    + task(2, '我為什麼選它？', `${starterChips('s2.reason')}<textarea data-bind="s2.reason" placeholder="說說看你的理由">${esc(s.reason)}</textarea>`, stageTasks(2)[1][0]);
}

function leftS3() {
  const st = App.state, P = st.s3.paras, col = paraColors(st.s3.key, P.length);
  return `<p class="remind">📄 文體：<b>${esc(genreLabel(st.s2.genre, st.s2.sub, st.band))}</b>，分成 ${P.length} 段</p>${structPic(st.s3.key, P)}` +
    P.map((p, i) => `<div class="plan-row ${countChars(p.plan) >= 3 ? 'done' : ''}" style="--pc:${col[i]}"><div class="pr"><span class="pn">${i + 1}</span><b>${esc(p.role)}</b><span class="small muted">${esc(p.hint)}</span></div>
      <textarea data-bind="s3.paras.${i}.plan" placeholder="這一段我想寫…（寫重點就好）">${esc(p.plan)}</textarea></div>`).join('');
}

function coachPanel(n) {
  const st = App.state, s = st['s' + n], ready = stageReady(n);
  const busy = App.busy === `s${n}_comment` || App.busy === `s${n}_analysis`;
  const sub = (icon, label, state) => `<span class="${state}">${state === 'ok' ? '✅' : icon} ${label}</span>`;
  const head = (title, line) => `<div class="coach-head">${mascot('', busy ? 'wow' : 'smile')}<div><b>${title}</b><span class="small muted">${line}</span></div></div>`;
  if (gateOn()) {
    const g = gateState(st, n);
    let html = head('小教練和老師', '老師看過、同意了，就能到下一站！')
      + `<div class="substeps">${sub('✏️', '我自己想', ready ? 'ok' : 'on')}<i>›</i>${sub('📮', '送給老師看', g === 'none' ? (ready ? 'on' : '') : 'ok')}<i>›</i>${sub('👩‍🏫', '老師同意', g === 'ok' ? 'ok' : g === 'pending' || g === 'redo' ? 'on' : '')}</div>`
      + teacherBox(n);
    if (aiOn() && ready) html += `<details class="ai-opt" ${s.comment || s.analysis || busy ? 'open' : ''}><summary>🤖 也可以先請 AI 小教練看看（不一定要用）</summary>${aiFlow(n)}</details>`;
    if (g === 'ok') html += nextBar(n, ready, '老師同意了！想改還是可以改左邊。');
    return html;
  }
  if (!aiOn()) return head('小教練', '先自己想，想好就往下一站。') + (ready ? nextBar(n, ready, '任務完成！') : todoHTML(n) + nextBar(n, false, '完成任務就能到下一站！'));
  const subs = `<div class="substeps">${sub('✏️', '我自己想', ready ? 'ok' : 'on')}<i>›</i>${sub('🙋', '小教練看看（可略過）', s.comment ? 'ok' : s.skipped ? 'skip' : ready ? 'on' : '')}<i>›</i>${sub('💡', '小教練的分析', s.analysis ? 'ok' : (s.comment || s.skipped) ? 'on' : '')}</div>`;
  let html = head('小教練', '我會幫你看看，但作文要你自己寫喔！') + subs;
  if (!ready && !s.analysis) return html + `<div class="wait-box">✏️ 先完成任務，<br>我就來幫你看看！</div>${todoHTML(n)}`;
  html += aiFlow(n);
  if (s.analysis) html += nextBar(n, ready, '和你的想法比一比，想改就直接改左邊。');
  return html;
}

/* AI 小教練：評論（可略過）→ 分析 */
function aiFlow(n) {
  const s = App.state['s' + n], ready = stageReady(n);
  const busyC = App.busy === `s${n}_comment`, busyA = App.busy === `s${n}_analysis`;
  let html = '';
  if (s.comment) html += commentCard(s.comment, n);
  if (busyC) html += `<div class="ai-card comment"><span class="spinner"></span>小教練正在看你的想法…</div>`;
  if (!s.comment && !s.skipped && !s.analysis && !busyC) {
    html += `<div class="choice-box"><p class="say">要不要讓小教練看看你的想法？</p>
      <button class="btn orange ${gateOn() ? '' : 'big'}" data-act="comment" data-n="${n}">🙋 請小教練看看我的想法</button>
      <button class="btn plain" data-act="skip" data-n="${n}">不用了，直接看小教練的分析 ⏭</button></div>`;
  } else if (s.comment && !s.analysis && !busyA) {
    html += `<div class="choice-box"><p class="say">可以照建議改一改左邊的答案，再往下走。</p>
      <button class="btn orange ${gateOn() ? '' : 'big'}" data-act="analysis" data-n="${n}">💡 看小教練的分析</button>
      ${s.comments < 3 ? `<button class="btn plain" data-act="comment" data-n="${n}" ${ready ? '' : 'disabled'}>🔁 我改好了，再看一次</button>` : ''}</div>`;
  }
  if (busyA) html += `<div class="ai-card analysis"><span class="spinner"></span>小教練正在分析…</div>`;
  if (s.analysis) html += analysisCard(n, s.analysis);
  return html;
}

function nextBar(n, ready, note) {
  return `<div class="next-bar"><span class="note">${note}</span>
    <button class="btn big next" data-act="next" style="--c:${STAGE_META[n + 1].color}" ${ready ? '' : 'disabled'}>下一站 ${STAGE_META[n + 1].icon} ${STAGE_NAMES[n + 1]} ➜</button></div>`;
}

function commentCard(c, n) {
  return `<div class="ai-card comment"><h4>🙋 小教練看了你的想法${sayBtn()}</h4><div class="good">👍 ${esc(c.good)}</div>
    ${(c.tips || []).length ? `<ul class="tips">${c.tips.map(t => `<li>💡 ${esc(t)}</li>`).join('')}</ul>` : ''}</div>`;
}

function analysisCard(n, a) {
  let inner = '';
  if (n === 1) {
    inner = `<div class="ana"><span class="ai-i">🔑</span><div><b>關鍵詞</b><div>${(a.keywords || []).map(k => `<span class="kw">${esc(k)}</span>`).join('')}</div></div></div>
      <div class="ana"><span class="ai-i">🎯</span><div><b>題目要你寫</b><div>${esc(a.meaning)}</div></div></div>
      <div class="ana"><span class="ai-i">📏</span><div><b>範圍</b><div>${esc(a.scope)}</div></div></div>
      <div class="ana"><span class="ai-i">🌈</span><div><b>可以寫的方向</b><div class="ideas">${(a.directions || []).map(x => `<span>${esc(x)}</span>`).join('')}</div></div></div>
      <div class="ana warn"><span class="ai-i">⚠️</span><div><b>小心離題</b><div>${esc(a.watch)}</div></div></div>`;
  } else if (n === 2) {
    const g = Object.values(GENRES).find(x => String(a.best).startsWith(x.name));
    inner = `<div class="best"><span>${g ? g.icon : '📄'}</span><div><small>最適合的文體</small><b>${esc(a.best)}</b></div></div><p>${esc(a.reason)}</p>
      ${(a.others || []).length ? `<div class="ana"><span class="ai-i">🔄</span><div><b>其他文體呢？</b>${a.others.map(o => `<div><b>${esc(o.genre)}</b>：${esc(o.note)}</div>`).join('')}</div></div>` : ''}
      <div class="ana"><span class="ai-i">🙂</span><div><b>你的選擇</b><div>${esc(a.about)}</div></div></div>`;
  } else {
    const col = paraColors(App.state.s3.key, (a.paras || []).length);
    inner = `<div class="mini-blocks">${(a.paras || []).map((p, i) => `<div style="--pc:${col[i]}"><span class="pn">${i + 1}</span><b>${esc(p.role)}</b><span>${esc(p.hint)}</span></div>`).join('')}</div><p>${esc(a.overall)}</p>`;
  }
  return `<div class="ai-card analysis"><h4>💡 小教練的分析${sayBtn()}</h4>${inner}</div>`;
}

/* 打字時只更新任務的打勾狀態，不重畫左邊（游標才不會跳走） */
function refreshTasks() {
  const st = App.state; if (!st || st.stage > 3) return;
  const ok = stageTasks(st.stage).map(x => x[0]);
  if (st.stage < 3) document.querySelectorAll('.mine .task').forEach((el, i) => { el.classList.toggle('done', !!ok[i]); const tn = el.querySelector('.tn'); if (tn) tn.textContent = ok[i] ? '✓' : String(i + 1); });
  if (st.stage === 3) document.querySelectorAll('.mine .plan-row').forEach((el, i) => el.classList.toggle('done', !!ok[i]));
  const box = $('#todoBox'); if (box) box.innerHTML = todoItems(st.stage);
}

function stagePayload(n) {
  const st = App.state;
  const base = { keywords: st.s1.keywords, meaning: st.s1.meaning, focus: st.s1.focus };
  if (n === 1) return base;
  const options = Object.keys(GENRES).filter(k => GENRES[k].bands.includes(st.band)).map(k => k === 'practical'
    ? `應用文（${PRACTICAL_SUBS[st.band].map(x => x.name).join('、')}）` : GENRES[k].name).join('、');
  const g = { genre: st.s2.genre, sub: st.s2.sub, genreLabel: genreLabel(st.s2.genre, st.s2.sub, st.band), reason: st.s2.reason, options };
  if (n === 2) return Object.assign(base, g);
  return Object.assign(base, g, { plan: st.s3.paras.map((p, i) => `第${i + 1}段（${p.role}）：${p.plan}`).join('\n') });
}

async function runStageAI(n, kind) {
  const st = App.state, s = st['s' + n], task = `s${n}_${kind}`;
  if (App.busy) return;
  App.busy = task; refreshCoach(n);
  try {
    const data = await askAI(task, stagePayload(n));
    if (kind === 'comment') { s.comment = data; s.comments++; } else { s.analysis = data; }
    sync();
  } catch (e) { toast('⚠ ' + e.message, 4000); }
  if (App.state !== st) return;   // 等回應時已經換人：不要動到下一位學生的畫面
  App.busy = '';
  refreshCoach(n);
}

function refreshCoach(n) { const c = $('#coach'); if (c) c.innerHTML = coachPanel(n); }

function enterStage(n) {
  const st = App.state;
  if (n === 3) {
    const key = structureKey(st.s2.genre, st.s2.sub);
    if (st.s3.key !== key) {
      if (st.room.started && !confirm('你換了文體，段落架構會重新規劃，寫作室的對話和稿紙會清空。確定嗎？')) return;
      gateKeys(st).forEach(k => { if (k >= 3 && st.req) delete st.req[k]; });   // 段落重新規劃，之前送審的不算
      st.s3 = { key, paras: STRUCTURES[key].map(p => ({ role: p.role, hint: p.hint, plan: '' })), comment: null, comments: 0, skipped: false, analysis: null };
      st.room = { idx: 0, chats: [], ready: [], paper: [], essayTitle: st.room.essayTitle || st.title, review: null, started: false };
    }
  }
  st.stage = n; st.maxStage = Math.max(st.maxStage, n);
  sync(true); render(); window.scrollTo(0, 0);
}

/* ---------- 寫作室 ---------- */
function paras() { return App.state.s3.paras; }
function chatOf(i) { const r = App.state.room; while (r.chats.length <= i) r.chats.push([]); return r.chats[i]; }

function viewRoom() {
  const st = App.state, r = st.room, P = paras(), total = P.length, done = r.idx >= total, wait = paraWaiting(), off = done || wait, at = paraAt();
  const words = countChars(r.paper.join('')), goal = BANDS[st.band].goal, pct = Math.min(100, Math.round(words / goal * 100));
  const canRedo = i => !r.redo && !App.busy && i !== r.idx && countChars(r.paper[i]) > 0;
  const col = paraColors(st.s3.key, total);
  const dots = P.map((p, i) => {
    const state = i === r.idx ? 'now' : countChars(r.paper[i]) ? 'done' : '';
    const inner = `<span class="pn">${state === 'done' ? '✓' : state === 'now' ? (wait ? { pending: '⏳', redo: '🔁', ok: '✅' }[paraState(i)] : '✏️') : i + 1}</span>${esc(p.role)}`;
    return `${i ? '<i class="road" aria-hidden="true"></i>' : ''}${canRedo(i) ? `<button class="done" style="--pc:${col[i]}" data-act="reopen" data-i="${i}" title="回到這一段，再多加一些細節">${inner}<em>🔁</em></button>`
      : `<span class="${state}" style="--pc:${col[i]}">${inner}</span>`}`;
  }).join('');
  const allFilled = roomFinished();   // 每一段都寫好（老師審核時，也都同意了）
  const ideas = off ? '' : `<div class="idea-bar"><span>想寫得更具體？</span>${IDEAS.map(x => `<button type="button" data-act="idea" data-v="${esc(x[2])}"><b>${x[0]}</b>${x[1]}</button>`).join('')}</div>`;
  return `<div class="room-tabs"><button class="${App.pane === 'chat' ? 'on' : ''}" data-act="pane" data-v="chat">💬 寫作室</button>
      <button class="${App.pane === 'paper' ? 'on' : ''}" data-act="pane" data-v="paper">📝 稿紙 ${words} 字</button></div>
    <section class="room show-${App.pane}">
      <div class="pane chat-pane">
        <div class="pane-head"><h2>💬 寫作室</h2><span class="room-now">${done ? '🎉 段落都完成了！點 ✓ 的段落可以回去加細節' : r.redo ? `🔁 正在幫第 ${r.idx + 1} 段加細節` : `✏️ 第 ${r.idx + 1}／${total} 段：<b>${esc(P[r.idx].role)}</b>`}</span></div>
        <div class="para-dots">${dots}</div>
        <div class="chat-stream" id="chatStream">${chatHTML()}</div>
        <div id="composerBox">${composerHTML()}</div>
        ${ideas}
        <div class="chat-input">
          <button class="btn plain hint-btn" data-act="hint" ${off || App.busy ? 'disabled' : ''} title="想不出來時按這裡">💡<span>想不出來</span></button>
          <textarea id="msgInput" placeholder="${done ? '段落都寫完了，到稿紙讀一遍吧' : wait ? (paraState(r.idx) === 'ok' ? '老師同意了，按上面的按鈕繼續' : '老師同意這一段後，再繼續寫') : '回答小教練的問題，按 Enter 送出'}" ${off ? 'disabled' : ''}></textarea>
          ${off ? '' : micBtn()}<button class="btn send-btn" data-act="send" ${off || App.busy ? 'disabled' : ''}>送出 ➤</button>
        </div>
      </div>
      <div class="pane paper-pane">
        <div class="pane-head"><h2>📝 我的稿紙</h2>${wordMeter(words, goal)}</div>
        ${gateOn() && gateState(st, 4) !== 'none' ? `<div class="room-gate">${teacherBox(4)}</div>` : ''}
        <div class="paper-body">
          <input type="text" class="essay-title" data-bind="room.essayTitle" value="${esc(r.essayTitle)}" aria-label="作文題目">
          ${P.map((p, i) => `<div class="para-box" style="--pc:${col[i]}"><label><span class="pn">${i + 1}</span>${esc(p.role)}${paraGateOn() ? PARA_BADGE[paraState(i)] : ''}</label>${canRedo(i) ? `<button class="redo-link" data-act="reopen" data-i="${i}">🔁 回寫作室加細節</button>` : ''}
            <textarea class="paper-text" data-bind="room.paper.${i}" data-paper="${i}" ${paraGateOn() && i > at ? 'readonly' : ''} placeholder="${i < r.idx ? '' : paraGateOn() && i > at ? '老師同意前一段後，就可以寫這一段。' : '在寫作室聊完這一段，整理好就會出現在這裡。'}">${esc(r.paper[i] || '')}</textarea>${paraLine(i)}</div>`).join('')}
        </div>
        ${allFilled ? `<div id="reviseBox">${(reviseSnapshot(st), reviseHTML(st))}</div>` : ''}
        ${r.review ? `<div class="review-card">${reviewHTML(r.review)}</div>` : ''}
        <div class="paper-foot">
          ${aiOff() ? '' : `<button class="btn orange" data-act="review" ${allFilled && !App.busy ? '' : 'disabled'}>${App.busy === 'review' ? '<span class="spinner"></span>小教練看作文中…' : '🌟 請小教練看作文'}</button>`}
          <button class="btn" data-act="submit" ${allFilled ? '' : 'disabled'}>${gateOn() ? '📮 交給老師看' : '📤 交給老師'}</button>
          <button class="btn plain" data-act="download" ${words ? '' : 'disabled'}>💾 下載</button>
        </div>
      </div>
    </section>`;
}

/* 字數星星進度：一半一顆星、達到目標兩顆星 */
function wordMeter(words, goal) {
  const pct = Math.min(100, Math.round(words / goal * 100));
  return `<div class="wc" title="目標 ${goal} 字"><div class="wc-track"><div class="wc-bar ${pct >= 100 ? 'full' : ''}" id="wcBar" style="width:${pct}%"></div>
    <span class="star half ${pct >= 50 ? 'lit' : ''}" id="wcHalf">⭐</span><span class="star goal ${pct >= 100 ? 'lit' : ''}" id="wcGoal">🌟</span></div><span id="wcText"><b>${words}</b>／${goal} 字</span></div>`;
}

function chatHTML() {
  const st = App.state, r = st.room, P = paras();
  let html = '';
  r.chats.forEach((list, i) => {
    if (!list.length) return;
    html += `<div class="divider"><span>── 第 ${i + 1} 段・${esc(P[i] ? P[i].role : '')} ──</span></div>`;
    list.forEach(m => {
      if (m.who === 'ai') html += `<div class="msg-row">${mascot('ava')}<div class="msg ai">${esc(m.text)}${sayBtn(m.text)}${m.focus ? `<span class="focus">🎯 ${esc(m.focus)}</span>` : ''}</div></div>`;
      else if (m.who === 'me') html += `<div class="msg me">${esc(m.text)}</div>`;
      else if (m.who === 'warn') html += `<div class="msg warn">🙅 ${esc(m.text)}</div>`;
      else html += `<div class="msg sys">${esc(m.text)}</div>`;
    });
  });
  if (App.busy === 'room_turn') html += `<div class="msg-row">${mascot('ava', 'wow')}<div class="msg ai thinking"><span class="dots"><i></i><i></i><i></i></span>小教練想一想…</div></div>`;
  return html;
}

function composeDraft(i) {
  const r = App.state.room, redo = r.redo && r.redo.i === i;
  const mine = chatOf(i).slice(redo ? r.redo.from : 0).filter(m => m.who === 'me' && !m.cheat && !m.hint).map(m => {
    const t = m.text.trim(); return /[。！？」…]$/.test(t) ? t : t + '。';
  }).join('');
  return redo ? (r.paper[i] || '') + mine : mine;
}

function composerHTML() {
  const r = App.state.room, i = r.idx;
  if (i >= paras().length) return '';
  if (paraWaiting()) return paraBox(i);
  if (!r.ready[i]) return '';
  const toTeacher = paraGateOn() && (!r.redo || paraState(i) === 'redo');
  if (!App.editingCompose) return `<div class="composer ready"><p><b>⭐ 太棒了！這一段的材料夠了！</b></p>
      <div class="btn-row"><button class="btn orange" data-act="compose">📝 整理成一段</button><span class="note">也可以繼續回答，多加一點細節。</span></div></div>`;
  return `<div class="composer"><p>✏️ ${r.redo ? '這是稿紙上原本的段落，加上你剛剛補充的話。' : '這是你剛剛說的話。'}讀一讀，把它改成<b>通順的一段</b>：可以調換順序、加字、刪字。</p>
    <textarea id="composeText">${esc(composeDraft(i))}</textarea>
    <div class="btn-row" style="margin-top:8px"><button class="btn orange" data-act="toPaper">${toTeacher ? '📮 送到稿紙，交給老師看' : '送到稿紙 ➜'}</button><button class="btn plain" data-act="composeCancel">再聊一下</button></div></div>`;
}

function reviewHTML(rv) {
  return `<div class="ai-card analysis"><h4>🌟 小教練看完你的作文${sayBtn()}</h4>
    <div class="kv"><b>寫得好</b><ul>${(rv.good || []).map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>
    <div class="kv"><b>可以再改</b><ul>${(rv.improve || []).map(x => `<li><b>${esc(x.where)}</b>：${esc(x.tip)}</li>`).join('')}</ul></div>
    ${(rv.words || []).length ? `<div class="kv"><b>小提醒</b><ul>${rv.words.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
    <div>💪 ${esc(rv.cheer)}</div></div>`;
}

/* 稿紙依內容自動長高（一行 30px，對齊方格） */
function autoGrow(el) { el.style.height = 'auto'; el.style.height = Math.max(94, Math.ceil((el.scrollHeight - 4) / 30) * 30 + 4) + 'px'; }

function afterRoomRender() {
  document.querySelectorAll('.kid .paper-text').forEach(autoGrow);
  const s = $('#chatStream'); if (s) s.scrollTop = s.scrollHeight;
  const r = App.state.room;
  if (!r.started && !App.busy) { r.started = true; openParagraph(); }
}

function refreshChat() {
  const c = $('#composerBox'); if (c) c.innerHTML = composerHTML();   // 先放提醒框，再捲到底，最後一則才不會被擋住
  const s = $('#chatStream'); if (s) { s.innerHTML = chatHTML(); s.scrollTop = s.scrollHeight; }
  const st = App.state, done = st.room.idx >= paras().length || paraWaiting();
  document.querySelectorAll('[data-act="send"],[data-act="hint"]').forEach(b => { b.disabled = !!App.busy || done; });
}

function roomPayload(latest) {
  const st = App.state, r = st.room, i = r.idx, p = paras()[i];
  const redo = !!(r.redo && r.redo.i === i);
  const hist = chatOf(i).slice(redo ? r.redo.from : 0).filter(m => m.who === 'ai' || (m.who === 'me' && !m.cheat)).map(m => (m.who === 'ai' ? '小教練：' : '學生：') + m.text);
  if (latest && hist.length && hist[hist.length - 1] === '學生：' + latest) hist.pop();
  return { genreLabel: genreLabel(st.s2.genre, st.s2.sub, st.band), idx: i, total: paras().length, role: p.role, hint: p.hint, plan: p.plan,
    prev: r.paper.slice(0, i).map((t, k) => `第${k + 1}段：${t}`).join('\n'), history: hist.join('\n'), latest: latest || '',
    redo, current: redo ? (r.paper[i] || '') : '' };
}

async function openParagraph() {
  const st = App.state, r = st.room;
  if (r.idx >= paras().length) return;
  App.busy = 'room_turn'; refreshChat();
  let msg;
  try {
    const d = await askAI('room_turn', roomPayload(''));
    msg = { who: 'ai', text: d.reply, focus: '' };
  } catch (e) {
    msg = { who: 'warn', text: '小教練暫時連不上：' + e.message + '。你可以先在稿紙上寫，或等一下按「💡 提示」再試。' };
  }
  if (App.state !== st) return;   // 等回應時已經換人：不要動到下一位學生的畫面
  chatOf(r.idx).push(msg);
  App.busy = ''; sync(); refreshChat();
}

async function sendMsg(isHint) {
  const st = App.state, r = st.room, i = r.idx;
  if (App.busy || i >= paras().length || paraWaiting()) return;
  const box = $('#msgInput');
  const text = isHint ? '' : box.value.trim();
  if (!isHint && !text) return;
  if (!isHint) box.value = '';
  const list = chatOf(i);
  if (!isHint && CHEAT_WORDS.some(w => text.includes(w))) {
    list.push({ who: 'me', text, cheat: true });
    list.push({ who: 'warn', text: '小教練不能幫你寫喔！作文要用你自己的話寫，老師才看得到你的想法。我問你問題，你回答，一句一句就能寫出來 😊' });
    st.counts.cheats++; sync(); refreshChat(); return;
  }
  if (isHint) { list.push({ who: 'me', text: '💡 我想不出來，給我提示', hint: true }); st.counts.helps++; }
  else { list.push({ who: 'me', text }); st.counts.turns++; }
  App.busy = 'room_turn'; refreshChat();
  try {
    const d = await askAI('room_turn', roomPayload(isHint ? '（學生按了「給我提示」，請換一個更簡單、可以用選擇回答的問題）' : text));
    list.push({ who: 'ai', text: d.reply, focus: d.focus || '' });
    if (d.ready) r.ready[i] = true;
  } catch (e) { list.push({ who: 'warn', text: '小教練暫時連不上：' + e.message }); }
  if (App.state !== st) return;   // 等回應時已經換人：不要動到下一位學生的畫面
  App.busy = ''; sync(); refreshChat();
  const b = $('#msgInput'); if (b && window.innerWidth > 960) b.focus();
}

async function toPaper() {
  const st = App.state, r = st.room, i = r.idx;
  const text = ($('#composeText') || {}).value || '';
  if (countChars(text) < 5) return toast('這一段還太短，再整理一下吧！');
  App.editingCompose = false;
  if (r.redo && r.redo.i === i) {
    r.paper[i] = text.trim(); r.ready[i] = true;
    chatOf(i).push({ who: 'sys', text: `✅ 第 ${i + 1} 段已經更新到稿紙！` });
    r.idx = r.redo.back; r.redo = null;
    if (i === r.idx && paraGateOn() && paraState(i) === 'redo') return sendPara(i);   // 老師請他改的那一段：改好直接再送
    if (window.innerWidth <= 960) App.pane = 'paper';
    sync(true); render(); return;
  }
  r.paper[i] = text.trim();
  if (paraGateOn()) return sendPara(i);
  chatOf(i).push({ who: 'sys', text: `✅ 第 ${i + 1} 段已經送到稿紙！` });
  nextPara();
}

/* 老師審核開啟時：寫好一段就交給老師，同意後才能寫下一段 */
function sendPara(i) {
  const st = App.state, r = st.room;
  if (App.busy) return toast('等小教練說完再送喔');
  if (i !== r.idx || !paraGateOn()) return;
  if (countChars(r.paper[i]) < 5) return toast('這一段還太短，再多寫一點吧！');
  r.redo = null; sendGate(st, 41 + i);   // 加細節到一半，直接在稿紙上改好送出也可以
  chatOf(i).push({ who: 'sys', text: `📮 第 ${i + 1} 段已經交給老師了，等老師同意。` });
  App.editingCompose = false; App.pane = 'chat';
  sync(true); render(); toast('📮 已經送給老師了！');
}

function nextPara() {
  const r = App.state.room, i = r.idx;
  App.editingCompose = false; App.pane = 'chat';
  r.idx++;
  if (r.idx >= paras().length) {
    chatOf(i).push({ who: 'sys', text: '🎉 全部段落都寫好了！到稿紙從頭讀一遍，' + (aiOff() ? '照「🔍 自己檢查一下」改一改。' : '改一改，再按「🌟 請小教練看作文」。') });
    if (window.innerWidth <= 960) App.pane = 'paper';
    sync(true); render();
  } else {
    sync(); render();
    openParagraph();
  }
}

async function runReview() {
  const st = App.state, r = st.room;
  if (App.busy) return;
  App.busy = 'review'; render();
  try {
    const essay = paperText(st);
    r.review = await askAI('review', { genreLabel: genreLabel(st.s2.genre, st.s2.sub, st.band), essayTitle: r.essayTitle, essay, words: countChars(essay) });
    sync(true);
  } catch (e) { toast('⚠ ' + e.message, 4000); }
  if (App.state !== st) return;   // 等回應時已經換人：不要動到下一位學生的畫面
  App.busy = ''; render();
}

function updateWordCount() {
  const st = App.state, words = countChars(st.room.paper.join('')), goal = BANDS[st.band].goal, pct = Math.min(100, Math.round(words / goal * 100));
  const t = $('#wcText'); if (t) t.innerHTML = `<b>${words}</b>／${goal} 字`;
  const b = $('#wcBar'); if (b) { b.style.width = pct + '%'; b.classList.toggle('full', pct >= 100); }
  const h = $('#wcHalf'), g = $('#wcGoal');
  if (h && pct >= 50 && !h.classList.contains('lit')) { h.classList.add('lit'); toast('⭐ 寫到一半了，加油！'); }
  if (g && pct >= 100 && !g.classList.contains('lit')) { g.classList.add('lit'); toast('🌟 達到目標字數了！'); }
  if (h && pct < 50) h.classList.remove('lit');
  if (g && pct < 100) g.classList.remove('lit');
  const allFilled = roomFinished(); refreshParaLine();
  document.querySelectorAll('[data-act="review"],[data-act="submit"]').forEach(x => { x.disabled = !allFilled || !!App.busy; });
  const d = $('[data-act="download"]'); if (d) d.disabled = !words;
}

function downloadEssay() {
  const st = App.state;
  const body = `${st.room.essayTitle}\n\n` + st.room.paper.filter(Boolean).map(p => '　　' + p.trim()).join('\n') + `\n\n（${st.seat} 號｜${genreLabel(st.s2.genre, st.s2.sub, st.band)}｜${countChars(st.room.paper.join(''))} 字）\n`;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\uFEFF' + body], { type: 'text/plain;charset=utf-8' }));
  a.download = `${st.seat}號_${st.room.essayTitle || '作文'}.txt`; a.click();
}

/* ---------- 完成頁 ---------- */
function viewDone() {
  const st = App.state, r = st.room, words = countChars(r.paper.join(''));
  const goal = BANDS[st.band].goal;
  const badges = [[1, '讀懂題目'], [2, '選好文體'], [3, '排好段落'], [4, '寫完作文']].map(([n, t]) => ({ icon: STAGE_META[n].icon, t, on: true }))
    .concat([{ icon: '🔍', t: '自己檢查修改', on: !!st.revise && (st.revise.checks.length >= reviseSelf(st).length || reviseChanged(st).length > 0) },
      { icon: '🌟', t: `達到 ${goal} 字`, on: words >= goal }, { icon: '💪', t: '沒有要求代寫', on: !st.counts.cheats }]);
  const stars = badges.filter(b => b.on).length;
  const essayCard = `<div class="card"><div class="essay-title">${esc(r.essayTitle)}</div><div class="essay-view">${r.paper.filter(Boolean).map(p => `<p>${esc(p)}</p>`).join('')}</div></div>`;
  const g4 = gateOn() ? gateState(st, 4) : 'ok', lr4 = lastReview(st, 4);
  if (g4 !== 'ok') {   // 老師審核：等老師看，或老師請你再改
    return `<div class="done-grid"><div class="card done-card">
      ${g4 === 'redo' ? `<div class="trophy">📝</div><h1>老師請你再改一改</h1>${teacherCard(lr4, 'redo')}
          <div class="btn-row"><button class="btn orange big" data-act="goto" data-n="4">✏️ 回稿紙修改</button></div>`
        : `<div class="trophy">📮</div><h1>作文已經交給老師了！</h1><p class="muted">老師看完會給你星星和意見。${API.demo ? '（示範模式：到老師專區就能審核）' : ''}</p>
          <div class="btn-row"><button class="btn orange" data-act="gateCheck">🔄 看看老師看完了沒</button></div>`}
      <div class="btn-row"><button class="btn ghost" data-act="goto" data-n="4">✏️ 回稿紙看看</button><button class="btn plain" data-act="download">💾 下載作文</button><a class="btn plain" href="#wall">📚 去作品牆看看</a><button class="btn plain" data-act="home">👋 換下一位同學</button></div>
    </div>${essayCard}</div>`;
  }
  if (!App.cheered) { App.cheered = true; setTimeout(confetti, 200); }
  return `<div class="done-grid">
    <div class="card done-card"><div class="trophy">🏆</div><h1>太棒了！你完成了一篇作文！</h1>
      ${gateOn() && lr4 ? `<div class="t-box ok"><div class="t-head"><span class="t-ava">👩‍🏫</span><b>老師給你的話</b></div>${teacherCard(lr4, 'ok')}</div>` : `<p class="muted">${API.demo ? '（示範模式：作品存在這台電腦的老師專區）' : '老師可以看到你的作文和寫作過程。'}</p>`}
      <div class="star-line" aria-label="得到 ${stars} 顆星">${badges.map(b => `<span class="${b.on ? 'on' : ''}">⭐</span>`).join('')}</div>
      <div class="badges">${badges.map(b => `<div class="badge2 ${b.on ? 'on' : ''}"><span>${b.icon}</span>${esc(b.t)}</div>`).join('')}</div>
      <div class="stat-row"><div class="stat"><b>${words}</b><span>字數</span></div><div class="stat"><b>${paras().length}</b><span>段落</span></div>
        <div class="stat"><b>${st.counts.turns}</b><span>回答小教練</span></div><div class="stat"><b>${st.counts.helps}</b><span>用了提示</span></div></div>
      ${r.review ? reviewHTML(r.review) : ''}
      <div class="btn-row"><button class="btn ghost" data-act="goto" data-n="4">✏️ 回稿紙修改</button><button class="btn plain" data-act="download">💾 下載作文</button><a class="btn plain" href="#wall">📚 去作品牆看看</a><button class="btn plain" data-act="home">👋 換下一位同學</button></div>
    </div>${essayCard}
  </div>`;
}

/* ---------- 事件 ---------- */
function setPath(obj, path, val) {
  const ks = path.split('.'); let o = obj;
  for (let i = 0; i < ks.length - 1; i++) o = o[ks[i]];
  o[ks[ks.length - 1]] = val;
}

const ACTIONS = {
  seat: a => { App.pick.seat = a.dataset.v; render(); },
  band: a => { App.pick.band = a.dataset.v; App.pick.aid = ''; render(); },
  topic: a => { App.pick.aid = a.dataset.v; render(); },
  restart: () => { if (confirm('確定要從頭開始嗎？上次寫的內容會清掉。')) { LS.del(stateKey(App.pick.seat, App.pick.aid)); render(); } },
  begin: () => {
    const pk = App.pick, cfg = App.cfg;
    const band = cfg.assignments && cfg.assignments.length ? cfg.band : pk.band;
    const asg = assignmentsFor(cfg, band).find(a => a.id === pk.aid);
    if (!pk.seat || !asg) return;
    App.state = LS.get(stateKey(pk.seat, asg.id), null) || newState(pk.seat, asg, band);
    App.pane = 'chat'; App.editingCompose = false;
    if (App.state.stage === 4) App.state.room.started = App.state.room.chats.some(c => c.length) || App.state.room.started;
    sync(true); render(); window.scrollTo(0, 0);
    syncReviews().then(ch => { if (ch) onReviewChange(); });
  },
  home: () => { saveLocal(); App.state = null; App.busy = ''; LS.del('wc_current'); App.pick.aid = ''; render(); },
  goto: a => { const n = +a.dataset.n; if (n === 4 && App.state.stage === 5) { App.state.stage = 4; render(); return; } enterStage(n); },
  mark: a => {
    const s = App.state.s1, i = +a.dataset.i; s.marks[i] = !s.marks[i];
    const chars = [...App.state.title]; const words = []; let cur = '';
    chars.forEach((c, k) => { if (s.marks[k]) cur += c; else if (cur) { words.push(cur); cur = ''; } });
    if (cur) words.push(cur);
    s.keywords = words.join('、');
    a.classList.toggle('on', !!s.marks[i]); $('#kw').value = s.keywords; afterInput();
  },
  genre: a => { const s = App.state.s2; s.genre = a.dataset.v; if (s.genre !== 'practical') s.sub = ''; render(); afterInput(); },
  sub: a => { App.state.s2.sub = a.dataset.v; render(); afterInput(); },
  comment: a => runStageAI(+a.dataset.n, 'comment'),
  analysis: a => runStageAI(+a.dataset.n, 'analysis'),
  skip: a => { App.state['s' + a.dataset.n].skipped = true; runStageAI(+a.dataset.n, 'analysis'); },
  next: () => { const st = App.state; if (gateOn() && st.stage <= 3 && gateState(st, st.stage) !== 'ok') return toast('要等老師同意，才能到下一站喔'); enterStage(st.stage + 1); },
  gateSend: a => {
    const st = App.state, n = +a.dataset.n; if (n <= 3 && !stageReady(n)) return;
    sendGate(st, n);
    sync(true); if (n <= 3) refreshCoach(n); else render(); schedulePoll(); toast('📮 已經送給老師了！');
  },
  gateCheck: async () => { if (await syncReviews()) onReviewChange(); else toast('老師還在看，等一下再來看看'); schedulePoll(); },
  send: () => sendMsg(false),
  hint: () => sendMsg(true),
  compose: () => { App.editingCompose = true; refreshChat(); const t = $('#composeText'); if (t) t.focus(); },
  composeCancel: () => { App.editingCompose = false; refreshChat(); },
  toPaper: () => toPaper(),
  paraSend: a => sendPara(+a.dataset.i),
  paraNext: () => { const r = App.state.room; if (!App.busy && !r.redo && paraState(r.idx) === 'ok') nextPara(); },
  pane: a => { App.pane = a.dataset.v; render(); },
  reopen: a => {
    const r = App.state.room, i = +a.dataset.i;
    if (App.busy || r.redo || !countChars(r.paper[i])) return;
    r.redo = { i, back: r.idx, from: chatOf(i).length };
    r.idx = i; r.ready[i] = false; App.editingCompose = false; App.pane = 'chat';
    chatOf(i).push({ who: 'sys', text: `🔁 回到第 ${i + 1} 段，再多加一些細節吧！` });
    render(); openParagraph();
  },
  review: () => runReview(),
  submit: () => {
    if (!roomFinished()) return;
    if (!confirm(gateOn() ? '確定要把作文交給老師看嗎？老師看完會給你星星和意見。' : '確定要繳交給老師嗎？繳交後還是可以回來修改。')) return;
    const st = App.state; App.cheered = false; st.submitted = true; st.submittedAt = st.submittedAt || Date.now(); st.stage = 5;
    if (gateOn()) sendGate(st, 4); st.maxStage = 5; sync(true); render(); window.scrollTo(0, 0);
  },
  download: () => downloadEssay(),
  rvCheck: a => {
    const rv = App.state.revise; if (!rv) return;
    const i = +a.dataset.i, k = rv.checks.indexOf(i);
    if (k >= 0) rv.checks.splice(k, 1); else rv.checks.push(i);
    rv.checks.sort((x, y) => x - y); refreshRevise(); sync();
    if (rv.checks.length === reviseSelf(App.state).length && k < 0) toast('👍 全部檢查完了！');
  },
  rvDiff: () => { App.showDiff = !App.showDiff; refreshRevise(); },
  say: a => Voice.say(a.dataset.say != null ? a.dataset.say : (a.closest('.ai-card, .bubble, .msg') || a.parentElement).innerText, a),
  mic: a => Mic.toggle(a, $('#msgInput')),
  starter: a => {
    const el = document.querySelector(`[data-bind="${a.dataset.path}"]`); if (!el) return;
    const v = a.dataset.v;
    if (!el.value.includes(v)) el.value = el.value.trim() ? el.value.replace(/\s+$/, '') + (/[。！？]$/.test(el.value.trim()) ? '' : '，') + v : v;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.focus(); el.setSelectionRange(el.value.length, el.value.length);
  },
  idea: a => {
    const box = $('#msgInput'); if (!box || box.disabled) return;
    const v = a.dataset.v, cur = box.value.replace(/\s+$/, '');
    box.value = cur ? cur + (/[。！？，」]$/.test(cur) ? '' : '，') + v : v;
    box.focus(); box.setSelectionRange(box.value.length, box.value.length);
  },
};

function afterInput() {
  const st = App.state; if (!st) return;
  if (st.stage <= 3) refreshTasks();
  if (st.stage <= 3) {
    // 只更新右側面板，不重畫左側（避免輸入時游標跳走）
    const was = $('#coach') && $('#coach').dataset.ready;
    const now = String(stageReady(st.stage));
    if (was !== now || !$('#coach').dataset.ready) { refreshCoach(st.stage); $('#coach').dataset.ready = now; }
    const nb = $('[data-act="next"]'); if (nb) nb.disabled = !stageReady(st.stage);
  }
  if (st.stage === 4) { updateWordCount(); refreshRevise(); }
  sync();
}

/* 稿紙改動時更新檢核卡（只換檢核卡，不動稿紙，游標不會跳） */
function refreshRevise() {
  const st = App.state, all = roomFinished();
  let box = $('#reviseBox');
  if (all && !box) { reviseSnapshot(st); ($('.review-card') || $('.paper-foot')).insertAdjacentHTML('beforebegin', '<div id="reviseBox"></div>'); box = $('#reviseBox'); }
  if (box) box.innerHTML = all ? reviseHTML(st) : '';
}

document.addEventListener('click', e => {
  const a = e.target.closest('[data-act]');
  if (!a || a.disabled) return;
  const f = ACTIONS[a.dataset.act] || Teacher.actions[a.dataset.act] || Wall.actions[a.dataset.act];
  if (f) { e.preventDefault(); f(a, e); }
});
document.addEventListener('input', e => {
  const el = e.target;
  if (el.dataset.bind && App.state) { setPath(App.state, el.dataset.bind, el.value); afterInput(); }
  if (el.classList.contains('paper-text')) autoGrow(el);
});
document.addEventListener('keydown', e => {
  if (e.target.id === 'msgInput' && e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); sendMsg(false); }
});

/* ======================================================================
   老師專區
   ====================================================================== */
const Teacher = {
  pin: sessionStorage.getItem('wc_pin') || '', authed: false, rows: [], cfg: null, saved: '', sheetUrl: '', loading: false, aiReady: true,
  AUTO_SEC: 30, seq: 0, polling: 0, pollAt: 0, at: 0, fail: '', stale: false, autoStop: false,   // 自動更新，見 tick()

  /* 分區：網址 #teacher＝首頁，#teacher/settings 等＝其他區；登入前只有首頁 */
  ZONES: [['home', '🏠', '首頁'], ['settings', '⚙️', '設定'], ['review', '📮', '審核'], ['monitor', '📊', '分析監控'], ['works', '📚', '作品']],
  open() { return API.demo || this.authed; },
  zone() { const z = location.hash.split('/')[1] || 'home'; return this.open() && this.ZONES.some(x => x[0] === z) ? z : 'home'; },

  async show(force) {
    if ($('#tmain') && !force) {   // 只是換區：不重新登入，設定區還沒儲存的修改先留著
      if (this.loading) return;
      if (this.cfg) this.readCfg(); this.draw(); window.scrollTo(0, 0); return;
    }
    $('#app').className = '';
    $('#app').innerHTML = `<header class="topbar t-top"><div class="brand">✏️ 寫作引導小教練｜老師專區</div><div class="top-right" id="ttop"></div></header><nav class="t-nav" id="tnav" aria-label="老師專區分區"></nav><main class="teacher" id="tmain"><div class="boot">載入中…</div></main>`;
    if (API.demo || this.pin) await this.login(true);
    else this.draw();
  },

  async login(silent) {
    this.loading = true;
    try {
      const r = await API.call('t_login', { pin: this.pin });
      this.authed = true; this.autoStop = false; this.sheetUrl = r.sheetUrl || ''; sessionStorage.setItem('wc_pin', this.pin);
      const c = await API.call('config'); this.setCfg(c.config); this.aiReady = c.aiReady !== false; this.ver = App.ver = c.ver || 1;
      await this.load(true);
    } catch (e) {
      this.authed = false; if (!silent) toast('⚠ ' + e.message, 4000);
      sessionStorage.removeItem('wc_pin');
    }
    this.loading = false; this.draw();
  },

  /* 已儲存的設定另外記一份，用來判斷「有沒有還沒儲存的修改」（AI 開關是按下就存，不算） */
  cfgKey(c) { return JSON.stringify([c.className || '', c.band, +c.seats, gateOn(c), (c.assignments || []).map(a => [a.id, a.title, a.desc])]); },
  setCfg(c) { this.cfg = c; this.saved = this.cfgKey(c); },
  dirty() { return !!this.cfg && this.cfgKey(this.cfg) !== this.saved; },
  saveState() { return this.dirty() ? '<b class="dirty">● 有修改還沒儲存</b>' : '<span class="muted">✓ 設定都已儲存</span>'; },

  /* auto＝自動更新：不讀作品牆，有一項讀不到就整份不用（免得把審核過的又列成待審） */
  async load(quiet, auto) {
    const my = ++this.seq, p = { pin: this.pin }, g = {}; let err = '';
    this.polling++; this.pollAt = Date.now(); this.autoNote();
    try { g.rows = (await API.call('t_list', p)).rows || []; }
    catch (e) { err = e.message; if (!quiet) toast('⚠ ' + err, 4000); }
    if (!auto) try { g.wall = (await API.call('wall')).pub || []; } catch (e) { /* 舊後端沒有作品牆 */ }
    if (!err) try { g.reviews = (await API.call('t_reviews', p)).reviews || {}; } catch (e) { if (auto) err = e.message; }
    this.polling--;
    if (my !== this.seq) return false;   // 讀取的時候又送出審核或重新讀取：這一份是舊的，不用
    this.at = Date.now(); this.fail = err;
    if (/密碼/.test(err)) this.autoStop = true;   // 密碼換了就停，一直試會被後端當成猜密碼而鎖住
    if (!(auto && err)) Object.assign(this, g);
    this.wall = this.wall || []; this.reviews = this.reviews || {};
    return !err;
  },

  /* ---------- 自動更新：審核區、分析監控區每 30 秒一次 ----------
     開著視窗（正在審核、看學生紀錄）、正在選題目、網頁在背景時暫停；結束後若已超過 30 秒，就馬上更新 */
  autoOn() { const z = this.zone(); return (z === 'review' || z === 'monitor') && location.hash.startsWith('#teacher') && !!$('#tmain') && this.open() && !this.loading; },
  autoBusy() { const a = document.activeElement; return document.hidden || !$('#modal').hidden || !!(a && a.closest('#tmain select, #tmain input, #tmain textarea')); },
  tick() {
    if (!this.autoOn()) return;
    const reading = this.polling > 0 && Date.now() - this.pollAt < 60000;   // 超過一分鐘沒回應就當作斷線，再試一次
    if (!this.autoBusy()) {
      if (this.stale) this.redraw();
      if (!reading && !this.autoStop && Date.now() - this.at >= this.AUTO_SEC * 1000) this.refresh();
    }
    this.autoNote();
  },
  async refresh() {
    const sig = () => JSON.stringify([this.rows, this.reviews]), before = sig();
    await this.load(true, true);
    if (sig() !== before) this.stale = true;
    if (this.stale && this.autoOn() && !this.autoBusy()) this.redraw();
    this.autoNote();
  },
  /* 重畫時保留捲動位置和鍵盤焦點 */
  redraw() {
    const y = window.scrollY, a = document.activeElement, d = a && a.closest('#tmain') ? a.dataset : {};
    const sel = d.act ? `#tmain [data-act="${d.act}"]` + ['k', 'n'].map(x => d[x] ? `[data-${x}="${CSS.escape(d[x])}"]` : '').join('') : '';
    const left = [...document.querySelectorAll('#tmain .tbl-wrap')].map(e => e.scrollLeft);
    this.draw();
    document.querySelectorAll('#tmain .tbl-wrap').forEach((e, i) => { e.scrollLeft = left[i] || 0; });
    const f = sel && $(sel); if (f) f.focus({ preventScroll: true });
    window.scrollTo(0, y);
  },
  autoText() {
    if (this.autoStop) return '⚠ 自動更新已停止：教師密碼不正確，請登出後重新登入';
    if (this.polling > 0) return '更新中…';
    const z = n => String(n).padStart(2, '0'), t = new Date(this.at);
    return (this.fail ? `⚠ 更新失敗，${this.AUTO_SEC} 秒後再試` : `每 ${this.AUTO_SEC} 秒自動更新`) + (this.at ? `・${this.fail ? '剛才' : '上次'} ${z(t.getHours())}:${z(t.getMinutes())}:${z(t.getSeconds())}` : '');
  },
  autoNote() { const e = $('#autoNote'), t = this.autoText(); if (e && e.textContent !== t) { e.textContent = t; e.classList.toggle('bad', this.autoStop || !!this.fail); } },

  draw() {
    const m = $('#tmain'); if (!m) return;
    const z = this.zone(); this.stale = false;
    $('#ttop').innerHTML = `${API.demo ? '<span class="chip demo">示範模式</span>' : this.authed ? `<span class="chip">已登入${this.cfg && this.cfg.className ? '：' + esc(this.cfg.className) : ''}</span>` : ''}
      ${this.open() && this.sheetUrl ? `<a class="link-btn" href="${esc(this.sheetUrl)}" target="_blank" rel="noopener">開啟試算表</a>` : ''}
      ${!API.demo && this.authed ? '<button class="link-btn" data-act="tLogout">登出</button>' : ''}<a class="link-btn" href="#" data-act="tBack">← 回學生畫面</a>`;
    this.drawNav(z);
    m.innerHTML = { home: () => this.homeZone(), settings: () => this.settingsZone(), review: () => this.reviewZone(), monitor: () => this.monitorZone(), works: () => this.worksZone() }[z]();
  },

  drawNav(z) {
    const wait = this.open() ? Review.pending(this).length : 0;
    $('#tnav').innerHTML = this.ZONES.map(([k, ic, nm]) => {
      if (k !== 'home' && !this.open()) return `<span class="t-tab locked" aria-disabled="true" title="輸入教師密碼後就能使用"><i>🔒</i>${nm}</span>`;
      const mark = k === 'review' && wait ? `<em aria-label="${wait} 件等審核">${wait}</em>` : k === 'settings' && this.dirty() ? '<em class="dot" aria-label="有修改還沒儲存"></em>' : '';
      return `<a class="t-tab ${k === z ? 'on' : ''}" href="#teacher${k === 'home' ? '' : '/' + k}" ${k === z ? 'aria-current="page"' : ''}><i>${ic}</i>${nm}${mark}</a>`;
    }).join('');
  },

  zoneHead(title, note, refresh, extra = '') {
    return `<div class="z-head"><div><h1>${title}</h1><p class="muted">${note}</p></div>${refresh ? `<div class="z-tools">${refresh === 'auto' ? `<span class="auto-note ${this.autoStop || this.fail ? 'bad' : ''}" id="autoNote">${this.autoText()}</span>` : ''}<button class="btn ghost sm" data-act="tRefresh">↻ 重新整理</button></div>` : ''}${extra}</div>`;
  },

  /* 首頁右上角的版本：網頁版本隨時看得到；後端版本要登入後才知道 */
  verTag() {
    const be = API.demo || !this.authed ? '' : this.ver >= BACKEND_LATEST ? `<span>後端第 ${this.ver} 版（最新）</span>` : `<span class="old">⚠ 後端第 ${this.ver} 版，最新是第 ${BACKEND_LATEST} 版</span>`;
    return `<div class="ver-tag"><span>網頁版本 <b>${APP_VERSION}</b></span>${be}</div>`;
  },

  /* ---------- 首頁：連線、登入、學生入口、使用說明 ---------- */
  homeZone() {
    const url = `<div class="form-row"><span>後端網址</span><div class="copy-box"><input type="url" id="apiUrl" placeholder="https://script.google.com/macros/s/…/exec" value="${esc(API.url)}">
        <button class="btn sm" data-act="tConnect">${API.demo ? '連線' : '更新'}</button>${API.demo ? '' : '<button class="btn plain sm" data-act="tDisconnect">改回示範</button>'}</div></div>`;
    let left;
    if (API.demo) {
      const has = this.rows.some(r => /"demo":true/.test(String(r.state || '')));
      left = `<h2>🧪 示範模式</h2><p>不用密碼，直接點上面的分區就能試用。AI 回應由內建規則產生，資料只存在這台電腦。</p>
        <div class="btn-row"><button class="btn ${has ? 'ghost' : ''}" data-act="tDemoLoad">載入示範班級資料</button>${has ? '<button class="btn plain" data-act="tDemoClear">清除示範資料</button>' : ''}</div>
        <h3>連接自己的後端</h3><p class="small muted">要收回全班作文、使用真的 AI，請照下面「使用說明」的「如何部署」建立後端，再把網址貼在這裡。</p>${url}`;
    } else if (!this.authed) {
      left = `<h2>🔑 老師登入</h2><p class="small muted">輸入在試算表選單「寫作教練 → ② 設定教師密碼」設定的那一組。</p>
        <div class="copy-box t-login"><input type="password" id="pinInput" placeholder="教師密碼" aria-label="教師密碼"><button class="btn" data-act="tLogin">進入</button></div>
        <h3>連線</h3>${url}`;
    } else {
      const n = Review.pending(this).length;
      left = `<h2>✅ 已登入</h2><p>${n ? `有 <b>${n}</b> 件作業等你審核。` : '目前沒有等待審核的作業。'}</p>
        <div class="btn-row"><a class="btn" href="#teacher/review">📮 到審核區</a><a class="btn ghost" href="#teacher/settings">⚙️ 到設定區</a></div><h3>連線</h3>${url}`;
    }
    return `${this.zoneHead('首頁', API.demo ? '試用、連線和使用說明' : '登入、學生入口和使用說明', false, this.verTag())}
      <div class="t-grid"><div class="card">${left}</div><div class="card"><h2>📱 學生入口</h2>${StudentQR.rows()}</div></div>${Guide.card()}`;
  },

  /* ---------- 設定區 ---------- */
  settingsZone() {
    return `${this.zoneHead('設定區', 'AI 開關、班級設定、作文題目和換班')}${this.aiCard()}${this.cfgCards()}${ClassData.card(this)}`;
  },

  /* ---------- 審核區 ---------- */
  reviewZone() {
    return `${this.zoneHead('審核區', '看學生送來的每一站，給意見，決定能不能往下走', 'auto')}${Review.queueCard(this)}${Review.statusCard(this)}`;
  },

  /* ---------- 分析監控區 ---------- */
  monitorZone() {
    return `${this.zoneHead('分析監控區', '全班寫到哪裡、花多少時間、誰需要幫忙', 'auto')}${this.kpiCard()}${Insight.card(this)}${this.tableCard()}`;
  },

  /* ---------- 作品區：已繳交的作文、作品牆、匯出 ---------- */
  worksZone() {
    const T = Insight.topics(this), head = this.zoneHead('作品區', '讀已繳交的作文、挑選作品牆、匯出 Word', true);
    const R = this.rows.filter(r => String(r.aid) === Insight.aid && r.status === '已繳交').sort((a, b) => (+a.seat) - (+b.seat));
    const on = R.filter(r => (this.wall || []).includes(r.seat + '|' + r.aid)).length;
    return `${head}<div class="card"><div class="flow-head"><h2>📚 已繳交的作文 <span class="q-count">${R.length}</span></h2><div class="flow-tools">${T.all.length ? Insight.picker(T) + '<button class="btn sm" data-act="tWord">📄 匯出全班作文（Word）</button>' : ''}<a class="btn plain sm" href="#wall">開啟作品牆</a></div></div>
      ${R.length ? `<p class="small muted">按「☆ 放上去」，作文就會出現在班級作品牆，學生可以讀全文、送貼紙。目前這個題目有 ${on} 篇在牆上。</p>
      <div class="tbl-wrap"><table><thead><tr><th>座號</th><th>作文題目</th><th>文體</th><th>字數</th><th>作品牆</th><th>更新</th><th></th></tr></thead><tbody>${R.map(r => { const k = esc(r.seat + '|' + r.aid); return `<tr><td>${esc(r.seat)}</td><td>${esc(r.essayTitle || r.title)}</td><td>${esc(r.genre)}</td><td>${esc(r.words)}</td><td>${this.wallBtn(r)}</td><td class="small">${esc(r.updated)}</td>
        <td><button class="btn ghost sm" data-act="tView" data-k="${k}">讀作文</button> <button class="btn plain sm" data-act="tWordOne" data-k="${k}">Word</button></td></tr>`; }).join('')}</tbody></table></div>`
        : `<p class="muted">還沒有學生繳交作文。${API.demo && !this.rows.length ? '可以先到首頁載入示範班級資料。' : ''}</p>`}</div>`;
  },

  /* AI 總開關：按下去就存，不用再按「儲存設定」 */
  aiCard() {
    const key = this.aiReady !== false, on = key && (this.cfg || {}).aiCoach !== false;
    const title = !key ? '還沒設定 AI 金鑰' : on ? 'AI 開啟中' : 'AI 已關閉';
    const text = !key ? '目前不會呼叫 AI，寫作室由內建規則提問。要使用 AI，請到試算表選單「寫作教練 → ① 設定 AI 金鑰」，再重新整理這一頁。'
      : on ? `學生可以請 AI 評論、分析和看作文，寫作室由 AI 提問。${API.demo ? '示範模式的回應由內建規則產生，沒有費用。' : '每次使用都會從你的金鑰計費。'}`
      : `學生看不到 AI 評論和「請小教練看作文」，寫作室改由內建規則提問，不會呼叫 AI。${API.demo ? '' : '金鑰還留著，隨時可以再開啟。'}`;
    return `<div class="card ai-sw ${on ? 'on' : 'off'}"><div><h2>🤖 ${title}</h2><p class="small muted">${text}</p></div>
      ${key ? `<button class="sw" role="switch" aria-checked="${on}" aria-label="AI 功能" data-act="tAi" data-v="${on ? 0 : 1}"><i></i><span>${on ? '開' : '關'}</span></button>` : ''}</div>`;
  },

  cfgCards() {
    const c = this.cfg || { className: '', band: 'mid', seats: 30, assignments: [] };
    const bank = TOPICS.filter(t => t.band === c.band && !c.assignments.some(a => a.id === t.id));
    return `<div class="t-grid"><div class="card"><h2>🏫 班級設定</h2>
      <div class="form-row"><span>班級名稱</span><input type="text" id="cfName" value="${esc(c.className)}" placeholder="例如：四年忠班"></div>
      <div class="form-row"><span>年段</span><select id="cfBand"><option value="mid" ${c.band === 'mid' ? 'selected' : ''}>中年級（三、四年級）</option><option value="high" ${c.band === 'high' ? 'selected' : ''}>高年級（五、六年級）</option></select></div>
      <div class="form-row"><span>座號人數</span><input type="number" id="cfSeats" min="1" max="40" value="${c.seats}"></div>
      <div class="form-row"><span>老師審核</span><label class="tog"><input type="checkbox" id="cfGate" ${gateOn(c) ? 'checked' : ''}> 學生每一站都要老師同意，才能到下一站</label></div></div>
      <div class="card"><h2>📝 作文題目</h2>
      ${c.assignments.length ? c.assignments.map((a, i) => `<div class="asg"><div><b>${esc(a.title)}</b><div class="small muted">${esc(a.desc)}</div></div><button class="btn plain sm" data-act="tDelAsg" data-i="${i}">移除</button></div>`).join('')
        : '<p class="muted small">還沒指派題目：學生會看到內建題庫裡這個年段的題目。</p>'}
      <div class="form-row"><span>從題庫加入</span><div class="copy-box"><select id="cfBank">${bank.map(t => `<option value="${t.id}">${esc(t.title)}</option>`).join('')}</select><button class="btn ghost sm" data-act="tAddBank" ${bank.length ? '' : 'disabled'}>加入</button></div></div>
      <div class="form-row"><span>自己出題</span><input type="text" id="cfTitle" placeholder="題目"></div>
      <div class="form-row"><span></span><div class="copy-box"><input type="text" id="cfDesc" placeholder="題目說明（選填）"><button class="btn ghost sm" data-act="tAddOwn">加入</button></div></div>
      <p class="note">自訂題目一樣可以用 AI 分析；沒有使用 AI 時，自訂題目的分析會比較簡單。</p></div></div>
      <div class="card save-bar"><span id="saveState">${this.saveState()}</span><button class="btn" data-act="tSaveCfg">儲存設定</button></div>`;
  },

  kpiCard() {
    const R = this.rows, n = R.length;
    const sub = R.filter(r => r.status === '已繳交').length;
    const avg = n ? Math.round(R.reduce((a, r) => a + (+r.words || 0), 0) / n) : 0;
    const pct = k => n ? Math.round(R.filter(r => r[k] === true || r[k] === '是').length / n * 100) + '%' : '—';
    return `<div class="card"><h2>👀 全班概況</h2>
      <div class="kpis"><div class="kpi"><b>${n}</b><span>已開始寫的人數</span></div><div class="kpi"><b>${sub}</b><span>已繳交</span></div>
        <div class="kpi"><b>${avg}</b><span>平均字數</span></div><div class="kpi"><b>${R.reduce((a, r) => a + (+r.cheats || 0), 0)}</b><span>代寫攔截次數</span></div></div>
      <h3>選擇「請 AI 看看我的想法」的比例</h3>
      <div class="kpis"><div class="kpi"><b>${pct('c1')}</b><span>題目分析</span></div><div class="kpi"><b>${pct('c2')}</b><span>文體選擇</span></div><div class="kpi"><b>${pct('c3')}</b><span>文章架構</span></div></div></div>`;
  },

  tableCard() {
    const R = this.rows.slice().sort((a, b) => (+a.seat) - (+b.seat) || String(a.aid).localeCompare(String(b.aid)));
    const yn = v => (v === true || v === '是') ? '<td class="ok">✓</td>' : '<td class="no">略過</td>';
    return `<div class="card"><h2>📋 全班寫作進度</h2><div class="tbl-wrap"><table>
      <thead><tr><th>座號</th><th>題目</th><th>文體</th><th>進度</th><th>題目分析<br>請AI評論</th><th>文體選擇<br>請AI評論</th><th>文章架構<br>請AI評論</th><th>回答次數</th><th>提示</th><th>攔截</th><th>字數</th><th>狀態</th><th>更新</th><th></th></tr></thead>
      <tbody>${R.length ? R.map((r, i) => `<tr><td>${esc(r.seat)}</td><td>${esc(r.title)}</td><td>${esc(r.genre)}</td><td>${esc(r.progress)}</td>${yn(r.c1)}${yn(r.c2)}${yn(r.c3)}
        <td>${esc(r.turns)}</td><td>${esc(r.helps)}</td><td>${esc(r.cheats)}</td><td>${esc(r.words)}</td><td><span class="st-pill ${r.status === '已繳交' ? 'done' : ''}">${esc(r.status)}</span></td><td class="small">${esc(r.updated)}</td>
        <td><button class="btn ghost sm" data-act="tView" data-k="${esc(r.seat + '|' + r.aid)}">查看</button></td></tr>`).join('')
        : '<tr><td colspan="14" class="muted">還沒有學生開始寫。</td></tr>'}</tbody></table></div></div>`;
  },

  wallBtn(r) {
    if (r.status !== '已繳交' || !String(r.essay || '').trim()) return '<span class="muted small">—</span>';
    const on = (this.wall || []).includes(r.seat + '|' + r.aid);
    return `<button class="wall-tog ${on ? 'on' : ''}" data-act="tWall" data-k="${esc(r.seat + '|' + r.aid)}" title="${on ? '從作品牆拿下來' : '放上作品牆'}">${on ? '⭐ 已上牆' : '☆ 放上去'}</button>`;
  },

  detail(row) {
    let st = null; try { st = typeof row.state === 'string' ? JSON.parse(row.state) : row.state; } catch (e) { st = null; }
    const sec = (title, mine, s, n) => `<h3>${title}</h3><div class="small">${mine}</div>
      ${s && s.comment ? `<div class="ai-card comment"><b>AI 評論</b>：${esc(s.comment.good)}<ul>${(s.comment.tips || []).map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>` : `<p class="small muted">${s && s.skipped ? '學生選擇略過 AI 評論' : '沒有請 AI 評論'}</p>`}${s && s.analysis ? analysisCard(n, s.analysis) : ''}`;
    const hasEssay = String(row.essay || '').trim().length > 0;
    let html = `<div class="btn-row" style="justify-content:space-between"><h2 style="margin:0">${esc(row.seat)} 號｜${esc(row.title)}</h2>
      <div class="btn-row" style="margin:0">${this.wallBtn(row)}${hasEssay ? `<button class="btn ghost sm" data-act="tWordOne" data-k="${esc(row.seat + '|' + row.aid)}">📄 下載 Word</button>` : ''}<button class="btn plain sm" data-act="tClose">關閉</button></div></div>`;
    html += Review.detailHTML(this, row) + Insight.detailHTML(row) + reviseDetailHTML(st);
    if (st && st.demo) html += `<p class="demo-note">示範資料：虛構同學，只有座號；寫作室對話只記錄次數，${hasEssay ? '作文是示範內容。' : '還沒有繳交作文。'}</p>`;
    if (st && !st.demo) {
      html += sec('① 題目分析', `關鍵詞：${esc(st.s1.keywords)}<br>要寫什麼：${esc(st.s1.meaning)}<br>重點：${esc(st.s1.focus)}`, st.s1, 1);
      html += sec('② 文體選擇', `文體：${esc(genreLabel(st.s2.genre, st.s2.sub, st.band))}<br>理由：${esc(st.s2.reason)}`, st.s2, 2);
      html += sec('③ 文章架構', st.s3.paras.map((p, i) => `第 ${i + 1} 段（${esc(p.role)}）：${esc(p.plan)}`).join('<br>'), st.s3, 3);
      html += `<h3>④ 寫作室對話</h3><div class="chat-stream" style="max-height:340px;border:1px solid var(--line);border-radius:12px">${(st.room.chats || []).map((list, i) => list.length ? `<div class="divider"><span>第 ${i + 1} 段</span></div>` + list.map(m => `<div class="msg ${m.who === 'me' ? 'me' : m.who === 'ai' ? 'ai' : m.who === 'warn' ? 'warn' : 'sys'}">${esc(m.text)}</div>`).join('') : '').join('')}</div>`;
    }
    html += `<h3>作文</h3><div class="essay-title">${esc(row.essayTitle)}</div><div class="essay-view">${String(row.essay || '').split('\n').filter(Boolean).map(p => `<p>${esc(p)}</p>`).join('') || '<p class="muted">還沒寫進稿紙。</p>'}</div>`;
    if (row.review) html += `<h3>AI 回饋</h3><div class="small">${nl2br(row.review)}</div>`;
    const md = $('#modal'); md.innerHTML = `<div class="modal-box">${html}</div>`; md.hidden = false;
  },

  actions: {
    tBack: () => { App.cfg = null; location.hash = ''; },
    tConnect: async () => {
      const u = $('#apiUrl').value.trim();
      if (!/^https:\/\/script\.google\.com\/macros\/s\/.+\/exec$/.test(u)) return toast('請貼上 Apps Script 網頁應用程式的網址（…/exec 結尾）', 4000);
      try {
        const r = await API.post(u, { action: 'config' });
        if (r.app !== 'writing-coach') throw new Error('這個網址不是寫作引導小教練的後端');
        LS.set('wc_api', u); API.url = u; API.demo = false; Teacher.authed = false; Teacher.rows = [];
        toast(r.aiReady ? '✅ 連線成功' : '✅ 連線成功（沒有設定 AI 金鑰，寫作室會用內建規則提問）', 4000);
        Teacher.draw();
      } catch (e) { toast('⚠ ' + e.message, 4000); }
    },
    tDisconnect: () => { if (!confirm('改回示範模式？這台電腦會停止連到後端。')) return; LS.del('wc_api'); API.url = ''; API.demo = true; Teacher.authed = false; Teacher.show(true); },
    tCopy: () => { const i = $('#stuLink'); i.select(); navigator.clipboard.writeText(i.value).then(() => toast('已複製學生連結')); },
    tLogin: async a => {
      Teacher.pin = $('#pinInput').value.trim(); if (!Teacher.pin) return toast('請輸入教師密碼');
      a.disabled = true; a.textContent = '登入中…';
      await Teacher.login(false);
      if (Teacher.authed && location.hash === '#teacher') location.hash = '#teacher/review';   // 登入後直接到審核區
    },
    tLogout: () => { sessionStorage.removeItem('wc_pin'); Object.assign(Teacher, { pin: '', authed: false, rows: [], reviews: {}, cfg: null, saved: '', sheetUrl: '' }); location.hash = '#teacher'; Teacher.draw(); },
    tRefresh: async a => { a.disabled = true; const ok = await Teacher.load(false); Teacher.draw(); if (ok) toast('已更新'); },
    tAddBank: () => { const id = $('#cfBank').value, t = TOPICS.find(x => x.id === id); if (!t) return; Teacher.readCfg(); Teacher.cfg.assignments.push({ id: t.id, title: t.title, desc: t.desc, bank: t.id }); Teacher.draw(); },
    tAddOwn: () => {
      const title = $('#cfTitle').value.trim(); if (!title) return toast('請輸入題目');
      Teacher.readCfg(); Teacher.cfg.assignments.push({ id: 'c' + Date.now().toString(36), title, desc: $('#cfDesc').value.trim(), bank: '' }); Teacher.draw();
    },
    tDelAsg: a => { Teacher.readCfg(); Teacher.cfg.assignments.splice(+a.dataset.i, 1); Teacher.draw(); },
    cBackup: a => ClassData.backup(a),
    cResetOpen: () => ClassData.openReset(),
    cReset: a => ClassData.reset(a),
    cPick: () => $('#cFile').click(),
    tQrBig: () => StudentQR.big(),
    tQrSave: () => StudentQR.save(),
    gCopy: () => Guide.copyCode(),
    tAi: async a => {
      const on = a.dataset.v === '1'; a.disabled = true; Teacher.readCfg();
      try {
        const cur = await API.call('config');   // 以已儲存的設定為底，只改 AI 開關，不會把還沒按「儲存設定」的修改一起存進去
        const r = await API.call('t_setconfig', { pin: Teacher.pin, config: Object.assign({}, cur.config, { aiCoach: on }) });
        App.cfg = r.config; Teacher.cfg.aiCoach = r.config.aiCoach !== false; Teacher.aiReady = cur.aiReady !== false;
        toast((on ? '✅ AI 已開啟' : '✅ AI 已關閉') + '，學生重新整理網頁後生效', 4000);
      } catch (e) { toast('⚠ ' + e.message, 4000); }
      Teacher.draw();
    },
    tSaveCfg: async () => {
      Teacher.readCfg();
      try { const r = await API.call('t_setconfig', { pin: Teacher.pin, config: Teacher.cfg }); Teacher.setCfg(r.config); App.cfg = r.config; toast('✅ 設定已儲存'); Teacher.draw(); }
      catch (e) { toast('⚠ ' + e.message, 4000); }
    },
    tView: a => { const r = Teacher.rows.find(x => x.seat + '|' + x.aid === a.dataset.k); if (r) Teacher.detail(r); },
    tClose: () => { $('#modal').hidden = true; },
    tCsv: () => Insight.csv(Teacher),
    tReview: a => Review.open(Teacher, a.dataset.k, +a.dataset.n),
    tStar: a => { if (!Review.cur) return; Review.cur.score = +a.dataset.v; $('#starPick').innerHTML = Review.starPick(); },
    tChip: a => { const t = $('#rvComment'); if (!t) return; const v = a.dataset.v; if (!t.value.includes(v)) t.value = t.value.trim() ? t.value.trim() + (/[。！？]$/.test(t.value.trim()) ? '' : '。') + v : v; t.focus(); },
    tDecide: a => Review.decide(Teacher, a.dataset.v),
    tWall: async a => {
      const key = a.dataset.k, on = !(Teacher.wall || []).includes(key);
      try {
        const r = await API.call('t_wall', { pin: Teacher.pin, key, on }); Teacher.wall = r.pub || [];
        const open = !$('#modal').hidden; Teacher.draw();
        if (open) { const row = Teacher.rows.find(x => x.seat + '|' + x.aid === key); if (row) Teacher.detail(row); }
        toast(on ? '⭐ 已放上作品牆' : '已從作品牆拿下來');
      } catch (e) { toast('⚠ ' + e.message, 4000); }
    },
    tWord: () => WCDocx.exportClass(Teacher, Insight.aid),
    tWordOne: a => { const r = Teacher.rows.find(x => x.seat + '|' + x.aid === a.dataset.k); if (r) WCDocx.exportOne(Teacher, r); },
    tDemoLoad: async () => {
      if (Object.keys(LS.get('wc_demo_works', {})).some(k => k.endsWith('|m1')) && !confirm('會用 28 人的示範班級資料，取代這台電腦上「我最難忘的一天」的示範紀錄。確定嗎？')) return;
      Insight.demoClass(); Teacher.setCfg(LS.get('wc_demo_config', null) || Teacher.cfg); await Teacher.load(true); Teacher.draw(); toast('已載入示範班級資料（全為虛構）');
    },
    tDemoClear: async () => { Insight.demoClear(); await Teacher.load(true); Teacher.draw(); toast('已清除示範資料'); },
  },

  readCfg() {
    const c = this.cfg || { assignments: [] };
    const band = $('#cfBand') ? $('#cfBand').value : c.band;
    if (band !== c.band) c.assignments = c.assignments.filter(a => !a.bank || TOPICS.find(t => t.id === a.bank).band === band);
    this.cfg = { className: $('#cfName') ? $('#cfName').value.trim() : c.className, band, seats: $('#cfSeats') ? +$('#cfSeats').value || 30 : c.seats, assignments: c.assignments || [],
      gate: $('#cfGate') ? $('#cfGate').checked : gateOn(c), aiCoach: c.aiCoach !== false };
  },
};

/* 設定區：一有修改就提醒還沒儲存 */
document.addEventListener('input', e => {
  if (!['cfName', 'cfSeats', 'cfGate'].includes(e.target.id)) return;
  Teacher.readCfg(); $('#saveState').innerHTML = Teacher.saveState(); Teacher.drawNav(Teacher.zone());
});
document.addEventListener('keydown', e => { if (e.target.id === 'pinInput' && e.key === 'Enter' && !e.isComposing) $('[data-act="tLogin"]').click(); });
document.addEventListener('change', e => {
  if (e.target.id === 'cfBand') { Teacher.readCfg(); Teacher.draw(); }
  if (e.target.id === 'flowAid') { Insight.aid = e.target.value; Teacher.draw(); }
});
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal') e.target.hidden = true; });

/* ======================================================================
   啟動
   ====================================================================== */
async function loadConfig() {
  try { const r = await API.call('config'); App.cfg = r.config; App.aiReady = r.aiReady !== false; App.ver = r.ver || 1; tidyDrafts(); return true; }
  catch (e) {
    $('#app').innerHTML = `${topbar()}<main><div class="card"><h2>連不上老師的後端</h2><p>${esc(e.message)}</p>
      <div class="btn-row"><button class="btn" onclick="location.reload()">再試一次</button><a class="btn plain" href="?demo=1">先用示範模式</a></div></div></main>`;
    return false;
  }
}

async function route() {
  $('#modal').hidden = true;
  if (/^#teacher(\/|$)/.test(location.hash)) return Teacher.show();
  if (location.hash === '#wall') return Wall.show();
  if (!App.cfg && !(await loadConfig())) return;
  if (!App.state) {
    const cur = LS.get('wc_current', null);
    if (cur) { const s = LS.get(stateKey(cur.seat, cur.aid), null); if (s) App.state = s; }
  }
  if (!App.state && App.cfg.band) App.pick.band = App.cfg.band;
  if (App.state && App.state.stage === 4) App.state.room.started = App.state.room.chats.some(c => c.length);
  render();
  if (App.state) syncReviews().then(ch => { if (ch) onReviewChange(); });
}

API.init();
window.addEventListener('hashchange', route);
setInterval(() => Teacher.tick(), 1000);
document.addEventListener('visibilitychange', () => Teacher.tick());
route();
