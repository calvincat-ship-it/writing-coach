/* 寫作引導小教練：國小版視覺元件（小教練角色、冒險路線、句型提示、段落結構圖）
   在 app.js 之前載入；函式執行時才用到 app.js 的 esc 等全域。 */

/* 小教練：自己畫的鉛筆角色（SVG，無外部圖檔） */
function mascot(cls = '', mood = 'smile') {
  const mouth = mood === 'wow' ? '<ellipse cx="32" cy="38.5" rx="2.6" ry="3.2" fill="#3a2a22"/>'
    : '<path d="M27.5 36.5 Q32 41.5 36.5 36.5" stroke="#3a2a22" stroke-width="2.2" fill="none" stroke-linecap="round"/>';
  return `<svg class="mascot ${cls}" viewBox="0 0 64 64" aria-hidden="true"><g transform="rotate(-10 32 34)">
    <rect x="19" y="4" width="26" height="11" rx="5" fill="#F7A8B8"/><rect x="19" y="13" width="26" height="6" fill="#C7CDD6"/>
    <rect x="19" y="18" width="26" height="29" rx="2" fill="#FFC93C"/><rect x="28" y="18" width="8" height="29" fill="#FFB31F"/>
    <path d="M19 46.5 H45 L32 62 Z" fill="#F5D6A6"/><path d="M28.6 58 H35.4 L32 62 Z" fill="#4a4a52"/>
    <circle cx="26.5" cy="29" r="3.2" fill="#3a2a22"/><circle cx="37.5" cy="29" r="3.2" fill="#3a2a22"/>
    <circle cx="27.6" cy="27.9" r="1.1" fill="#fff"/><circle cx="38.6" cy="27.9" r="1.1" fill="#fff"/>
    <ellipse cx="23" cy="35" rx="3" ry="1.8" fill="#FF8FA3" opacity=".7"/><ellipse cx="41" cy="35" rx="3" ry="1.8" fill="#FF8FA3" opacity=".7"/>${mouth}</g></svg>`;
}

/* 每一站的圖示與顏色 */
const STAGE_META = {
  1: { icon: '🔍', kid: '讀懂題目', color: '#EA7A12', soft: '#FFF1E0' },
  2: { icon: '🧭', kid: '選文體', color: '#7C4DDB', soft: '#F2ECFE' },
  3: { icon: '🧱', kid: '排段落', color: '#0E9C94', soft: '#E2F6F3' },
  4: { icon: '✍️', kid: '寫作文', color: '#2F74D0', soft: '#E7F0FC' },
  5: { icon: '🏆', kid: '完成', color: '#D9465F', soft: '#FDE9EE' },
};
const TOPIC_ICONS = { m1: '📅', m2: '🤝', m3: '🧹', m4: '✉️', h1: '🧗', h2: '📱', h3: '🏞️', h4: '📚' };

/* 句型提示：點了就放進輸入框，學生接著寫 */
const STARTERS = {
  's1.meaning': [['📖', '一件事', '題目要我寫一件'], ['🙋', '一個人', '題目要我寫一個人：'], ['🎁', '一樣東西', '題目要我介紹'], ['🏞️', '一個地方', '題目要我介紹一個地方：'], ['💬', '我的看法', '題目要我說出對'], ['✉️', '一封信', '題目要我寫一封信給']],
  's1.focus': [['💡', '我想讓讀者知道', '我想讓讀者知道'], ['🌱', '這件事讓我學到', '這件事讓我學到'], ['❤️', '我最想說的是', '我最想說的是']],
  's2.reason': [['🎯', '因為題目要我', '因為題目要我'], ['📝', '因為我想寫', '因為我想寫'], ['✨', '這種文體可以', '這種文體可以']],
};
/* 只算學生自己打的字（扣掉句型提示），避免點一下提示就算完成 */
function ownChars(path, text) {
  let t = String(text || '');
  (STARTERS[path] || []).forEach(s => { t = t.split(s[2]).join(''); });
  return countChars(t);
}

/* 寫作室的「擴寫靈感」按鈕 */
const IDEAS = [['👀', '看到', '我看到'], ['👂', '聽到', '我聽到'], ['👃', '聞到', '我聞到'], ['✋', '摸到', '我摸到'], ['💭', '心裡想', '我心裡想'], ['💬', '有人說', '有人說：「']];

