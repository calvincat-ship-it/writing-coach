/* 寫作引導小教練：寫完後的「自己檢查一下」（修改檢核表）
   - 小教練自動檢查（規則判斷，不用 AI）：字數、扣緊題目、段尾標點、「然後」次數、太長的句子
   - 學生依文體自我檢核（勾選）
   - 所有段落第一次寫完時存一份「修改前」，之後在稿紙上的改動都算修改，可看前後對照
   在 app.js 之前載入；函式執行時才用到 app.js 的全域。 */

const REVISE_SELF = {
  narrative: ['開頭有交代時間、地點、人物', '有把事情的經過寫清楚', '有寫到看到、聽到或心裡的感覺', '結尾有寫出感受或學到什麼'],
  lyric: ['有寫出讓我有感覺的人、事、物', '有用事件或景物帶出心情', '心情的變化寫得清楚', '結尾把心情說清楚了'],
  expository: ['開頭說清楚要介紹什麼', '每一段只說明一個重點', '有舉例子或做比較', '結尾整理了重點'],
  argument: ['開頭清楚說出我的看法', '每個理由都有例子', '有想到反對的人會怎麼說', '結尾再次強調我的看法'],
  diary: ['有寫日期和天氣', '有寫今天印象最深的事', '有寫出自己的心情或想法'],
  letter: ['有稱呼和問候', '清楚說出寫信的目的', '有祝福語、署名和日期'],
  report: ['有介紹書名或活動', '有用自己的話寫內容重點', '有寫出自己的心得'],
  bookreport: ['有介紹書名、作者', '有用自己的話寫內容摘要', '有連結自己的經驗寫心得', '有寫推薦給誰'],
  speech: ['開場有向聽眾打招呼', '主題說得清楚', '有用例子或經驗說明', '結尾有呼籲大家'],
  email: ['主旨寫得清楚', '時間、地點、要做的事都寫了', '有提醒注意事項', '有結尾問候和署名'],
};

function reviseSelf(st) { return REVISE_SELF[st.s3.key] || REVISE_SELF.narrative; }
function reviseSnapshot(st) {
  if (!st.revise) st.revise = { before: st.room.paper.map(p => String(p || '')), at: Date.now(), checks: [] };
  return st.revise;
}
function reviseChanged(st) {
  const rv = st && st.revise; if (!rv) return [];
  return st.room.paper.map((p, i) => String(p || '').trim() !== String(rv.before[i] || '').trim() ? i : -1).filter(i => i >= 0);
}

function reviseAuto(st) {
  const paper = st.room.paper.map(p => String(p || '').trim()), text = paper.join(''), words = countChars(text), goal = BANDS[st.band].goal, out = [];
  out.push({ ok: words >= goal * 0.8, text: `字數：${words}／${goal} 字`, tip: `還差大約 ${Math.max(0, Math.round(goal * 0.8) - words)} 字。可以按段落旁的「回寫作室加細節」，補上看到、聽到或心裡想的。` });
  const kws = String(st.s1.keywords || '').split(/[、,，\s]+/).filter(Boolean);
  if (kws.length) {
    const hit = kws.filter(k => text.includes(k) || String(st.room.essayTitle || '').includes(k));
    out.push({ ok: hit.length > 0, text: hit.length ? `有扣緊題目（有寫到「${hit.join('、')}」）` : '文章裡還沒出現題目的關鍵詞', tip: `可以在開頭或結尾寫到「${kws.join('、')}」，讓讀者知道你在回答題目。` });
  }
  const noEnd = paper.map((p, i) => p && !/[。！？」』…]$/.test(p) ? i + 1 : 0).filter(Boolean);
  out.push({ ok: !noEnd.length, text: noEnd.length ? `第 ${noEnd.join('、')} 段最後少了標點` : '每一段最後都有標點符號', tip: '每一段的最後要加上句號「。」、問號「？」或驚嘆號「！」。' });
  const then = (text.match(/然後/g) || []).length;
  out.push({ ok: then <= 2, text: then <= 2 ? '「然後」沒有用太多' : `「然後」用了 ${then} 次`, tip: '可以換成「接著」「後來」「於是」「過了一會兒」。' });
  const longs = [...new Set(paper.flatMap((p, i) => p.split(/[。！？]/).some(s => countChars(s) > 45) ? [i + 1] : []))];
  out.push({ ok: !longs.length, text: longs.length ? `第 ${longs.join('、')} 段有一句話很長` : '句子長短剛好', tip: '一句話太長會讓人讀得很累，可以在適當的地方用句號分成兩句。' });
  return out;
}

function diffHTML(st, list) {
  return list.map(i => `<div class="diff"><b>第 ${i + 1} 段</b><div class="before"><span>改之前</span>${esc(st.revise.before[i] || '（原本沒有）')}</div><div class="after"><span>改之後</span>${esc(st.room.paper[i] || '')}</div></div>`).join('');
}

/* 稿紙下方的檢核卡 */
function reviseHTML(st) {
  const rv = st.revise; if (!rv) return '';
  const auto = reviseAuto(st), self = reviseSelf(st), changed = reviseChanged(st), okN = auto.filter(a => a.ok).length;
  const intro = '寫完了！自己檢查一下。先看小教練幫你找到的地方，再讀一遍作文，做到的就勾起來。發現可以改的地方，直接在稿紙上改。';
  return `<div class="revise-card">
    <div class="rv-head"><b>🔍 寫完了！自己檢查一下</b>${sayBtn(intro)}</div>
    <div class="rv-sec"><div class="rv-t">🤖 小教練幫你看了 ${auto.length} 個地方，${okN === auto.length ? '都沒問題！' : `有 ${auto.length - okN} 個可以再改`}</div>
      <ul class="rv-auto">${auto.map(a => `<li class="${a.ok ? 'ok' : 'todo'}"><span>${a.ok ? '✅' : '💡'}</span><div><b>${esc(a.text)}</b>${a.ok ? '' : `<div class="small">${esc(a.tip)}</div>`}</div></li>`).join('')}</ul></div>
    <div class="rv-sec"><div class="rv-t">✏️ 我自己檢查：讀一遍，做到了就勾起來（${rv.checks.length}／${self.length}）</div>
      <div class="rv-self">${self.map((t, i) => { const on = rv.checks.includes(i); return `<button type="button" class="${on ? 'on' : ''}" data-act="rvCheck" data-i="${i}" aria-pressed="${on}"><span class="cb">${on ? '✓' : ''}</span>${esc(t)}</button>`; }).join('')}</div></div>
    <div class="rv-sec"><div class="rv-t">📝 ${changed.length ? `我修改了 ${changed.length} 段` : '還沒有修改。發現可以改的地方，就直接在上面的稿紙改。'}${changed.length ? `<button class="link-btn" data-act="rvDiff">${App.showDiff ? '收起來' : '看看改了哪裡'}</button>` : ''}</div>
      ${App.showDiff && changed.length ? diffHTML(st, changed) : ''}</div>
  </div>`;
}

/* 老師專區：單一學生的修改紀錄 */
function reviseDetailHTML(st) {
  if (!st || !st.revise) return '';
  const self = reviseSelf(st), changed = reviseChanged(st), c = st.revise.checks;
  return `<h3>修改紀錄</h3><p class="small">自我檢核勾了 ${c.length}／${self.length} 項${c.length ? `（${c.map(i => esc(self[i])).join('、')}）` : ''}；寫完後修改了 ${changed.length} 段。</p>${diffHTML(st, changed)}`;
}
