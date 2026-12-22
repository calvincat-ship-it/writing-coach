/* 寫作引導小教練：學生連結與 QR code
   - QR 在瀏覽器裡自己產生（位元組模式、容錯 M、版本 1～40），不呼叫外部網站，後端網址不會外流
   - StudentQR：老師專區的學生連結、QR 小圖、放大顯示、下載圖片
   在 app.js 之前載入；函式執行時才用到 app.js 的全域。 */

const QR = (() => {
  // 容錯等級 M：每個區塊的校正碼字數、區塊數（索引＝版本）
  const EC = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28];
  const NB = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49];

  // GF(256) 與里德－所羅門校正碼
  const EXP = [], LOG = [];
  for (let i = 0, x = 1; i < 255; i++) { EXP[i] = EXP[i + 255] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; }
  const mul = (a, b) => a && b ? EXP[LOG[a] + LOG[b]] : 0;
  function ecc(data, n) {
    let g = [1];
    for (let i = 0; i < n; i++) { const h = new Array(g.length + 1).fill(0); g.forEach((c, j) => { h[j] ^= c; h[j + 1] ^= mul(c, EXP[i]); }); g = h; }
    const r = new Array(n).fill(0);
    data.forEach(d => { const f = d ^ r.shift(); r.push(0); for (let j = 0; j < n; j++) r[j] ^= mul(g[j + 1], f); });
    return r;
  }

  function rawBits(v) {   // 扣掉定位、對齊、格式與版本資訊後，可以放資料的格數
    let n = (16 * v + 128) * v + 64;
    if (v >= 2) { const a = Math.floor(v / 7) + 2; n -= (25 * a - 10) * a - 55; if (v >= 7) n -= 36; }
    return n;
  }
  const dataLen = v => Math.floor(rawBits(v) / 8) - EC[v] * NB[v];
  function alignPos(v) {
    if (v === 1) return [];
    const a = Math.floor(v / 7) + 2, step = v === 32 ? 26 : Math.ceil((v * 4 + 4) / (a * 2 - 2)) * 2, out = [6];
    for (let p = v * 4 + 10; out.length < a; p -= step) out.splice(1, 0, p);
    return out;
  }

  function codewords(bytes, v) {
    const bits = [], put = (val, n) => { for (let i = n - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
    put(4, 4); put(bytes.length, v < 10 ? 8 : 16); bytes.forEach(b => put(b, 8));
    const cap = dataLen(v) * 8;
    put(0, Math.min(4, cap - bits.length)); while (bits.length % 8) bits.push(0);
    const data = []; for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));
    for (let p = 0xec; data.length < dataLen(v); p ^= 0xec ^ 0x11) data.push(p);
    // 分區塊、加校正碼、交錯排列
    const total = Math.floor(rawBits(v) / 8), nb = NB[v], short = nb - total % nb, len = Math.floor(total / nb) - EC[v], blocks = [];
    for (let i = 0, k = 0; i < nb; i++) { const n = len + (i < short ? 0 : 1), d = data.slice(k, k + n); k += n; blocks.push({ d, e: ecc(d, EC[v]) }); }
    const out = [];
    for (let i = 0; i <= len; i++) blocks.forEach(b => { if (i < b.d.length) out.push(b.d[i]); });
    for (let i = 0; i < EC[v]; i++) blocks.forEach(b => out.push(b.e[i]));
    return out;
  }

  const MASKS = [(x, y) => (x + y) % 2, (x, y) => y % 2, (x, y) => x % 3, (x, y) => (x + y) % 3, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2,
    (x, y) => x * y % 2 + x * y % 3, (x, y) => (x * y % 2 + x * y % 3) % 2, (x, y) => ((x + y) % 2 + x * y % 3) % 2];

  function penalty(m) {
    const n = m.length; let s = 0, dark = 0;
    const line = get => {
      let run = 1, str = '';
      for (let i = 0; i < n; i++) { str += get(i) ? '1' : '0'; if (i && get(i) === get(i - 1)) { run++; if (run === 5) s += 3; else if (run > 5) s++; } else run = 1; }
      for (let i = 0; i + 11 <= n; i++) { const t = str.substr(i, 11); if (t === '10111010000' || t === '00001011101') s += 40; }
    };
    for (let k = 0; k < n; k++) { line(i => m[k][i]); line(i => m[i][k]); }
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      if (m[y][x]) dark++;
      if (x && y && m[y][x] === m[y - 1][x] && m[y][x] === m[y][x - 1] && m[y][x] === m[y - 1][x - 1]) s += 3;
    }
    return s + Math.floor(Math.abs(dark * 20 - n * n * 10) / (n * n)) * 10;
  }

  /* 文字 → 二維陣列（true＝黑）。mask 不給就挑最好掃的一種 */
  function make(text, mask) {
    const bytes = Array.from(new TextEncoder().encode(text));
    let v = 1; while (v <= 40 && 4 + (v < 10 ? 8 : 16) + bytes.length * 8 > dataLen(v) * 8) v++;
    if (v > 40) throw new Error('連結太長，無法做成 QR code');
    const n = v * 4 + 17, m = Array.from({ length: n }, () => new Array(n).fill(false)), fn = Array.from({ length: n }, () => new Array(n).fill(false));
    const set = (x, y, d) => { if (x >= 0 && y >= 0 && x < n && y < n) { m[y][x] = !!d; fn[y][x] = true; } };
    for (let i = 0; i < n; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    [[3, 3], [n - 4, 3], [3, n - 4]].forEach(([cx, cy]) => { for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const d = Math.max(Math.abs(dx), Math.abs(dy)); set(cx + dx, cy + dy, d !== 2 && d !== 4); } });
    const al = alignPos(v), last = al.length - 1;
    al.forEach((cx, i) => al.forEach((cy, j) => {
      if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) return;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }));
    const format = k => {   // 容錯 M 的代碼是 00，所以資料只有遮罩編號
      let r = k; for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
      const b = ((k << 10) | r) ^ 0x5412, bit = i => (b >>> i) & 1;
      for (let i = 0; i <= 5; i++) set(8, i, bit(i));
      set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8));
      for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
      for (let i = 0; i < 8; i++) set(n - 1 - i, 8, bit(i));
      for (let i = 8; i < 15; i++) set(8, n - 15 + i, bit(i));
      set(8, n - 8, true);
    };
    format(0);
    if (v >= 7) {
      let r = v; for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1f25);
      const b = (v << 12) | r;
      for (let i = 0; i < 18; i++) { const a = n - 11 + i % 3, c = Math.floor(i / 3); set(a, c, (b >>> i) & 1); set(c, a, (b >>> i) & 1); }
    }
    const cw = codewords(bytes, v); let k = 0;
    for (let right = n - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) {
        const x = right - j, y = ((right + 1) & 2) === 0 ? n - 1 - i : i;
        if (!fn[y][x] && k < cw.length * 8) { m[y][x] = !!((cw[k >> 3] >>> (7 - (k & 7))) & 1); k++; }
      }
    }
    const flip = q => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!fn[y][x] && MASKS[q](x, y) === 0) m[y][x] = !m[y][x]; };
    if (mask == null) {
      let best = Infinity;
      for (let q = 0; q < 8; q++) { flip(q); format(q); const s = penalty(m); if (s < best) { best = s; mask = q; } flip(q); }
    }
    flip(mask); format(mask);
    return m;
  }

  /* 四周留 4 格白邊，相機才認得出來 */
  function svg(text, cls = '') {
    const m = make(text), n = m.length + 8; let d = '';
    m.forEach((r, y) => { for (let x = 0; x < r.length; x++) if (r[x]) { let w = 1; while (r[x + w]) w++; d += `M${x + 4} ${y + 4}h${w}v1h-${w}z`; x += w; } });
    return `<svg class="${cls}" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges" role="img" aria-label="學生連結的 QR code"><rect width="${n}" height="${n}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
  }
  return { make, svg };
})();

const STUDENT_SITE = 'https://calvincat-ship-it.github.io/writing-coach/';

const StudentQR = {
  local() { return ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname); },
  // 本機預覽的網址平板打不開，所以改指向線上版
  link() { return API.url ? `${this.local() ? STUDENT_SITE : location.origin + location.pathname}?api=${encodeURIComponent(API.url)}` : ''; },
  className() { return ((Teacher.cfg || {}).className || '').trim(); },

  /* 老師專區「老師專區」卡片裡的學生連結與 QR code */
  rows() {
    const link = this.link();
    if (!link) return '<p class="small muted">連線後，這裡會出現學生連結和 QR code，學生用平板掃描就能進入。</p>';
    let code; try { code = QR.svg(link); } catch (e) { code = ''; }
    return `<div class="form-row"><span>學生連結</span><div class="copy-box"><input type="text" readonly id="stuLink" value="${esc(link)}"><button class="btn ghost sm" data-act="tCopy">複製</button></div></div>
      ${code ? `<div class="form-row"><span>學生 QR code</span><div class="qr-row"><button class="qr-thumb" data-act="tQrBig" aria-label="放大 QR code">${code}</button>
        <div><p class="small muted">學生用平板的相機掃描，就會直接進入學生端。${this.local() ? '<br>目前是本機預覽，連結和 QR code 會指向線上版。' : ''}</p>
        <div class="btn-row"><button class="btn sm" data-act="tQrBig">🔍 放大給全班掃</button><button class="btn plain sm" data-act="tQrSave">⬇ 下載圖片</button></div></div></div></div>` : ''}`;
  },

  big() {
    const name = this.className(), md = $('#modal');
    md.innerHTML = `<div class="modal-box qr-big"><div class="btn-row" style="justify-content:space-between"><h2 style="margin:0">📱 ${name ? esc(name) + '　' : ''}掃描後開始寫作文</h2><button class="btn plain sm" data-act="tClose">關閉</button></div>
      ${QR.svg(this.link(), 'qr-full')}
      <ol><li>打開平板的相機</li><li>對準 QR code</li><li>點畫面上跳出來的連結</li></ol></div>`;
    md.hidden = false;
  },

  /* 下載成 PNG：上面是班級名稱，中間是 QR code，下面是一句說明，可以直接印或貼到簡報 */
  canvas() {
    const m = QR.make(this.link()), cell = Math.floor(960 / (m.length + 8)), size = cell * (m.length + 8), top = 110, cv = document.createElement('canvas');
    cv.width = size; cv.height = size + top + 90;
    const c = cv.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, cv.width, cv.height); c.fillStyle = '#000';
    m.forEach((r, y) => r.forEach((on, x) => { if (on) c.fillRect((x + 4) * cell, top + (y + 4) * cell, cell, cell); }));
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = 'bold 48px "Noto Sans TC","Microsoft JhengHei","PingFang TC",sans-serif'; c.fillText([this.className(), '寫作引導小教練'].filter(Boolean).join('　'), size / 2, 72, size - 40);
    c.font = '34px "Noto Sans TC","Microsoft JhengHei","PingFang TC",sans-serif'; c.fillText('用平板的相機掃描，開始寫作文', size / 2, size + top + 26, size - 40);
    return cv;
  },
  save() {
    const a = document.createElement('a'); a.href = this.canvas().toDataURL('image/png');
    a.download = `學生QRcode${this.className() ? '_' + this.className().replace(/[\\/:*?"<>|]/g, '') : ''}.png`; a.click();
    toast('已下載 QR code 圖片');
  },
};
