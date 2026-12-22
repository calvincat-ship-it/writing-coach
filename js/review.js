/* 寫作引導小教練：老師審核（每一站都要老師同意才能到下一站）
   - 學生：完成一站 → 📮 送給老師看（st.req[n] = {round, at}）→ 等老師 → 同意才能下一站；被退回就改好再送
   - 老師：老師專區「📮 等老師審核」→ 看學生這一站的內容 → ⭐1～5、意見 → ✅ 同意／🔁 請再修改
   - 審核紀錄另外存（示範模式：localStorage；連線模式：試算表「老師審核」工作表），學生端用 status 動作讀回
   用第幾次送出（round）判斷「還沒審」，不靠兩台裝置的時間。
   - 審核編號 n：1～4＝四站；41、42…＝寫作室第 1、2…段（每一段都要老師同意才能寫下一段，最後再交整篇）
   在 app.js 之前載入；函式執行時才用到 app.js 的全域。 */

const REVIEW_COMMENTS = {
  1: ['關鍵詞找得很準', '題目的意思說得很清楚', '想表達的重點很明確', '再讀一次題目，想想題目要你寫什麼', '想表達的重點可以再具體一點'],
  2: ['文體選得很合適', '理由說得很清楚', '想想看，這個題目比較適合哪一種文體？', '理由可以再多說一點'],
  3: ['段落安排很清楚', '每一段的重點都扣緊題目', '中間的段落可以再多想一些內容', '結尾可以再呼應題目'],
  4: ['內容很具體，讀起來很生動', '段落分明，條理清楚', '可以再多加看到、聽到、心裡想的細節', '注意每一段最後的標點符號', '錯字要再檢查一次'],
};
const GATE_NAMES = ['', '① 題目分析', '② 文體選擇', '③ 文章架構', '④ 作文'];

const PARA_COMMENTS = ['這一段寫得很清楚', '細節很生動，好像看得到畫面', '可以再多加看到、聽到、心裡想的細節', '跟上一段接得更順一點會更好', '記得檢查標點符號和錯字'];
const PARA_VER = 3;   // 後端 BACKEND_VER 要到這一版，才存得下每一段的審核
function gateName(n) { return n > 4 ? `④ 作文第 ${n - 40} 段` : GATE_NAMES[n]; }
function gateStage(n) { return n > 4 ? 4 : n; }
function gateKeys(st) { return [1, 2, 3, ...((st && st.s3 && st.s3.paras) || []).map((_, i) => 41 + i), 4]; }

function gateOn(cfg) { cfg = cfg || App.cfg; return !cfg || cfg.gate !== false; }
function aiOn() { return (!App.cfg || App.cfg.aiCoach !== false) && App.aiReady !== false; }
function reviewsOf(st, n) { return ((st && st.reviews) || {})[n] || []; }
function lastReview(st, n) { const l = reviewsOf(st, n); return l[l.length - 1] || null; }
function reqRound(st, n) { return st && st.req && st.req[n] ? st.req[n].round || 0 : 0; }
/* none：還沒送；pending：送了還沒審；redo：老師請再改；ok：老師同意 */
function gateState(st, n) {
  const lr = lastReview(st, n), round = reqRound(st, n);
  if (!round) return 'none';   // 這份作品還沒送過；之前作品（從頭開始、換文體）留下的審核不算
  if (!lr || (lr.round || 0) < round) return 'pending';
  return lr.decision === 'ok' ? 'ok' : 'redo';
}
/* 送出審核：次數一定要比老師審過的多，才不會被舊的「同意」直接放行 */
function sendGate(st, n) {
  st.req = st.req || {};
  st.req[n] = { round: Math.max(reqRound(st, n), (lastReview(st, n) || {}).round || 0) + 1, at: Date.now() };
}

