/* 寫作引導小教練：班級作品牆（#wall）
   老師在老師專區挑選作品放上作品牆；學生只看得到座號與作文，可以送貼紙鼓勵（每台裝置每種貼紙每篇一次）。
   在 app.js 之前載入；函式執行時才用到 app.js 的全域。 */

const STICKERS = [['like', '👍', '讚'], ['heart', '❤️', '好喜歡'], ['star', '🌟', '寫得好'], ['wow', '😮', '好特別']];
const WALL_TINTS = ['#FFF1E0', '#F2ECFE', '#E2F6F3', '#E7F0FC', '#FDE9EE', '#F4F9E4'];

const Wall = {
  items: [], open: {}, aid: '', err: '',

  async show() {
    $('#app').className = 'kid';
    $('#app').innerHTML = this.head() + '<main><div class="boot">作品牆載入中…</div></main>';
    try { const r = await API.call('wall'); this.items = r.items || []; this.err = ''; }
    catch (e) { this.items = []; this.err = e.message; }
    this.draw();
  },

  head() {
    return `<header class="topbar"><div class="brand">${mascot('mini')}寫作引導小教練</div>
      <div class="top-right">${API.demo ? '<span class="chip demo">示範模式</span>' : ''}<a class="link-btn" href="#">✏️ 回去寫作文</a></div></header>`;
  },

  given(key, kind) { return !!LS.get('wc_my_stickers', {})[key + '|' + kind]; },

  draw() {
    const aids = [...new Set(this.items.map(x => x.aid))];
    if (!aids.includes(this.aid)) this.aid = aids[0] || '';
    const list = this.items.filter(x => x.aid === this.aid).sort((a, b) => (+a.seat) - (+b.seat));
    const intro = '這裡是班級作品牆！讀一讀同學的作文，送一張貼紙鼓勵他吧！';
    const tabs = aids.length > 1 ? `<div class="wall-tabs">${aids.map(a => { const it = this.items.find(x => x.aid === a); return `<button class="${a === this.aid ? 'on' : ''}" data-act="wallTopic" data-v="${esc(a)}">${TOPIC_ICONS[a] || '📝'} ${esc(it.title)}</button>`; }).join('')}</div>` : '';
    const cards = list.map((x, i) => {
      const paras = String(x.essay || '').split('\n').map(p => p.trim()).filter(Boolean), open = !!this.open[x.key];
      const text = paras.join(''), short = text.length > 70 ? text.slice(0, 70) + '……' : text;
      return `<article class="wall-card" style="--t:${WALL_TINTS[i % WALL_TINTS.length]}">
        <div class="wc-top"><span class="seat">${esc(x.seat)} 號</span>${x.genre ? `<span class="chip">${esc(x.genre)}</span>` : ''}${sayBtn(`${x.seat}號的作文，${x.essayTitle || x.title}。${text}`)}</div>
        <h3>${esc(x.essayTitle || x.title)}</h3>
        <div class="wc-body">${open ? paras.map(p => `<p>${esc(p)}</p>`).join('') : `<p>${esc(short)}</p>`}</div>
        ${text.length > 70 ? `<button class="link-btn" data-act="wallOpen" data-k="${esc(x.key)}">${open ? '收起來' : '📖 讀全文'}</button>` : ''}
        <div class="stickers">${STICKERS.map(([k, ic, nm]) => `<button class="${this.given(x.key, k) ? 'given' : ''}" data-act="wallSticker" data-k="${esc(x.key)}" data-v="${k}" title="${nm}" aria-label="送「${nm}」貼紙，目前 ${(x.stickers || {})[k] || 0} 張">
          <span>${ic}</span>${nm}<b>${(x.stickers || {})[k] || 0}</b></button>`).join('')}</div>
      </article>`;
    }).join('');
    $('#app').innerHTML = this.head() + `<main class="wall">
      <div class="hero-talk wall-hero">${mascot('big')}<div class="bubble big"><b>📚 班級作品牆</b><br>讀一讀同學的作文，<br>送一張貼紙鼓勵他吧！${sayBtn(intro)}</div></div>
      ${tabs}
      ${this.err ? `<div class="card"><p>連不上作品牆：${esc(this.err)}</p></div>` : list.length ? `<div class="wall-grid">${cards}</div>`
        : `<div class="card wall-empty">${mascot()}<p>老師還沒有把作品放上來喔！<br>寫完作文、交給老師，說不定下一個就是你。</p></div>`}
      <p class="note center">作品牆只顯示座號。每一種貼紙，每一篇作品只能送一次。</p></main>`;
  },

  actions: {
    wallTopic: a => { Wall.aid = a.dataset.v; Wall.draw(); },
    wallOpen: a => { Wall.open[a.dataset.k] = !Wall.open[a.dataset.k]; Wall.draw(); },
    wallSticker: async a => {
      const key = a.dataset.k, kind = a.dataset.v;
      if (Wall.given(key, kind)) return toast('你已經送過這個貼紙了，換一個試試看！');
      a.disabled = true;
      try {
        const r = await API.call('sticker', { key, kind });
        const it = Wall.items.find(x => x.key === key); if (it) it.stickers = r.stickers || it.stickers;
        const mine = LS.get('wc_my_stickers', {}); mine[key + '|' + kind] = true; LS.set('wc_my_stickers', mine);
        Wall.draw(); toast(`${STICKERS.find(s => s[0] === kind)[1]} 貼紙送出去了！`);
      } catch (e) { a.disabled = false; toast('⚠ ' + e.message, 3500); }
    },
  },
};

/* 示範模式的作品牆資料（只存在這台電腦） */
function wallItemOf(row, st) {
  return { key: row.seat + '|' + row.aid, seat: String(row.seat), aid: String(row.aid), title: row.title, essayTitle: row.essayTitle, essay: row.essay, genre: row.genre, stickers: st || {} };
}
const OfflineWall = {
  get() { const w = LS.get('wc_demo_wall', {}); return { pub: w.pub || [], st: w.st || {} }; },
  list() { const w = this.get(), works = LS.get('wc_demo_works', {}); return { ok: true, pub: w.pub, items: w.pub.filter(k => works[k]).map(k => wallItemOf(works[k], w.st[k])) }; },
  toggle(key, on) { const w = this.get(), i = w.pub.indexOf(key); if (on && i < 0) w.pub.push(key); if (!on && i >= 0) w.pub.splice(i, 1); LS.set('wc_demo_wall', w); return { ok: true, pub: w.pub }; },
  sticker(key, kind) {
    if (!STICKERS.some(s => s[0] === kind)) throw new Error('沒有這種貼紙');
    const w = this.get(); if (!w.pub.includes(key)) throw new Error('這篇作品不在作品牆上');
    const s = w.st[key] = w.st[key] || {}; s[kind] = (s[kind] || 0) + 1; LS.set('wc_demo_wall', w); return { ok: true, stickers: s };
  },
};