/* 段落結構圖：記敘、抒情用「故事山」，其他用「漢堡寫作法」 */
const BURGER = { top: '#E9A23B', bottom: '#E9A23B', fill: ['#7CC35A', '#F2BC2E', '#EE7A62'] };
const MOUNTAIN = ['#EA7A12', '#7C4DDB', '#D9465F', '#0E9C94', '#2F74D0'];
function structShape(key) { return key === 'narrative' || key === 'lyric' ? 'mountain' : 'burger'; }
function paraColors(key, n) {
  if (structShape(key) === 'mountain') return Array.from({ length: n }, (_, i) => MOUNTAIN[i % MOUNTAIN.length]);
  return Array.from({ length: n }, (_, i) => i === 0 ? BURGER.top : i === n - 1 ? BURGER.bottom : BURGER.fill[(i - 1) % BURGER.fill.length]);
}
function structPic(key, paras, focus = -1) {
  const n = paras.length, col = paraColors(key, n);
  if (structShape(key) === 'mountain') {
    const W = 360, H = 150, xs = paras.map((_, i) => 44 + i * (W - 88) / Math.max(1, n - 1));
    const peak = Math.min(n - 1, Math.max(1, Math.round((n - 1) * 0.66)));
    const ys = paras.map((_, i) => i === peak ? 50 : i < peak ? 126 - (i / peak) * 76 : 90 + ((i - peak) / Math.max(1, n - 1 - peak)) * 34);
    const path = `M6 ${H - 4} L${xs.map((x, i) => `${x} ${ys[i]}`).join(' L')} L${W - 6} ${H - 4} Z`;
    return `<div class="struct-pic"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="故事山：${paras.map(p => esc(p.role)).join('、')}"><path d="${path}" fill="#EAF6E6" stroke="#9BCB8A" stroke-width="3" stroke-linejoin="round"/>
      ${paras.map((p, i) => `<g class="${i === focus ? 'on' : ''}"><circle cx="${xs[i]}" cy="${ys[i]}" r="15" fill="${col[i]}" stroke="#fff" stroke-width="3"/><text x="${xs[i]}" y="${ys[i] + 5.5}" text-anchor="middle" class="sn">${i + 1}</text>
        <text x="${xs[i]}" y="${ys[i] - 22}" text-anchor="middle" class="sl">${esc(p.role)}</text></g>`).join('')}</svg>
      <p class="cap">⛰️ 故事山：事情一路往上越來越精彩，山頂是最重要的地方，最後再走下山收尾</p></div>`;
  }
  return `<div class="struct-pic burger" role="img" aria-label="漢堡寫作法">${paras.map((p, i) => `<div class="layer ${i === 0 ? 'top' : i === n - 1 ? 'bottom' : 'mid'} ${i === focus ? 'on' : ''}" style="--c:${col[i]}"><b>${i + 1}</b>${esc(p.role)}</div>`).join('')}
    <p class="cap">🍔 漢堡寫作法：上下兩片麵包是開頭和結尾，中間的餡料是最重要的內容</p></div>`;
}

/* 慶祝的小彩帶 */
function confetti() {
  const box = document.createElement('div'); box.className = 'confetti'; box.setAttribute('aria-hidden', 'true');
  const bits = ['⭐', '🎉', '✨', '🌟', '🎊'];
  box.innerHTML = Array.from({ length: 26 }, (_, i) => `<span style="left:${(i * 37) % 100}%;animation-delay:${(i % 9) * 0.12}s;animation-duration:${2.2 + (i % 5) * 0.3}s">${bits[i % bits.length]}</span>`).join('');
  document.body.appendChild(box); setTimeout(() => box.remove(), 4200);
}

/* 🔊 唸給我聽：瀏覽器內建語音合成（不用 AI、不收費），優先用臺灣國語的聲音 */
const Voice = {
  ok: 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window, voice: null, btn: null,
  pick() { const vs = speechSynthesis.getVoices(); this.voice = vs.find(v => /zh[-_]TW/i.test(v.lang)) || vs.find(v => /zh[-_](HK|Hant)/i.test(v.lang)) || vs.find(v => /^zh/i.test(v.lang)) || null; },
  clean: t => String(t || '').replace(/\p{Extended_Pictographic}\uFE0F?/gu, '').replace(/\s+/g, ' ').trim(),
  stop() { if (this.ok) speechSynthesis.cancel(); if (this.btn) this.btn.classList.remove('on'); this.btn = null; },
  say(text, btn) {
    if (!this.ok) return;
    const same = this.btn && this.btn === btn;
    this.stop(); if (same) return;
    const u = new SpeechSynthesisUtterance(this.clean(text));
    if (!this.voice) this.pick();
    u.lang = 'zh-TW'; if (this.voice) u.voice = this.voice; u.rate = 0.9;
    this.btn = btn || null; if (btn) btn.classList.add('on');
    u.onend = u.onerror = () => { if (btn) btn.classList.remove('on'); if (this.btn === btn) this.btn = null; };
    speechSynthesis.speak(u);
  },
};
if (Voice.ok) { Voice.pick(); speechSynthesis.onvoiceschanged = () => Voice.pick(); }
function sayBtn(text) {
  return Voice.ok ? `<button type="button" class="say-btn" data-act="say"${text != null ? ` data-say="${esc(text)}"` : ''} aria-label="唸給我聽" title="唸給我聽">🔊</button>` : '';
}

/* 🎤 用說的：瀏覽器的語音辨識（Chrome、Edge、iPad Safari 支援；語音會送到瀏覽器廠商的伺服器辨識） */
const Mic = {
  SR: window.SpeechRecognition || window.webkitSpeechRecognition || null, rec: null, btn: null,
  stop() { if (this.rec) { try { this.rec.stop(); } catch (e) { /* 已停止 */ } } },
  toggle(btn, input) {
    if (!this.SR || !input || input.disabled) return;
    if (this.rec) return this.stop();
    const rec = new this.SR(), base = input.value.replace(/\s+$/, '');
    rec.lang = 'zh-TW'; rec.interimResults = true; rec.continuous = false; rec.maxAlternatives = 1;
    rec.onresult = e => { let t = ''; for (let i = 0; i < e.results.length; i++) t += e.results[i][0].transcript; input.value = base + t; };
    rec.onerror = e => { if (e.error === 'not-allowed' || e.error === 'service-not-allowed') toast('請允許瀏覽器使用麥克風，才能用說的喔'); else if (e.error !== 'aborted' && e.error !== 'no-speech') toast('沒有聽清楚，再說一次看看'); };
    rec.onend = () => { btn.classList.remove('on'); this.rec = null; input.focus(); };
    this.rec = rec; this.btn = btn; btn.classList.add('on');
    try { rec.start(); Voice.stop(); } catch (e) { btn.classList.remove('on'); this.rec = null; }
  },
};
function micBtn() { return Mic.SR ? `<button type="button" class="btn plain mic-btn" data-act="mic" title="用說的" aria-label="用說的">🎤<span>用說的</span></button>` : ''; }