/* ---------- 寫作室：一段一段審核 ---------- */
function paraGateOn() { return gateOn() && (App.ver || 0) >= PARA_VER; }
function paraAt() { const r = App.state.room; return r.redo ? r.redo.back : r.idx; }   // 目前輪到第幾段（回頭加細節時不算）
/* none：還沒送；pending／redo／ok。學生等待時老師關閉審核，就當作同意，讓學生能往下寫 */
function paraState(i) { const g = gateState(App.state, 41 + i); return g !== 'none' && !paraGateOn() ? 'ok' : g; }
function paraWaiting() { const r = App.state.room; return !r.redo && r.idx < paras().length && paraState(r.idx) !== 'none'; }
function roomFinished() { const P = paras(); return P.length > 0 && P.every((_, i) => countChars(App.state.room.paper[i]) > 0) && (!paraGateOn() || paraAt() >= P.length); }
function curGate(st) { return st.stage <= 3 ? st.stage : st.stage === 4 && st.room && paraGateOn() && paraAt() < paras().length ? 41 + paraAt() : 4; }
const PARA_BADGE = { ok: '<span class="t-badge ok">✅ 老師同意了</span>', pending: '<span class="t-badge wait">⏳ 等老師看</span>', redo: '<span class="t-badge redo">🔁 請再改一改</span>', none: '' };

/* 寫作室對話下方：這一段的審核狀況 */
function paraBox(i) {
  const st = App.state, g = paraState(i), lr = lastReview(st, 41 + i), last = i === paras().length - 1, rd = reqRound(st, 41 + i);
  let html = `<div class="t-box ${g}"><div class="t-head"><span class="t-ava">👩‍🏫</span><b>老師看第 ${i + 1} 段</b>${PARA_BADGE[g]}</div>`;
  if (g === 'pending') html += `<p class="say">📮 第 ${i + 1} 段已經交給老師了${rd > 1 ? `（第 ${rd} 次）` : ''}，老師同意後就能${last ? '檢查整篇作文' : '寫下一段'}。</p>
      <p class="small muted">等待的時候，可以在稿紙上讀一讀、改一改。</p>${lr ? `<details class="t-prev"><summary>上一次老師的意見</summary>${teacherCard(lr, lr.decision)}</details>` : ''}<button class="btn plain" data-act="gateCheck">🔄 看看老師看完了沒</button>`;
  else if (g === 'redo') html += teacherCard(lr, g) + `<p class="say">在稿紙上改一改，或跟小教練聊聊、多加一點細節。</p>
      <div class="btn-row"><button class="btn plain m-only" data-act="pane" data-v="paper">📝 到稿紙修改</button><button class="btn plain" data-act="reopen" data-i="${i}">💬 跟小教練聊聊</button><button class="btn orange" data-act="paraSend" data-i="${i}">📮 改好了，再送給老師看</button></div>`;
  else html += (paraGateOn() && lr ? teacherCard(lr, g) : '') + `<button class="btn orange big" data-act="paraNext">${last ? '📝 到稿紙檢查整篇作文 ➜' : `✏️ 開始寫第 ${i + 2} 段 ➜`}</button>`;
  return html + '</div>';
}
/* 稿紙上每一段下方：狀態與送出按鈕（直接在稿紙上寫、上改的學生用） */
function paraLine(i) {
  const st = App.state, r = st.room, g = paraState(i), lr = lastReview(st, 41 + i);
  if (!paraGateOn() || i !== paraAt() || (r.redo && r.redo.i !== i) || (g !== 'none' && g !== 'redo')) return '';
  const short = countChars(r.paper[i]) < 5;
  return `<div class="para-line">${g === 'redo' && lr && lr.comment ? `<span>👩‍🏫 ${esc(lr.comment)}</span>` : ''}<button class="btn orange sm" id="paraSendBtn" data-act="paraSend" data-i="${i}" ${short ? (g === 'none' ? 'hidden' : 'disabled') : ''}>${g === 'redo' ? '📮 改好了，再送給老師看' : '📮 這一段寫好了，交給老師看'}</button></div>`;
}
function refreshParaLine() {
  const b = $('#paraSendBtn'); if (!b) return;
  const i = +b.dataset.i, short = countChars(App.state.room.paper[i]) < 5;
  if (paraState(i) === 'none') b.hidden = short; else b.disabled = short;
}

function starsHTML(score, cls = '') { const s = Math.max(0, Math.min(5, +score || 0)); return `<span class="stars ${cls}" aria-label="${s} 顆星">${'⭐'.repeat(s)}<i>${'☆'.repeat(5 - s)}</i></span>`; }

