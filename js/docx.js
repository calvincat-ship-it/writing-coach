/* 寫作引導小教練：純前端 .docx 產生器（無外部套件）
   匯出全班作文：第一頁為全班彙整表，之後每位已繳交同學一頁（作文、寫作歷程摘要、AI 回饋、老師評閱欄）。
   ZIP 與 XML 寫法參考課務編排 App 的 docx_gen.js，本檔獨立維護。在 app.js 之前載入，執行時才用到 Insight、BANDS 等全域。 */

const WCDocx = (() => {
  /* ---------- ZIP（store，不壓縮） ---------- */
  const CRC = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1); t[n] = c >>> 0; } return t; })();
  const crc32 = u8 => { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  const u8 = s => new TextEncoder().encode(s);
  const num = (a, v, n) => { for (let i = 0; i < n; i++) { a.push(v & 0xFF); v >>>= 8; } };
  function zip(files) {
    const local = [], central = []; let offset = 0;
    files.forEach(f => {
      const name = u8(f.name), crc = crc32(f.data), sz = f.data.length, lh = [], ch = [];
      num(lh, 0x04034b50, 4); num(lh, 20, 2); num(lh, 0x0800, 2); num(lh, 0, 2); num(lh, 0, 2); num(lh, 0, 2); num(lh, crc, 4); num(lh, sz, 4); num(lh, sz, 4); num(lh, name.length, 2); num(lh, 0, 2);
      const lhu = new Uint8Array(lh); local.push(lhu, name, f.data);
      num(ch, 0x02014b50, 4); num(ch, 20, 2); num(ch, 20, 2); num(ch, 0x0800, 2); num(ch, 0, 2); num(ch, 0, 2); num(ch, 0, 2); num(ch, crc, 4); num(ch, sz, 4); num(ch, sz, 4); num(ch, name.length, 2);
      num(ch, 0, 2); num(ch, 0, 2); num(ch, 0, 2); num(ch, 0, 2); num(ch, 0, 4); num(ch, offset, 4);
      central.push(new Uint8Array(ch), name); offset += lhu.length + name.length + sz;
    });
    const clen = central.reduce((a, x) => a + x.length, 0), eo = [];
    num(eo, 0x06054b50, 4); num(eo, 0, 2); num(eo, 0, 2); num(eo, files.length, 2); num(eo, files.length, 2); num(eo, clen, 4); num(eo, offset, 4); num(eo, 0, 2);
    const parts = local.concat(central, [new Uint8Array(eo)]), out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0));
    let pos = 0; parts.forEach(p => { out.set(p, pos); pos += p.length; });
    return out;
  }

  /* ---------- WordprocessingML ---------- */
  const x = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const FONT = '<w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="標楷體" w:cs="Times New Roman"/>';
  function run(text, o = {}) {
    const sz = o.sz || 24;
    const pr = `<w:rPr>${FONT}${o.bold ? '<w:b/><w:bCs/>' : ''}${o.color ? `<w:color w:val="${o.color}"/>` : ''}<w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/></w:rPr>`;
    return String(text == null ? '' : text).split('\n').map((ln, i) => `<w:r>${pr}${i ? '<w:br/>' : ''}<w:t xml:space="preserve">${x(ln)}</w:t></w:r>`).join('');
  }
  // o: sz bold color align(left|center|right) before after line indent(首行縮排字數) pageBreak keepNext
  function para(content, o = {}) {
    const runs = Array.isArray(content) ? content.map(c => typeof c === 'string' ? run(c, o) : run(c.t, Object.assign({}, o, c))).join('') : run(content, o);
    const pr = `<w:pPr>${o.keepNext ? '<w:keepNext/>' : ''}${o.pageBreak ? '<w:pageBreakBefore/>' : ''}<w:spacing w:before="${o.before || 0}" w:after="${o.after == null ? 80 : o.after}" w:line="${o.line || 300}" w:lineRule="auto"/>` +
      `${o.indent ? `<w:ind w:firstLineChars="${o.indent * 100}" w:firstLine="${o.indent * (o.sz || 24) * 10}"/>` : ''}${o.align ? `<w:jc w:val="${o.align === 'center' ? 'center' : o.align === 'right' ? 'right' : 'both'}"/>` : ''}</w:pPr>`;
    return `<w:p>${pr}${runs}</w:p>`;
  }
  // rows: [[cell…]…]，cell: 字串或 {t, bold, shade, align, sz, color, span}；o: widths(dxa), header(第一列為標題列), height(各列最小高度)
  function table(rows, o) {
    const W = o.widths, total = W.reduce((a, b) => a + b, 0);
    const b = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(s => `<w:${s} w:val="single" w:sz="4" w:space="0" w:color="8FA6A2"/>`).join('');
    const grid = `<w:tblGrid>${W.map(w => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>`;
    const body = rows.map((r, ri) => {
      let col = 0;
      const cells = r.map(c0 => {
        const c = typeof c0 === 'object' && c0 ? c0 : { t: c0 }, span = c.span || 1, w = W.slice(col, col + span).reduce((a, v) => a + v, 0); col += span;
        const head = o.header && ri === 0;
        const pr = `<w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${span > 1 ? `<w:gridSpan w:val="${span}"/>` : ''}${(c.shade || head) ? `<w:shd w:val="clear" w:color="auto" w:fill="${c.shade || 'E3F3F1'}"/>` : ''}<w:vAlign w:val="${c.valign || 'center'}"/></w:tcPr>`;
        return `<w:tc>${pr}${para(c.t == null ? '' : String(c.t), { sz: c.sz || o.sz || 20, bold: c.bold || head, color: c.color, align: c.align || o.align || 'center', after: 0, line: 260 })}</w:tc>`;
      }).join('');
      const h = o.height && o.height[ri];
      return `<w:tr><w:trPr><w:cantSplit/>${o.header && ri === 0 ? '<w:tblHeader/>' : ''}${h ? `<w:trHeight w:val="${h}" w:hRule="atLeast"/>` : ''}</w:trPr>${cells}</w:tr>`;
    }).join('');
    return `<w:tbl><w:tblPr><w:tblW w:w="${total}" w:type="dxa"/><w:jc w:val="center"/><w:tblBorders>${b}</w:tblBorders><w:tblLayout w:type="fixed"/>` +
      `<w:tblCellMar><w:left w:w="80" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar><w:tblLook w:val="04A0"/></w:tblPr>${grid}${body}</w:tbl>`;
  }
  function documentXml(inner) {
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' + inner +
      '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>';
  }
  function pack(inner, title) {
    const now = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
    const ct = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>';
    const rels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
      '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>';
    const core = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
      `<dc:title>${x(title)}</dc:title><dc:creator>寫作引導小教練</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created></cp:coreProperties>`;
    return zip([{ name: '[Content_Types].xml', data: u8(ct) }, { name: '_rels/.rels', data: u8(rels) }, { name: 'word/document.xml', data: u8(documentXml(inner)) }, { name: 'docProps/core.xml', data: u8(core) }]);
  }

  /* ---------- 內容 ---------- */
  const TEAL = '0C5F5A', SUB = '5B6B68';
  const f1 = v => v == null ? '—' : (Math.round(v * 10) / 10).toFixed(1);
  const stamp = () => { const d = new Date(), z = n => String(n).padStart(2, '0'); return `${d.getFullYear()}/${z(d.getMonth() + 1)}/${z(d.getDate())} ${z(d.getHours())}:${z(d.getMinutes())}`; };
  const hasEssay = m => String(m.row.essay || '').trim().length > 0;

  const starTxt = n => n ? '★'.repeat(n) + '☆'.repeat(5 - n) : '';
  const lastOf = (rv, n) => { const l = (rv || {})[n] || []; return l[l.length - 1] || null; };
  function studentPage(m, cls, first, rv) {
    const r = m.row, used = ['c1', 'c2', 'c3'].map(k => r[k] === true || r[k] === '是');
    const t = m.time ? `${f1(m.total)} 分（①${f1(m.time[0])}　②${f1(m.time[1])}　③${f1(m.time[2])}　④${f1(m.time[3])}）` : '—';
    let s = para([{ t: `${r.seat} 號`, color: TEAL }, { t: `　${r.title}`, color: TEAL }, { t: cls ? `　｜${cls}` : '', sz: 22, bold: false, color: SUB }], { sz: 28, bold: true, after: 120, pageBreak: !first, keepNext: true });
    s += table([
      [{ t: '文體', bold: true, shade: 'EEF7F6' }, m.genreName || '—', { t: '字數', bold: true, shade: 'EEF7F6' }, `${m.words} 字（目標 ${m.goal} 字）`],
      [{ t: '有效寫作時間', bold: true, shade: 'EEF7F6' }, { t: t, sz: 18 }, { t: '寫作室', bold: true, shade: 'EEF7F6' }, `回答 ${m.turns}・提示 ${m.helps}・攔截 ${m.cheats}`],
      [{ t: '請 AI 看想法', bold: true, shade: 'EEF7F6' }, `題目分析 ${used[0] ? '✓' : '—'}　文體 ${used[1] ? '✓' : '—'}　架構 ${used[2] ? '✓' : '—'}`, { t: '狀態', bold: true, shade: 'EEF7F6' }, `${r.status}（${r.updated || ''}）`],
    ], { widths: [1500, 3620, 1100, 3418], sz: 19 });
    s += para(r.essayTitle || r.title, { sz: 32, bold: true, align: 'center', before: 280, after: 160 });
    String(r.essay || '').split('\n').map(p => p.trim()).filter(Boolean).forEach(p => { s += para(p, { sz: 28, indent: 2, line: 420, after: 60, align: 'both' }); });
    if (r.review) {
      s += para('AI 老師的回饋', { sz: 22, bold: true, color: TEAL, before: 240, after: 60, keepNext: true });
      String(r.review).split('\n').map(l => l.replace(/\p{Extended_Pictographic}\uFE0F?\s?/gu, '').trim()).filter(l => l && !/^提醒：$/.test(l)).forEach(l => { s += para(l, { sz: 20, color: '444444', after: 20, line: 280 }); });
    }
    s += para('老師評閱', { sz: 22, bold: true, color: TEAL, before: 240, after: 60, keepNext: true });
    const stages = [1, 2, 3].map(n => { const r = lastOf(rv, n); return r && r.decision === 'ok' ? `${'①②③'[n - 1]} ${starTxt(r.score)}` : ''; }).filter(Boolean);
    if (stages.length) s += para(`前三站老師評分：${stages.join('　')}`, { sz: 19, color: SUB, after: 60, keepNext: true });
    const r4 = lastOf(rv, 4), ok4 = r4 && r4.decision === 'ok';
    s += table([[{ t: '等第／分數', bold: true, shade: 'EEF7F6' }, { t: ok4 && r4.score ? `${starTxt(r4.score)}（${r4.score} 顆星）` : '', align: 'left' }],
      [{ t: '老師的話', bold: true, shade: 'EEF7F6' }, { t: ok4 ? r4.comment || '' : '', align: 'left', valign: 'top', sz: 22 }]], { widths: [1500, 8138], height: [520, 1700] });
    return s;
  }

  function cover(M, meta) {
    const sub = M.filter(m => m.submitted), writing = M.filter(m => !m.submitted), notYet = Math.max(0, (meta.seats || 0) - M.length);
    const withEssay = sub.filter(hasEssay);
    let s = para(`「${meta.title}」全班作文彙整`, { sz: 36, bold: true, align: 'center', after: 120, color: TEAL });
    s += para(`${meta.className ? meta.className + '｜' : ''}${BANDS[meta.band] ? BANDS[meta.band].name : ''}｜目標 ${M[0] ? M[0].goal : ''} 字｜匯出時間 ${stamp()}`, { sz: 22, align: 'center', color: SUB, after: 60 });
    s += para(`已繳交 ${sub.length} 人、寫作中 ${writing.length} 人${notYet ? `、還沒開始 ${notYet} 人` : ''}。本檔收錄已繳交的 ${withEssay.length} 篇作文，每篇一頁。`, { sz: 22, align: 'center', after: meta.demo ? 40 : 200 });
    if (meta.demo) s += para('（示範資料：虛構班級，作文為示範內容）', { sz: 20, align: 'center', color: 'B45309', after: 200 });
    const head = ['座號', '進度', '文體', '字數', '有效時間（分）', '回答', '提示', '攔截', '備註'];
    const rows = M.map(m => [String(m.seat), m.submitted ? '已繳交' : STAGE_SHORT[m.stage].replace(/^\S+\s/, ''), m.genreName || '—', m.words ? String(m.words) : '—',
      m.time ? f1(m.total) : '—', String(m.turns), String(m.helps), String(m.cheats), m.submitted && m.words < m.goal * 0.6 ? '字數不足' : (m.cheats ? '曾要求代寫' : '')]);
    s += table([head, ...rows], { widths: [760, 1180, 1700, 860, 1500, 760, 760, 760, 1358], header: true, sz: 19 });
    s += para('有效時間：學生兩次操作間隔在 2 分鐘內才計入。只有座號，不含學生姓名。', { sz: 18, color: SUB, before: 120 });
    return s;
  }

  function download(bytes, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }));
    a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  const safe = s => String(s || '').replace(/[\\/:*?"<>|]/g, '_');

  return {
    /* 匯出一個題目的全班作文 */
    exportClass(T, aid) {
      const M = (T.rows || []).map(r => Insight.metrics(r)).filter(m => m.aid === aid).sort((a, b) => (+a.seat) - (+b.seat));
      if (!M.length) return toast('這個題目還沒有學生資料');
      const cfg = T.cfg || {}, title = M[0].title;
      const pages = M.filter(m => m.submitted && hasEssay(m));
      let inner = cover(M, { title, className: cfg.className, band: M[0].band, seats: Math.max(+cfg.seats || 0, M.length), demo: M.some(m => m.demo) });
      pages.forEach(m => { inner += studentPage(m, cfg.className, false, (T.reviews || {})[m.seat + '|' + m.aid]); });
      download(pack(inner, `${title} 全班作文彙整`), `全班作文_${safe(cfg.className ? cfg.className + '_' : '')}${safe(title)}_${new Date().toISOString().slice(0, 10)}.docx`);
      toast(`已匯出：彙整表＋${pages.length} 篇作文`);
    },
    /* 匯出單一學生 */
    exportOne(T, row) {
      const m = Insight.metrics(row), cfg = T.cfg || {};
      download(pack(studentPage(m, cfg.className, true, (T.reviews || {})[row.seat + '|' + row.aid]), `${row.seat} 號 ${row.title}`), `${safe(row.seat)}號_${safe(row.essayTitle || row.title)}.docx`);
    },
    _pack: pack, _cover: cover, _page: studentPage,
  };
})();
