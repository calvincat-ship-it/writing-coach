/* 寫作引導小教練：老師專區「寫作歷程分析」
   - 有效操作時間：學生兩次操作（點選、打字、捲動）間隔在 2 分鐘內才計入，離開座位或發呆的時間不算。
   - 只用座號；示範班級資料全為虛構，標記 demo。
   本檔在 app.js 之前載入，函式在執行時才用到 app.js 的全域（esc、LS、API、Teacher…）。 */

const IDLE_MS = 2 * 60 * 1000;
const STAGE_SHORT = ['', '① 題目分析', '② 文體選擇', '③ 文章架構', '④ 寫作室'];
const STAGE_TIPS = {
  1: '下次上課可以先帶全班圈關鍵詞，一起說說題目要寫什麼。',
  2: '可以拿兩三個題目，帶全班比較不同文體適合寫什麼。',
  3: '可以先示範怎麼把想法分成幾段，每段寫一件事。',
  4: '可以先示範怎麼把一件事寫具體：看到、聽到、說了什麼、心裡怎麼想。',
};

const Insight = {
  aid: '',

  /* ---------- 從一列作品整理出歷程數據 ---------- */
  metrics(row) {
    let st = null;
    try { st = typeof row.state === 'string' ? (row.state ? JSON.parse(row.state) : null) : (row.state || null); } catch (e) { st = null; }
    const submitted = row.status === '已繳交';
    const stage = submitted ? 5 : Math.max(1, STAGE_NAMES.indexOf(row.progress));
    const band = (st && st.band) || (/高|high/.test(String(row.band)) ? 'high' : 'mid');
    const reached = submitted ? 4 : Math.min(4, Math.max(stage, (st && st.maxStage) || 0));
    const time = st && st.time ? [1, 2, 3, 4].map(n => n <= reached ? (st.time[n] || 0) / 60000 : null) : null;
    const chats = (st && st.room && st.room.chats) || [];
    const paras = (st && st.s3 && st.s3.paras || []).map((p, i) => {
      const l = chats[i] || [];
      return { role: p.role, turns: l.filter(m => m.who === 'me' && !m.cheat && !m.hint).length, hints: l.filter(m => m.hint).length,
        cheats: l.filter(m => m.cheat).length, mins: st.paraTime && st.paraTime[i] ? st.paraTime[i] / 60000 : 0 };
    });
    const topic = TOPICS.find(t => t.id === ((st && st.bank) || row.aid)) || null;
    return { row, st, seat: String(row.seat), aid: String(row.aid), title: row.title, stage, submitted, band, goal: BANDS[band].goal,
      time, total: time ? time.reduce((a, b) => a + (b || 0), 0) : null,
      helps: +row.helps || 0, cheats: +row.cheats || 0, turns: +row.turns || 0, words: +row.words || 0,
      genre: st && st.s2 ? st.s2.genre : '', sub: st && st.s2 ? st.s2.sub : '', genreName: row.genre || '',
      key: st && st.s3 ? st.s3.key : '', best: topic ? topic.best : '', bestSub: topic && topic.sub || '', paras, demo: !!(st && st.demo),
      revised: st && st.revise ? reviseChanged(st).length : null, selfChecks: st && st.revise ? st.revise.checks.length : null };
  },

  /* ---------- 小工具 ---------- */
  avg: a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0,
  median(a) { if (!a.length) return 0; const s = a.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; },
  fm(v) { return v == null ? '—' : v < 1 ? '<1' : String(Math.round(v)); },
  f1(v) { return (Math.round(v * 10) / 10).toFixed(1); },
  bestName(m) { return m.best ? genreLabel(m.best, m.bestSub, m.band) : ''; },
  offBest(m) { return m.genre && m.best && (m.genre !== m.best || (m.best === 'practical' && m.bestSub && m.sub !== m.bestSub)); },

  /* 某環節「已經完成」的人花的時間（還在做的人時間還會增加，不放進平均） */
  doneTimes(M, n) { return M.filter(m => m.time && (m.submitted || m.stage > n)).map(m => m.time[n - 1]); },

  flags(m, med) {
    const f = [];
    if (!m.submitted && m.time) {
      const cur = m.stage, t = m.time[cur - 1] || 0;
      if (t >= Math.max(5, 2 * (med[cur] || 0))) f.push(['stuck', `⏳ 停在${STAGE_SHORT[cur]} ${Math.round(t)} 分鐘`]);
    }
    if (m.helps >= 4) f.push(['hint', `💡 用了 ${m.helps} 次提示`]);
    if (m.cheats >= 1) f.push(['cheat', `🚫 要求代寫 ${m.cheats} 次`]);
    if (m.submitted && m.words < m.goal * 0.6) f.push(['words', `📏 字數 ${m.words}／${m.goal}`]);
    return f;
  },

  /* ---------- 卡片 ---------- */
  /* 有哪些題目、目前選哪一題（分析監控區和作品區共用） */
  topics(T) {
    const all = (T.rows || []).map(r => this.metrics(r)), cnt = {};
    all.forEach(m => { cnt[m.aid] = (cnt[m.aid] || 0) + 1; });
    const aids = Object.keys(cnt);
    if (!aids.includes(this.aid)) this.aid = aids.sort((a, b) => cnt[b] - cnt[a])[0] || '';
    return { all, cnt, aids };
  },
  picker({ all, cnt, aids }) {
    if (aids.length < 2) return `<span class="chip">${esc((all[0] || {}).title || '')}</span>`;
    return `<select id="flowAid" aria-label="選擇題目">${aids.map(a => { const r = all.find(m => m.aid === a); return `<option value="${esc(a)}" ${a === this.aid ? 'selected' : ''}>${esc(r.title)}（${cnt[a]} 人）</option>`; }).join('')}</select>`;
  },

  card(T) {
    const topics = this.topics(T), all = topics.all;
    if (!all.length) return `<div class="card flow"><h2>📊 寫作歷程分析</h2>
      <p class="muted">還沒有學生開始寫。${API.demo ? '可以先到首頁載入示範班級資料（28 人，全為虛構）看看分析畫面。' : ''}</p></div>`;
    const M = all.filter(m => m.aid === this.aid).sort((a, b) => (+a.seat) - (+b.seat));
    const seats = Math.max((T.cfg && +T.cfg.seats) || 0, M.length);
    const med = {}; [1, 2, 3, 4].forEach(n => { med[n] = this.median(this.doneTimes(M, n)); });
    const sub = M.filter(m => m.submitted), hasTime = M.some(m => m.time);

    let html = `<div class="card flow"><div class="flow-head"><h2>📊 寫作歷程分析</h2><div class="flow-tools">${this.picker(topics)}<button class="btn ghost sm" data-act="tCsv">⬇ 下載歷程資料（CSV）</button></div></div>
      ${M.some(m => m.demo) ? '<p class="demo-note">示範資料：28 人的虛構班級，只有座號；已繳交同學的作文是示範內容。</p>' : ''}
      <div class="kpis">
        <div class="kpi"><b>${M.length}<small>／${seats}</small></b><span>已開始寫</span></div>
        <div class="kpi"><b>${sub.length}</b><span>已繳交</span></div>
        <div class="kpi"><b>${sub.length && hasTime ? Math.round(this.avg(sub.filter(m => m.time).map(m => m.total))) : '—'}<small> 分</small></b><span>完成一篇的平均有效時間</span></div>
        <div class="kpi"><b>${sub.length ? Math.round(this.avg(sub.map(m => m.words))) : '—'}<small> 字</small></b><span>已繳交的平均字數</span></div>
        <div class="kpi"><b>${M.length ? this.f1(this.avg(M.map(m => m.helps))) : '—'}<small> 次</small></b><span>平均用了幾次提示</span></div>
      </div>`;
    html += `<div class="flow-grid"><section><h3>目前停在哪一步</h3>${this.progressBars(M, seats)}</section>
      <section><h3>各環節的平均有效時間</h3>${hasTime ? this.timeBars(M) : '<p class="muted small">這批資料沒有時間紀錄（舊版學生端）。</p>'}</section></div>`;
    const ins = this.insights(M, seats, med);
    if (ins.length) html += `<h3>給老師的教學提醒</h3><ul class="insights">${ins.map(x => `<li>${x}</li>`).join('')}</ul>`;
    html += `<h3>需要關心的同學</h3>${this.alerts(M, med)}`;
    html += `<div class="flow-h3row"><h3>每位同學的寫作歷程</h3>${this.legend()}</div>${this.heat(M)}`;
    html += `<h3>文體選擇</h3>${this.genreBars(M)}`;
    html += `<p class="note">有效操作時間：學生兩次操作（點選、打字、捲動）間隔在 2 分鐘內才計入，離開座位或發呆的時間不算。平均時間只算已經完成該環節的同學。</p></div>`;
    return html;
  },

  bars(items) {
    const max = Math.max(1, ...items.map(x => x.v));
    return `<div class="bars">${items.map(x => `<span class="lab">${x.label}</span>
      <span class="track" title="${esc(x.tip || '')}"><span class="bar ${x.cls || ''}" style="width:${x.v ? Math.max(2, x.v / max * 100) : 0}%"></span></span>
      <span class="val">${x.text}</span>`).join('')}</div>`;
  },

  progressBars(M, seats) {
    const items = [];
    if (seats > M.length) items.push({ label: '還沒開始', v: seats - M.length, text: `${seats - M.length} 人`, cls: 'muted', tip: '還沒打開這個題目的座號' });
    [1, 2, 3, 4].forEach(n => { const c = M.filter(m => !m.submitted && m.stage === n).length; items.push({ label: STAGE_SHORT[n], v: c, text: `${c} 人`, tip: `目前停在${STAGE_SHORT[n]}：${M.filter(m => !m.submitted && m.stage === n).map(m => m.seat + ' 號').join('、') || '沒有'}` }); });
    const s = M.filter(m => m.submitted).length;
    items.push({ label: '✅ 已繳交', v: s, text: `${s} 人`, cls: 'done', tip: `已繳交 ${s} 人` });
    return this.bars(items);
  },

  timeBars(M) {
    return this.bars([1, 2, 3, 4].map(n => {
      const a = this.doneTimes(M, n);
      return { label: STAGE_SHORT[n], v: this.avg(a), text: a.length ? `${this.f1(this.avg(a))} 分` : '—',
        tip: a.length ? `完成這一步的 ${a.length} 人：平均 ${this.f1(this.avg(a))} 分、中位數 ${this.f1(this.median(a))} 分、最長 ${this.f1(Math.max(...a))} 分` : '還沒有人完成這一步' };
    }));
  },

  insights(M, seats, med) {
    const out = [];
    const st = [1, 2, 3, 4].map(n => ({ n, a: this.doneTimes(M, n) })).filter(x => x.a.length >= 3);
    // 寫作室本來就最花時間，所以看前三步裡哪一步最久
    const pre = st.filter(x => x.n < 4);
    if (pre.length >= 2) {
      const p = pre.reduce((a, b) => this.avg(b.a) > this.avg(a.a) ? b : a), rest = pre.filter(x => x !== p);
      const room = st.find(x => x.n === 4);
      out.push(`${room ? `寫作室平均花 ${this.f1(this.avg(room.a))} 分鐘；` : ''}寫作前的三個步驟裡，全班在<b>${STAGE_SHORT[p.n]}</b>花最久（平均 ${this.f1(this.avg(p.a))} 分鐘，其他約 ${rest.map(x => this.f1(this.avg(x.a))).join('、')} 分鐘）。${STAGE_TIPS[p.n]}`);
    }
    // 寫作室最常卡住的段落（只比較用同一種段落架構的同學）
    const keyCnt = {}; M.forEach(m => { if (m.key) keyCnt[m.key] = (keyCnt[m.key] || 0) + 1; });
    const key = Object.keys(keyCnt).sort((a, b) => keyCnt[b] - keyCnt[a])[0];
    if (key) {
      const same = M.filter(m => m.key === key), hp = [];
      same.forEach(m => m.paras.forEach((p, i) => { hp[i] = hp[i] || { role: p.role, h: 0, who: new Set() }; hp[i].h += p.hints; if (p.hints) hp[i].who.add(m.seat); }));
      const worst = hp.map((x, i) => Object.assign({ i }, x)).filter(Boolean).sort((a, b) => b.h - a.h)[0];
      if (worst && worst.h >= 3) out.push(`寫作室裡<b>第 ${worst.i + 1} 段（${esc(worst.role)}）</b>全班共用了 ${worst.h} 次提示（${worst.who.size} 人），是最常卡住的段落。可以全班一起想想這一段可以寫什麼。`);
    }
    const off = M.filter(m => this.offBest(m));
    if (off.length >= 2) {
      const by = {}; off.forEach(m => { const g = genreLabel(m.genre, m.sub, m.band); by[g] = (by[g] || 0) + 1; });
      out.push(`有 ${off.length} 位同學選了題目建議以外的文體（${Object.entries(by).map(([g, c]) => `${esc(g)} ${c} 人`).join('、')}），可以和全班討論為什麼這個題目比較適合寫成<b>${esc(this.bestName(off[0]))}</b>。`);
    }
    const early = M.filter(m => !m.submitted && m.stage <= 2).length, notYet = Math.max(0, seats - M.length);
    if (early + notYet >= 2) out.push(`還有 ${[notYet ? `${notYet} 位同學還沒開始` : '', early ? `${early} 位停在前兩步` : ''].filter(Boolean).join('、')}，可以先個別協助，讓他們跟上進度。`);
    const sub = M.filter(m => m.submitted);
    if (sub.length >= 3) { const low = sub.filter(m => m.words < m.goal * 0.6).length; out.push(`已繳交 ${sub.length} 篇，平均 ${Math.round(this.avg(sub.map(m => m.words)))} 字${low ? `，其中 ${low} 篇不到目標字數（${sub[0].goal} 字）的六成` : ''}。`); }
    return out.slice(0, 5);
  },

  alerts(M, med) {
    const list = M.map(m => ({ m, f: this.flags(m, med) })).filter(x => x.f.length).sort((a, b) => b.f.length - a.f.length || (+a.m.seat) - (+b.m.seat));
    if (!list.length) return '<p class="muted small">目前沒有需要特別關心的同學。</p>';
    return `<div class="alerts">${list.map(x => `<div class="alert"><div class="a-main"><span class="who">${esc(x.m.seat)} 號</span>
      <span class="small muted">${x.m.submitted ? '已繳交' : '停在' + STAGE_SHORT[x.m.stage]}</span></div>
      <div class="a-flags">${x.f.map(f => `<span class="flag ${f[0]}">${esc(f[1])}</span>`).join('')}</div>
      <button class="link-btn" data-act="tView" data-k="${esc(x.m.seat + '|' + x.m.aid)}">查看</button></div>`).join('')}</div>`;
  },

  legend() {
    return `<span class="heat-legend" aria-label="顏色深淺說明">花的時間 少<i class="h1"></i><i class="h2"></i><i class="h3"></i><i class="h4"></i><i class="h5"></i>多
      <i class="live-key"></i>正在進行</span>`;
  },

  heat(M) {
    const cols = [1, 2, 3, 4].map(n => Math.max(0.01, ...M.map(m => m.time && m.time[n - 1] != null ? m.time[n - 1] : 0)));
    const cell = (m, n) => {
      if (!m.time) return '<td class="h h0">—</td>';
      const v = m.time[n - 1];
      if (v == null) return '<td class="h h0" title="還沒到這一步">—</td>';
      const lv = Math.min(5, Math.max(1, Math.ceil(v / cols[n - 1] * 5)));
      const live = !m.submitted && m.stage === n;
      return `<td class="h h${lv} ${live ? 'live' : ''}" title="${m.seat} 號・${STAGE_SHORT[n]}：${this.f1(v)} 分鐘${live ? '（正在進行）' : ''}">${this.fm(v)}</td>`;
    };
    return `<div class="tbl-wrap"><table class="heat"><thead><tr><th>座號</th><th>目前進度</th>${[1, 2, 3, 4].map(n => `<th class="c">${STAGE_SHORT[n]}<br><small>分鐘</small></th>`).join('')}
      <th class="c">合計<br><small>分鐘</small></th><th class="c">回答</th><th class="c">提示</th><th class="c">攔截</th><th class="c">字數<br><small>目標 ${M[0] ? M[0].goal : ''}</small></th><th></th></tr></thead>
      <tbody>${M.map(m => `<tr><td><b>${esc(m.seat)}</b></td><td class="small">${m.submitted ? '<span class="st-pill done">已繳交</span>' : esc(STAGE_SHORT[m.stage])}</td>
        ${[1, 2, 3, 4].map(n => cell(m, n)).join('')}<td class="c num">${this.fm(m.total)}</td><td class="c num">${m.turns}</td>
        <td class="c num ${m.helps >= 4 ? 'hot' : ''}">${m.helps >= 4 ? '💡' : ''}${m.helps}</td><td class="c num ${m.cheats ? 'hot' : ''}">${m.cheats ? '🚫' : ''}${m.cheats}</td>
        <td class="c num ${m.submitted && m.words < m.goal * 0.6 ? 'hot' : ''}">${m.words || '—'}</td>
        <td><button class="link-btn" data-act="tView" data-k="${esc(m.seat + '|' + m.aid)}">查看</button></td></tr>`).join('')}</tbody></table></div>`;
  },

  genreBars(M) {
    const by = {};
    M.filter(m => m.genre).forEach(m => { const g = genreLabel(m.genre, m.sub, m.band); by[g] = by[g] || { v: 0, best: !this.offBest(m) }; by[g].v++; });
    const keys = Object.keys(by).sort((a, b) => by[b].v - by[a].v);
    if (!keys.length) return '<p class="muted small">還沒有同學選文體。</p>';
    return this.bars(keys.map(g => ({ label: `${esc(g)}${by[g].best && M[0].best ? ' <span class="tag">題目建議</span>' : ''}`, v: by[g].v, text: `${by[g].v} 人`, cls: by[g].best ? '' : 'muted' })));
  },

  /* ---------- 單一學生：寫作歷程 ---------- */
  detailHTML(row) {
    const m = this.metrics(row);
    if (!m.time) return '';
    let html = `<h3>寫作歷程</h3><div class="tbl-wrap"><table class="heat mini"><thead><tr>${[1, 2, 3, 4].map(n => `<th class="c">${STAGE_SHORT[n]}</th>`).join('')}<th class="c">合計</th></tr></thead>
      <tbody><tr>${[1, 2, 3, 4].map(n => `<td class="c num">${m.time[n - 1] == null ? '—' : this.f1(m.time[n - 1]) + ' 分'}</td>`).join('')}<td class="c num"><b>${this.f1(m.total)} 分</b></td></tr></tbody></table></div>`;
    if (m.paras.some(p => p.turns || p.hints || p.cheats)) {
      html += `<div class="tbl-wrap"><table class="heat mini"><thead><tr><th>寫作室段落</th><th class="c">回答</th><th class="c">提示</th><th class="c">攔截</th><th class="c">有效時間</th></tr></thead><tbody>
        ${m.paras.map((p, i) => `<tr><td>第 ${i + 1} 段・${esc(p.role)}</td><td class="c num">${p.turns}</td><td class="c num">${p.hints}</td><td class="c num">${p.cheats}</td><td class="c num">${p.mins ? this.f1(p.mins) + ' 分' : '—'}</td></tr>`).join('')}</tbody></table></div>`;
    }
    return html;
  },

  /* ---------- 下載 CSV ---------- */
  csv(T) {
    const M = (T.rows || []).map(r => this.metrics(r)).filter(m => m.aid === this.aid).sort((a, b) => (+a.seat) - (+b.seat));
    if (!M.length) return toast('沒有資料可以下載');
    const q = v => { const s = String(v == null ? '' : v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const t = v => v == null ? '' : this.f1(v);
    const head = ['座號', '題目', '目前進度', '題目分析(分)', '文體選擇(分)', '文章架構(分)', '寫作室(分)', '合計(分)', '回答次數', '提示次數', '代寫攔截', '字數', '目標字數', '自我檢核項數', '修改段數', '文體', '更新時間'];
    const lines = M.map(m => [m.seat, m.title, m.submitted ? '已繳交' : STAGE_NAMES[m.stage], ...(m.time || [null, null, null, null]).map(t), t(m.total), m.turns, m.helps, m.cheats, m.words, m.goal, m.selfChecks == null ? '' : m.selfChecks, m.revised == null ? '' : m.revised, m.genreName, m.row.updated].map(q).join(','));
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + [head.join(','), ...lines].join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    a.download = `寫作歷程_${M[0].title}_${new Date().toISOString().slice(0, 10)}.csv`; a.click();
  },

  /* ---------- 示範班級（全為虛構，只有座號） ---------- */
  DEMO: [
    // 座號, 進度(5=已繳交), 文體, ①②③④ 有效分鐘（null=還沒到）, 提示, 攔截, 字數
    [1, 5, 'narrative', 4.2, 2.8, 7.1, 24.3, 1, 0, 286], [2, 4, 'narrative', 5.1, 2.2, 9.4, 16.2, 2, 0, 148],
    [3, 3, 'narrative', 6.3, 3.6, 10.8, null, 0, 0, 0], [5, 5, 'narrative', 3.4, 2.1, 6.2, 21.8, 0, 1, 241],
    [6, 4, 'narrative', 7.2, 4.8, 9.6, 20.7, 5, 2, 96], [7, 5, 'lyric', 3.9, 5.7, 8.3, 27.1, 1, 0, 305],
    [8, 1, '', 12.8, null, null, null, 0, 0, 0], [9, 5, 'narrative', 3.1, 2.4, 7.4, 25.2, 1, 0, 312],
    [10, 4, 'narrative', 4.4, 3.2, 8.1, 11.6, 1, 0, 73], [11, 5, 'narrative', 5.2, 3.1, 9.2, 29.6, 3, 0, 268],
    [12, 5, 'narrative', 4.1, 2.3, 6.4, 25.9, 2, 0, 294], [14, 2, 'lyric', 4.8, 7.3, null, null, 0, 0, 0],
    [15, 5, 'diary', 2.9, 1.8, 4.6, 14.7, 0, 0, 172], [16, 4, 'narrative', 5.8, 2.9, 17.6, 9.3, 4, 0, 61],
    [17, 3, 'narrative', 5.3, 3.4, 21.2, null, 0, 0, 0], [18, 5, 'narrative', 4.0, 2.7, 9.7, 28.4, 2, 0, 330],
    [19, 5, 'lyric', 6.1, 4.2, 8.8, 31.2, 4, 1, 276], [20, 4, 'narrative', 3.2, 2.0, 7.3, 18.9, 1, 0, 188],
    [22, 5, 'narrative', 4.3, 2.2, 7.9, 23.4, 1, 0, 259], [23, 4, 'narrative', 4.9, 3.8, 11.7, 35.6, 6, 1, 142],
    [24, 5, 'narrative', 3.3, 2.6, 5.8, 19.6, 0, 0, 160], [25, 3, 'narrative', 4.1, 2.4, 8.7, null, 0, 0, 0],
    [26, 4, 'narrative', 5.6, 3.1, 8.4, 14.2, 2, 0, 121], [28, 5, 'narrative', 4.7, 2.1, 7.2, 26.1, 1, 0, 288],
  ],

  /* 已繳交示範同學的作文（虛構示範內容，依座號；段數對應各自文體的段落架構） */
  DEMO_ESSAYS: {
    1: ['二年級暑假的一個星期天早上，爸爸帶我到河堤旁的腳踏車道，說今天要教我騎沒有輔助輪的腳踏車。我看著那台藍色的腳踏車，心裡又緊張又期待。',
      '剛開始，爸爸在後面扶著座椅，我一踩踏板，車子就歪來歪去。我跌倒了好幾次，膝蓋都磨破皮了，痛得我想哭。爸爸蹲下來對我說：「眼睛看前面，不要看腳下，你一定可以的！」',
      '我吸了一口氣，再試一次。騎著騎著，風吹在臉上涼涼的，我回頭一看，才發現爸爸早就放手了，他站在很遠的地方對我拍手。我開心得大叫：「我會騎了！」',
      '這一天讓我知道，只要不放棄，困難的事也能做到。現在每次騎車經過河堤，我都會想起爸爸的笑容。'],
    5: ['三年級的暑假，媽媽幫我報名了游泳課。我從小就怕水，第一天走到泳池邊，聞到濃濃的消毒水味道，我的腳一直發抖。',
      '第一次把頭放進水裡，我就嗆到了，鼻子又酸又痛。我哭著說不想學了，教練卻笑著說：「怕水很正常，我們一步一步來。」後來我每天先練憋氣，再練漂浮，慢慢不那麼害怕了。',
      '最後一天要測驗游二十五公尺。我游到一半，手好痠，很想停下來，可是聽到同學在旁邊喊加油，我就咬著牙繼續划。摸到池邊的那一刻，我高興得在水裡跳了起來。',
      '那天是我最難忘的一天，因為我打敗了心裡的害怕。以後遇到困難，我也要像學游泳一樣，一步一步慢慢來。'],
    9: ['去年十月的運動會，是我最難忘的一天。那天天氣很好，操場上插滿了彩色的旗子，到處都是加油的聲音。',
      '我們班參加大隊接力，我是倒數第二棒。輪到我的時候，我們班落後別班一大截，我緊張得手心都是汗。我接過棒子，用盡全身的力氣往前衝，耳朵只聽得到自己的心跳聲。',
      '我追過了一個人，再把棒子交給最後一棒的同學。他跑得像風一樣快，最後我們班得了第二名。大家抱在一起又叫又跳，老師也笑得好開心。',
      '雖然沒有得到第一名，可是我知道大家都盡力了。那天我學到，團結合作比名次更重要。'],
    11: ['寒假的一個早上，阿公帶我去港邊釣魚。天還沒亮，海風冷冷的，我穿著厚外套，跟著阿公提著水桶出門。',
      '阿公教我怎麼掛魚餌、怎麼拋竿。我等了好久都沒有魚上鉤，開始覺得無聊。阿公說：「釣魚要有耐心，魚才會來。」我只好安靜地坐著，看著海面上的浮標。',
      '突然，浮標往下一沉，釣竿彎得好厲害。阿公幫我一起慢慢收線，終於拉上來一條手掌那麼大的魚，魚鱗在陽光下閃閃發亮。',
      '回家的路上，我一直跟阿公說話。這一天讓我學到耐心，也讓我更喜歡和阿公在一起的時光。'],
    12: ['母親節那天早上，我決定自己煮早餐給媽媽吃。我比平常早起床，輕輕走進廚房，怕把家人吵醒。',
      '我先把吐司放進烤麵包機，再學媽媽的樣子煎荷包蛋。油一放進鍋子就劈哩啪啦地跳起來，我嚇得往後退了一步。第一顆蛋煎焦了，我有點想放棄，可是想到媽媽每天都這麼辛苦，我又打起精神再試一次。',
      '第二顆蛋終於煎得金黃金黃的。我把早餐端到桌上，媽媽看到時驚訝地說：「這是你做的嗎？」她吃了一口，笑著說好好吃。',
      '那天我覺得自己長大了。原來煮一頓早餐這麼不容易，以後我要多幫媽媽做家事。'],
    18: ['三年級的聖誕晚會，我第一次上台表演直笛。表演前，我躲在布幕後面，聽到台下好多人在說話，心臟跳得好快。',
      '輪到我們班的時候，我走上台，燈光照得我睜不開眼睛。我吹第一個音就吹錯了，台下有人笑了一下，我的臉一下子變得好燙。',
      '我想起老師說過：「錯了就繼續，不要停。」於是我深呼吸，跟著同學的節奏繼續吹。表演結束時，台下響起好大的掌聲。',
      '那天我學到，就算犯了錯，也不要放棄。現在我不再那麼害怕上台了。'],
    22: ['去年夏天颱風來的晚上，家裡突然停電了，四周一片黑漆漆的，只聽得到外面呼呼的風聲。',
      '我嚇得抱住媽媽。爸爸找出手電筒和蠟燭，把客廳照得亮亮的。我們沒辦法看電視，就一起玩猜謎遊戲，爸爸還用手電筒在牆上變出小狗和老鷹的影子。',
      '我笑得肚子都痛了，忘記了外面的風雨。那天晚上，我們全家擠在客廳一起睡覺，聽著雨聲慢慢睡著。',
      '雖然停電很不方便，可是那是我最難忘的一天，因為全家人一直在一起。'],
    28: ['四年級上學期，自然課老師讓我們每個人種一盆番茄。我每天放學都會去看它，幫它澆水。',
      '一開始只有小小的綠芽，後來慢慢長高，還開了黃色的小花。有一次風很大，我擔心它被吹倒，趕快把它搬到走廊上。',
      '終於有一天，我發現葉子下面長出一顆紅通通的番茄。我小心地把它摘下來，洗乾淨咬一口，酸酸甜甜的，比外面買的還好吃。',
      '那一天我好有成就感。我知道照顧一個生命需要耐心和責任，以後我還要再種別的植物。'],
    7: ['想起外婆家的那一天，我的心裡就暖暖的。那是外婆七十歲的生日，全家人都回到鄉下陪她過生日。',
      '我和表妹一起做了一張生日卡片，上面畫著外婆最喜歡的向日葵。外婆拿到卡片的時候，眼睛紅紅的，一直摸著我的頭說：「乖孫，謝謝你。」',
      '晚上，大家坐在院子裡吃蛋糕。天上的星星好多，蟲叫聲一陣一陣地傳來，外婆的笑聲比蟲叫聲還要響亮。',
      '那一天讓我知道，簡單的心意也能帶給家人快樂。我好希望每一年都能陪外婆過生日。'],
    19: ['每次看到教室裡那個空空的座位，我就想起轉學的好朋友，心裡酸酸的。',
      '記得他轉學前的最後一天，我們在操場邊的大樹下約定要一直當好朋友。他送我一張貼紙，上面寫著：「不要忘記我喔！」',
      '下課時，我常常一個人坐在那棵大樹下，看著樹葉被風吹得沙沙響，好像他還在旁邊跟我聊天。我也會想起我們在走廊上比賽射紙飛機，笑到停不下來的樣子。',
      '雖然我們不在同一個學校了，可是我會一直記得那一天。我想對他說：「我也不會忘記你！」'],
    15: ['十月十日　星期六　晴天。今天爸爸媽媽帶我和弟弟去動物園，我們一大早就出門了。',
      '我們看了長頸鹿、大象和猴子。長頸鹿的脖子好長，可以吃到很高的樹葉。猴子在樹上跳來跳去，還一直對著我們做鬼臉，弟弟看了笑個不停。',
      '今天真的很好玩，我覺得很開心。下次我還想再去，看看我最喜歡的熊貓'],
    24: ['我最難忘的一天是去年的生日。那天放學回家，家裡的燈都關著。',
      '我打開門的時候，爸爸媽媽和妹妹突然跳出來大喊：「生日快樂！」桌上放著一個巧克力蛋糕。',
      '吃完蛋糕，我打開禮物，是一盒我想要很久的樂高。然後我馬上就把它拼好了。',
      '那天我很開心，我覺得那是我最難忘的一天。'],
  },

  // 寫作室進行中的段落（全為虛構）：最後一段是目前正在審核的那一段
  DEMO_PARAS: {
    20: { g: 'pending', text: ['去年夏天的一個早上，我和爸爸、哥哥一起去爬山。出發的時候天空很藍，我背著水壺，心裡又興奮又緊張。',
      '走到一半，山路變得越來越陡，我的腳好痠，一直想停下來。哥哥在前面對我喊：「加油，快到了！」爸爸也伸出手拉我一把，我就一步一步慢慢往上走。',
      '終於走到山頂的時候，風呼呼的吹過來，我看到好大一片綠色的田和彎彎的河。我大聲的喊：「我做到了！」哥哥和爸爸都笑了，那一刻我覺得所有辛苦都不見了。'] },
    26: { g: 'pending', text: ['五月的第二個星期天是母親節，我一大早就起床，想偷偷幫媽媽做早餐。',
      '我把蛋打進碗裡，結果蛋殼也掉了進去，我趕快用湯匙一片一片撈起來。煎蛋的時候，鍋子發出滋滋的聲音，我嚇得往後退了一步。雖然蛋煎得有一點焦，可是聞起來好香，我把它小心的放在白盤子上。'] },
    6: { g: 'redo', note: '跌倒的時候，你心裡在想什麼？可以多寫一點。', text: ['運動會那天，我代表班上跑大隊接力。站在起跑線的時候，我的心跳得好快，手心直流汗。',
      '輪到我的時候，我接到棒子就一直往前衝。跑到一半，我的鞋帶鬆掉了，我跌倒在跑道上，膝蓋好痛。同學都在旁邊幫我加油。'] },
  },

  demoClass() {
    const t = TOPICS.find(x => x.id === 'm1'), band = 'mid', now = Date.now();
    let seed = 20261222;
    const rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let x = Math.imul(seed ^ seed >>> 15, 1 | seed); x = x + Math.imul(x ^ x >>> 7, 61 | x) ^ x; return ((x ^ x >>> 14) >>> 0) / 4294967296; };
    const works = LS.get('wc_demo_works', {});
    Object.keys(works).forEach(k => { if (k.endsWith('|m1')) delete works[k]; });
    const reviews = LS.get('wc_demo_reviews', {}); Object.keys(reviews).forEach(k => { if (k.endsWith('|m1')) delete reviews[k]; });
    const POS = { 1: ['關鍵詞找得很準', '題目的意思說得很清楚', '想表達的重點很明確'], 2: ['文體選得很合適', '理由說得很清楚'], 3: ['段落安排很清楚', '每一段的重點都扣緊題目'], 4: ['內容很具體，讀起來很生動', '段落分明，條理清楚', '結尾寫出了自己的感受，很棒'] };
    const ago = m => fmtTime(new Date(now - m * 60000));
    this.DEMO.forEach((d, idx) => {
      const [seat, stage, genre, t1, t2, t3, t4, helps, cheats, words] = d;
      const sub = genre === 'diary' ? 'diary' : '', g = genre === 'diary' ? 'practical' : genre;
      const st = newState(seat, { id: t.id, title: t.title, desc: t.desc, bank: t.id }, band);
      st.demo = true; st.stage = Math.min(stage, 5); st.maxStage = st.stage; st.submitted = stage === 5;
      st.time = { 1: t1 * 60000, 2: (t2 || 0) * 60000, 3: (t3 || 0) * 60000, 4: (t4 || 0) * 60000 };
      if (g) { st.s2.genre = g; st.s2.sub = sub; }
      // 前三站的示範內容（虛構）
      const pick = a => a[Math.floor(rnd() * a.length)];
      st.s1.keywords = pick(['難忘、一天', '難忘', '最難忘、一天']);
      st.s1.meaning = pick(['題目要我寫一件讓我忘不了的事', '寫一天裡發生的事，還要寫出為什麼難忘', '題目要我寫一件難忘的事和原因']);
      st.s1.focus = pick(['我想讓讀者知道不放棄就會成功', '這件事讓我學到要勇敢', '我最想說的是家人的陪伴很重要', '我想讓讀者知道那天我有多開心']);
      if (g) st.s2.reason = { narrative: pick(['因為題目要我寫一天發生的事情和經過', '因為要把事情的經過寫清楚']), lyric: pick(['因為我想寫出那天的心情', '我最想表達的是感動的心情']), practical: '因為寫的是一天裡的事，可以用日記寫' }[g];
      const c = [rnd() < 0.7, rnd() < 0.5, rnd() < 0.6];
      ['s1', 's2', 's3'].forEach((k, i) => { if (stage > i + 1 && c[i]) st[k].comments = 1; else if (stage > i + 1) st[k].skipped = true; });
      const PLANS = { narrative: ['那天的時間、地點和家人', '事情怎麼開始，遇到什麼困難', '最緊張、最開心的那一刻', '我學到了什麼'], lyric: ['想起那天心裡暖暖的', '那天發生的第一件事', '印象最深的畫面', '我想對家人說的話'], diary: ['日期、天氣，去了哪裡', '印象最深的事', '今天的心情'] };
      if (stage >= 3) { st.s3.key = structureKey(g, sub); st.s3.paras = STRUCTURES[st.s3.key].map((p, i) => ({ role: p.role, hint: p.hint, plan: (PLANS[st.s3.key] || [])[i] || '（示範內容）' })); }
      let turns = 0;
      if (stage >= 4) {
        const P = st.s3.paras.length, upto = stage === 5 ? P - 1 : Math.min(P - 1, Math.floor(words / 80));
        const w = [1, 2, 4, 1].slice(0, P), hp = new Array(P).fill(0), cp = new Array(P).fill(0), tp = [];
        for (let h = 0; h < helps; h++) { let r = rnd() * w.slice(0, upto + 1).reduce((a, b) => a + b, 0), i = 0; while (r > w[i] && i < upto) { r -= w[i]; i++; } hp[i]++; }
        for (let k = 0; k < cheats; k++) cp[Math.min(upto, 1 + Math.floor(rnd() * upto))]++;
        st.room.chats = []; st.paraTime = [];
        for (let i = 0; i <= upto; i++) {
          const n = i === upto && stage === 4 ? 1 + Math.floor(rnd() * 2) : 2 + Math.floor(rnd() * 3) + hp[i];
          const list = [{ who: 'ai', text: '（示範提問）' }];
          for (let k = 0; k < n; k++) { list.push({ who: 'me', text: '（示範回答）' }, { who: 'ai', text: '（示範提問）' }); turns++; }
          for (let k = 0; k < hp[i]; k++) list.push({ who: 'me', text: '💡 我想不出來，給我提示', hint: true }, { who: 'ai', text: '（示範提示）' });
          for (let k = 0; k < cp[i]; k++) list.push({ who: 'me', text: '（要求代寫，已攔截）', cheat: true }, { who: 'warn', text: '小教練不能幫你寫喔！' });
          st.room.chats.push(list); tp.push(n + hp[i] * 1.5);
        }
        const tw = tp.reduce((a, b) => a + b, 0);
        st.room.chats.forEach((_, i) => { st.paraTime[i] = Math.round(t4 * 60000 * tp[i] / tw); });
        st.room.idx = stage === 5 ? P : upto; st.room.started = true;
        const dp = stage === 4 && this.DEMO_PARAS[seat];
        if (dp) { st.room.paper = dp.text.slice(); st.room.idx = dp.text.length - 1; st.room.ready = dp.text.map(() => true); }
      }
      st.counts = { turns, helps, cheats };
      let w = words;
      if (stage === 5 && this.DEMO_ESSAYS[seat]) {
        st.room.paper = this.DEMO_ESSAYS[seat].slice(); st.room.ready = st.room.paper.map(() => true);
        st.room.review = Offline.ai('review', {}, st); w = countChars(st.room.paper.join(''));
        // 修改檢核：部分同學勾了自我檢核，幾位同學寫完後又在結尾補了一句（「修改前」少最後一句）
        const nSelf = reviseSelf(st).length;
        st.revise = { before: st.room.paper.slice(), at: now, checks: Array.from({ length: Math.floor(rnd() * (nSelf + 1)) }, (_, i) => i) };
        if ([1, 9, 12, 28].includes(seat)) { const L = st.revise.before.length - 1; st.revise.before[L] = st.revise.before[L].split('。')[0] + '。'; st.revise.checks = Array.from({ length: nSelf }, (_, i) => i); }
      }
      const row = { seat: String(seat), aid: 'm1', title: t.title, band, genre: g ? genreLabel(g, sub, band) : '', progress: stage === 5 ? '已繳交' : STAGE_NAMES[stage],
        c1: !!st.s1.comments, c2: !!st.s2.comments, c3: !!st.s3.comments, turns, helps, cheats, words: w, essayTitle: t.title, essay: paperText(st), review: reviewText(st.room.review),
        status: stage === 5 ? '已繳交' : '寫作中', updated: fmtTime(new Date(now - (this.DEMO.length - idx) * 97000)), state: JSON.stringify(st) };
      // 老師審核：已經走過的站都通過了（少數第一次被退回）；目前這一站有的在等老師、有的被請再修改
      st.req = {}; const rv = {}, passed = stage === 5 ? 3 : stage - 1;
      for (let n = 1; n <= passed; n++) {
        const twice = rnd() < 0.18, at = 90 - n * 18 - (idx % 5);
        st.req[n] = { round: twice ? 2 : 1, at: now - at * 60000 }; rv[n] = [];
        if (twice) rv[n].push({ time: ago(at + 6), round: 1, decision: 'redo', score: 2 + Math.floor(rnd() * 2), comment: REVIEW_COMMENTS[n][REVIEW_COMMENTS[n].length - 2] });
        rv[n].push({ time: ago(at - 3), round: st.req[n].round, decision: 'ok', score: 3 + Math.floor(rnd() * 3), comment: POS[n][Math.floor(rnd() * POS[n].length)] });
      }
      if ([8, 14, 3].includes(seat)) st.req[stage] = { round: 1, at: now - (3 + seat % 7) * 60000 };
      if (seat === 17) { st.req[3] = { round: 1, at: now - 25 * 60000 }; rv[3] = [{ time: ago(20), round: 1, decision: 'redo', score: 3, comment: '中間的段落可以再多想一些內容，第 3 段可以寫最精彩的那一刻。' }]; }
      if (stage === 5) {
        st.req[4] = { round: 1, at: now - (8 + idx % 6) * 60000 };
        if (seat === 15) rv[4] = [{ time: ago(4), round: 1, decision: 'redo', score: 3, comment: '日記寫得很清楚！第 3 段最後少了句號，改好再交給老師。' }];
        else if (seat !== 24 && seat !== 28) rv[4] = [{ time: ago(3 + idx % 4), round: 1, decision: 'ok', score: 3 + Math.floor(rnd() * 3), comment: POS[4][Math.floor(rnd() * POS[4].length)] }];
      }
      // 寫作室每一段的審核：寫完的都同意了；進行中的看 DEMO_PARAS（不用 rnd()，才不會改變其他示範數字）
      const dp = stage === 4 && this.DEMO_PARAS[seat], nPara = stage === 5 ? st.s3.paras.length : dp ? dp.text.length : 0;
      for (let i = 0; i < nPara; i++) {
        const at = 34 - i * 6 - idx % 4, cur = dp && i === nPara - 1;
        st.req[41 + i] = { round: 1, at: now - at * 60000 };
        if (!cur || dp.g === 'redo') rv[41 + i] = [{ time: ago(at - 2), round: 1, decision: cur ? 'redo' : 'ok', score: cur ? 3 : 4 + (seat + i) % 2, comment: cur ? dp.note : PARA_COMMENTS[(seat + i) % 2] }];
      }
      if (Object.keys(rv).length) reviews[seat + '|m1'] = rv;
      row.state = JSON.stringify(st);
      works[row.seat + '|m1'] = row;
    });
    LS.set('wc_demo_works', works);
    LS.set('wc_demo_reviews', reviews);
    // 作品牆：先放上四篇，並有一些貼紙
    LS.set('wc_demo_wall', { pub: ['1|m1', '7|m1', '9|m1', '22|m1'], st: { '1|m1': { like: 6, heart: 3, star: 4, wow: 1 }, '7|m1': { like: 4, heart: 7, star: 2 }, '9|m1': { like: 5, star: 6, wow: 2 }, '22|m1': { like: 3, heart: 2, wow: 4 } } });
    const cfg = LS.get('wc_demo_config', { className: '示範班級', band: 'mid', seats: 28, assignments: [] });
    cfg.seats = 28; cfg.band = 'mid'; if (!cfg.assignments.some(a => a.id === 'm1')) cfg.assignments.unshift({ id: 'm1', title: t.title, desc: t.desc, bank: 'm1' });
    LS.set('wc_demo_config', cfg);
    this.aid = 'm1';
  },

  demoClear() {
    const works = LS.get('wc_demo_works', {});
    const reviews = LS.get('wc_demo_reviews', {});
    Object.keys(works).forEach(k => { try { if (JSON.parse(works[k].state || '{}').demo) { delete works[k]; delete reviews[k]; } } catch (e) { /* 留著 */ } });
    LS.set('wc_demo_reviews', reviews);
    LS.set('wc_demo_works', works);
    const w = LS.get('wc_demo_wall', null);
    if (w) { w.pub = (w.pub || []).filter(k => works[k]); LS.set('wc_demo_wall', w); }
  },
};