/* ---------- 學生端 ---------- */
function teacherCard(r, g) {
  return `<div class="t-card ${g}">${r.score ? `<div class="t-stars">${starsHTML(r.score)}</div>` : ''}
    ${r.comment ? `<p>${nl2br(r.comment)}${sayBtn('老師說：' + r.comment)}</p>` : ''}<div class="small muted">老師・${esc(r.time || '')}${r.round ? `・第 ${r.round} 次送出` : ''}</div></div>`;
}
function teacherBox(n) {
  const st = App.state, g = gateState(st, n), lr = lastReview(st, n), ready = n <= 3 ? stageReady(n) : true;
  const act = n === 4 ? 'data-act="submit"' : `data-act="gateSend" data-n="${n}"`;
  const badge = { ok: '<span class="t-badge ok">✅ 老師同意了</span>', pending: '<span class="t-badge wait">⏳ 等老師看</span>', redo: '<span class="t-badge redo">🔁 請再改一改</span>' }[g] || '';
  let html = `<div class="t-box ${g}"><div class="t-head"><span class="t-ava">👩‍🏫</span><b>老師</b>${badge}</div>`;
  if (g === 'ok') html += teacherCard(lr, g);
  else if (g === 'pending') html += `<p class="say">📮 已經送給老師了${reqRound(st, n) > 1 ? `（第 ${reqRound(st, n)} 次）` : ''}，老師看完就會告訴你。</p><p class="small muted">等待的時候，也可以繼續修改。</p>
      ${lr ? `<details class="t-prev"><summary>上一次老師的意見</summary>${teacherCard(lr, lr.decision)}</details>` : ''}<button class="btn plain" data-act="gateCheck">🔄 看看老師看完了沒</button>`;
  else if (g === 'redo') html += teacherCard(lr, g) + `<p class="say">照老師的意見改一改，再送給老師看。</p>${ready ? '' : todoHTML(n)}<button class="btn orange big" ${act} ${ready ? '' : 'disabled'}>📮 改好了，再送給老師看</button>`;
  else html += ready ? `<p class="say">🎉 ${n === 4 ? '作文寫完了！' : '任務完成！'}送給老師看，老師同意後就能${n === 4 ? '完成作文' : '到下一站'}。</p><button class="btn orange big" ${act}>📮 送給老師看</button>`
    : `<p class="muted">任務都完成，就可以送給老師看。</p>${todoHTML(n)}<button class="btn orange big" ${act} disabled>📮 送給老師看</button>`;
  return html + '</div>';
}

/* 讀回老師的審核；有變動就更新畫面 */
async function syncReviews() {
  const st = App.state; if (!st) return false;
  try {
    const r = await API.call('status', { seat: st.seat, aid: st.aid });
    const before = JSON.stringify(st.reviews || {});
    st.reviews = r.reviews || {};
    const changed = JSON.stringify(st.reviews) !== before;
    if (changed) saveLocal();
    return changed;
  } catch (e) { return false; }
}
function onReviewChange() {
  const st = App.state; if (!st) return;
  const n = curGate(st), g = gateState(st, n);
  if (g === 'ok') toast(n > 4 ? `✅ 老師同意第 ${n - 40} 段了！` : n === 4 ? '🏆 老師看完你的作文了！' : '✅ 老師同意了，可以到下一站！', 3500);
  else if (g === 'redo') toast('📝 老師給你意見了，看看怎麼改', 3500);
  if (st.stage <= 3) refreshCoach(st.stage); else renderKeep();
}
/* 重畫時保留學生正在打的字和游標（老師審核完會自動更新畫面，不能打斷學生） */
function renderKeep() {
  const a = document.activeElement, sel = a && (a.dataset.bind ? `[data-bind="${a.dataset.bind}"]` : a.id === 'msgInput' || a.id === 'composeText' ? '#' + a.id : '');
  const pos = sel ? [a.selectionStart, a.selectionEnd] : null, keep = ['#msgInput', '#composeText'].map(k => [k, $(k) ? $(k).value : null]);
  render();
  keep.forEach(([k, v]) => { const e = $(k); if (e && v != null) e.value = v; });
  const e = sel && $(sel); if (e && !e.disabled) { e.focus(); try { e.setSelectionRange(pos[0], pos[1]); } catch (x) { /* 沒有游標的欄位 */ } }
}
function schedulePoll() {
  clearTimeout(App.pollT);
  const st = App.state; if (!st || !gateOn() || location.hash) return;
  if (gateState(st, curGate(st)) !== 'pending') return;
  App.pollT = setTimeout(async () => { if (await syncReviews()) onReviewChange(); schedulePoll(); }, API.demo ? 5000 : 15000);
}

/* ---------- 老師專區 ---------- */
const Review = {
  cur: null,

  withReviews(T, row) {
    let st = null; try { st = typeof row.state === 'string' ? (row.state ? JSON.parse(row.state) : null) : row.state; } catch (e) { st = null; }
    if (!st) return null;
    st.reviews = (T.reviews || {})[row.seat + '|' + row.aid] || {};
    return st;
  },

  pending(T) {
    const out = [];
    (T.rows || []).forEach(row => {
      const st = this.withReviews(T, row); if (!st || !st.req) return;
      gateKeys(st).forEach(n => { if (gateState(st, n) === 'pending') out.push({ row, st, n, round: reqRound(st, n), at: st.req[n].at || 0 }); });
    });
    return out.sort((a, b) => a.at - b.at);
  },

  cell(T, row) {
    const st = this.withReviews(T, row); if (!st) return '<span class="muted small">—</span>';
    const ic = { ok: '✅', pending: '⏳', redo: '🔁', none: '·' };
    const pk = gateState(st, 4) === 'none' ? gateKeys(st).filter(n => n > 4) : [], sent = pk.filter(n => gateState(st, n) !== 'none');
    const pOk = pk.filter(n => gateState(st, n) === 'ok').length, pNow = sent.map(n => gateState(st, n)).find(g => g !== 'ok') || 'ok';
    const para = sent.length ? `<i class="g-${pNow}" title="寫作室：老師同意 ${pOk}／${pk.length} 段">段 ${pOk}/${pk.length}${ic[pNow]}</i>` : '';
    return `<span class="gate-cells">${[1, 2, 3, 4].map(n => { const g = gateState(st, n), lr = lastReview(st, n); return `<i class="g-${g}" title="${GATE_NAMES[n]}：${{ ok: '老師同意', pending: '等老師審核', redo: '請學生再修改', none: '還沒送' }[g]}${lr && lr.score ? `・${lr.score} 顆星` : ''}">${n}${ic[g]}</i>`; }).join('')}${para}</span>`;
  },

  queueCard(T) {
    const list = this.pending(T), gate = gateOn(T.cfg);
    const time = at => at ? fmtTime(new Date(at)) : '';
    return `<div class="card queue"><div class="flow-head"><h2>📮 等老師審核 <span class="q-count ${list.length ? 'on' : ''}">${list.length}</span></h2>
        <div class="flow-tools"><span class="small muted">${gate ? '老師審核：開啟（學生每一站都要老師同意）' : '老師審核：關閉'}</span></div></div>
      ${!gate ? '<p class="note">老師審核目前關閉，學生不用等老師同意就能往下走。可以到設定區打開。</p>' : T.ver < PARA_VER ? ClassData.updateTip('你的後端是舊版，寫作室還不能一段一段審核。', '更新前，學生寫完整篇作文後才會一次交給你看。') : ''}
      ${list.length ? `<div class="q-list">${list.map(x => `<div class="q-item"><b>${esc(x.row.seat)} 號</b><span class="q-stage" style="--c:${STAGE_META[gateStage(x.n)].color};--s:${STAGE_META[gateStage(x.n)].soft}">${STAGE_META[gateStage(x.n)].icon} ${gateName(x.n)}</span>
          <span class="q-title">${esc(x.row.title)}</span><span class="small muted">${x.round > 1 ? `第 ${x.round} 次送出・` : ''}${time(x.at)}</span>
          <button class="btn sm" data-act="tReview" data-k="${esc(x.row.seat + '|' + x.row.aid)}" data-n="${x.n}">審核</button></div>`).join('')}</div>`
        : `<p class="muted">${gate ? `目前沒有等待審核的作業 🎉${API.demo && !(T.rows || []).length ? '　想試用的話，可以先到首頁載入示範班級資料。' : ''}` : '—'}</p>`}</div>`;
  },

  /* 全班每一站的審核狀況 */
  statusCard(T) {
    const R = (T.rows || []).slice().sort((a, b) => (+a.seat) - (+b.seat) || String(a.aid).localeCompare(String(b.aid)));
    if (!R.length) return '';
    const many = new Set(R.map(r => r.aid)).size > 1;
    return `<div class="card"><div class="flow-head"><h2>🗂 全班審核狀況</h2><span class="small muted">✅ 同意　⏳ 等老師審核　🔁 請學生再修改　· 還沒送</span></div>
      <div class="gate-grid">${R.map(r => `<button class="gate-one" data-act="tView" data-k="${esc(r.seat + '|' + r.aid)}" title="看這位學生的完整紀錄"><b>${esc(r.seat)} 號</b>${this.cell(T, r)}${many ? `<small class="muted">${esc(r.title)}</small>` : ''}</button>`).join('')}</div></div>`;
  },

  stageContent(st, n, row) {
    if (n === 1) return `<div class="rv-kv"><b>🔑 圈的關鍵詞</b><span>${esc(st.s1.keywords) || '—'}</span></div><div class="rv-kv"><b>🎯 題目要我寫</b><span>${esc(st.s1.meaning) || '—'}</span></div><div class="rv-kv"><b>💡 想讓讀者知道</b><span>${esc(st.s1.focus) || '—'}</span></div>`;
    if (n === 2) return `<div class="rv-kv"><b>📖 選的文體</b><span>${esc(genreLabel(st.s2.genre, st.s2.sub, st.band)) || '—'}</span></div><div class="rv-kv"><b>💬 理由</b><span>${esc(st.s2.reason) || '—'}</span></div>`;
    if (n === 3) return `<div class="rv-kv"><b>📄 文體</b><span>${esc(genreLabel(st.s2.genre, st.s2.sub, st.band))}</span></div>` + st.s3.paras.map((p, i) => `<div class="rv-kv"><b>第 ${i + 1} 段・${esc(p.role)}</b><span>${esc(p.plan) || '—'}</span></div>`).join('');
    if (n > 4) {
      const i = n - 41, p = st.s3.paras[i] || {}, prev = st.room.paper.slice(0, i).filter(x => x && x.trim());
      return `<div class="rv-kv"><b>🧱 這一段的重點</b><span>${esc(p.role)}：${esc(p.plan) || '—'}</span></div>
        <div class="rv-kv"><b>📝 字數</b><span>${countChars(st.room.paper[i] || '')} 字</span></div><div class="essay-view"><p>${esc(st.room.paper[i]) || '<span class="muted">還沒有內容。</span>'}</p></div>
        ${prev.length ? `<details class="rv-ai"><summary>前面已經寫好的段落</summary><div class="essay-view">${prev.map(x => `<p>${esc(x)}</p>`).join('')}</div></details>` : ''}`;
    }
    const essay = st.room.paper.filter(p => p && p.trim());
    const ch = st.revise ? reviseChanged(st).length : null;
    return `<div class="rv-kv"><b>📝 字數</b><span>${countChars(essay.join(''))}／${BANDS[st.band].goal} 字${st.revise ? `・自我檢核 ${st.revise.checks.length}／${reviseSelf(st).length} 項・修改 ${ch} 段` : ''}</span></div>
      <div class="essay-title">${esc(st.room.essayTitle || row.title)}</div><div class="essay-view">${essay.map(p => `<p>${esc(p)}</p>`).join('') || '<p class="muted">還沒有內容。</p>'}</div>`;
  },

  historyHTML(st, n) {
    const l = reviewsOf(st, n); if (!l.length) return '';
    return `<div class="rv-hist"><b>之前的審核</b>${l.map(r => `<div class="h-item ${r.decision}"><span>${r.decision === 'ok' ? '✅ 同意' : '🔁 請再修改'}</span>${r.score ? starsHTML(r.score, 'sm') : ''}<span>${esc(r.comment || '')}</span><span class="small muted">${esc(r.time || '')}${r.round ? `・第 ${r.round} 次` : ''}</span></div>`).join('')}</div>`;
  },

  open(T, key, n) {
    const row = (T.rows || []).find(x => x.seat + '|' + x.aid === key); if (!row) return;
    const st = this.withReviews(T, row); if (!st) return toast('讀不到這位學生的內容');
    const s = st['s' + n];
    const ai = n <= 3 && s && (s.comment || s.analysis) ? `<details class="rv-ai"><summary>學生看過的 AI 小教練回應</summary>${s.comment ? commentCard(s.comment, n) : ''}${s.analysis ? analysisCard(n, s.analysis) : ''}</details>` : '';
    this.cur = { key, n, score: (lastReview(st, n) || {}).score || 4, round: reqRound(st, n) };
    $('#modal').innerHTML = `<div class="modal-box review-box"><div class="btn-row" style="justify-content:space-between"><h2 style="margin:0">${esc(row.seat)} 號｜${gateName(n)}</h2><button class="btn plain sm" data-act="tClose">關閉</button></div>
      <p class="small muted">${esc(row.title)}${this.cur.round > 1 ? `・第 ${this.cur.round} 次送出` : ''}</p>
      <div class="rv-content">${this.stageContent(st, n, row)}</div>${this.historyHTML(st, n)}${ai}
      <div class="rv-form"><div class="rv-row"><b>給幾顆星</b><span class="star-pick" id="starPick">${this.starPick()}</span></div>
        <div class="rv-row"><b>常用意見</b><span class="rv-chips">${(n > 4 ? PARA_COMMENTS : REVIEW_COMMENTS[n] || []).map(c => `<button type="button" data-act="tChip" data-v="${esc(c)}">${esc(c)}</button>`).join('')}</span></div>
        <textarea id="rvComment" placeholder="給學生的話（學生會看到，可以點上面的常用意見）"></textarea>
        <div class="btn-row"><button class="btn" data-act="tDecide" data-v="ok">✅ 同意，${n > 4 ? (n - 40 < st.s3.paras.length ? '可以寫下一段' : '可以檢查整篇作文') : n === 4 ? '作文完成' : '可以到下一站'}</button><button class="btn orange" data-act="tDecide" data-v="redo">🔁 請學生再修改</button></div></div></div>`;
    $('#modal').hidden = false;
  },

  starPick() { const s = this.cur ? this.cur.score : 0; return [1, 2, 3, 4, 5].map(i => `<button type="button" class="${i <= s ? 'on' : ''}" data-act="tStar" data-v="${i}" aria-label="${i} 顆星">${i <= s ? '⭐' : '☆'}</button>`).join(''); },

  async decide(T, decision) {
    const c = this.cur; if (!c || c.sending) return;   // 送出中再按一次不重複送
    const comment = ($('#rvComment') || {}).value || '';
    if (decision === 'redo' && !comment.trim()) return toast('請學生修改時，請寫一句意見，讓學生知道要改哪裡', 3500);
    const [seat, aid] = c.key.split('|');
    c.sending = true;
    try {
      const r = await API.call('t_review', { pin: T.pin, seat, aid, stage: c.n, decision, score: c.score, comment: comment.trim(), round: c.round });
      T.reviews = T.reviews || {}; (T.reviews[c.key] = T.reviews[c.key] || {})[c.n] = r.list || [];
      if (this.cur === c) { $('#modal').hidden = true; this.cur = null; }   // 等待時已經打開另一件，就不要關掉它
      T.draw(); T.refresh();   // 送出一件就更新一次
      toast(decision === 'ok' ? `✅ 已同意 ${seat} 號的${gateName(c.n)}` : `🔁 已請 ${seat} 號再修改`);
    } catch (e) { c.sending = false; toast('⚠ ' + e.message, 4000); }
  },

  /* 單一學生紀錄裡的審核歷程 */
  detailHTML(T, row) {
    const st = this.withReviews(T, row); if (!st) return '';
    const rows = gateKeys(st).map(n => ({ n, l: reviewsOf(st, n), g: gateState(st, n) })).filter(x => x.l.length || x.g === 'pending');
    if (!rows.length) return '';
    return `<h3>老師審核</h3>${rows.map(x => `<div class="rv-hist"><b>${gateName(x.n)}${x.g === 'pending' ? ' <span class="t-badge wait">⏳ 等老師審核</span>' : ''}</b>${x.l.map(r => `<div class="h-item ${r.decision}"><span>${r.decision === 'ok' ? '✅ 同意' : '🔁 請再修改'}</span>${r.score ? starsHTML(r.score, 'sm') : ''}<span>${esc(r.comment || '')}</span><span class="small muted">${esc(r.time || '')}</span></div>`).join('')}</div>`).join('')}`;
  },
};
