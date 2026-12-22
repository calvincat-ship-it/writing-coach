/* 寫作引導小教練：設定區「換班與備份」
   - 備份：把作品、歷程、審核紀錄、作品牆和班級設定下載成一個 .json 檔
   - 重置：一定要先下載備份。後端用 stamp 核對，備份後資料有變動就不給重置
   - 還原：把備份檔放回空的班級（例如想查看以前的班）
   - 示範模式用 offline()，資料在這台電腦的 localStorage；和真正的後端備份檔不能互用
   在 app.js 之前載入；函式執行時才用到 app.js 的全域。 */

const ClassData = {
  last: null,   // 最近一次備份：{ stamp, name }

  card(T) {
    const n = T.rows.length, done = T.rows.filter(r => r.status === '已繳交').length, old = T.ver < 2;
    return `<div class="card"><h2>🔁 換班與備份</h2>
      <p class="muted">${n ? `目前有 ${n} 份寫作紀錄，其中 ${done} 篇已繳交。` : '目前沒有學生資料。'}要換新的班級時，先備份，再重置。</p>
      ${old ? this.updateTip('你的後端是舊版，要先更新才能使用這一區。') : ''}
      <div class="cls-row"><div><b>備份</b><p class="small muted">下載一個檔案，包含作文、寫作歷程、審核紀錄、作品牆和班級設定。想留可以直接閱讀的版本，請到作品區匯出 Word。</p></div><button class="btn ghost" data-act="cBackup" ${old ? 'disabled' : ''}>⬇ 下載備份</button></div>
      <div class="cls-row"><div><b>重置</b><p class="small muted">清空這一班的資料，準備給新的班級使用。教師密碼、AI 金鑰和學生連結都不變。</p></div><button class="btn danger line" data-act="cResetOpen" ${old ? 'disabled' : ''}>重置，換新的班</button></div>
      <div class="cls-row"><div><b>還原</b><p class="small muted">把以前的備份檔放回來查看。要在沒有學生資料時才能使用。</p></div><button class="btn plain" data-act="cPick" ${old || n ? 'disabled' : ''}>選擇備份檔</button><input type="file" id="cFile" accept=".json,application/json" hidden></div></div>`;
  },

  updateTip(title, more = '') {
    return `<div class="cls-warn"><b>${title}</b>${more}到試算表「擴充功能 → Apps Script」，把內容全部換成新的程式碼並儲存，再到「部署 → 管理部署作業 → 鉛筆圖示」，版本選「新版本」後部署。資料、密碼和學生連結都不會變。<div class="btn-row" style="margin-top:8px"><button class="btn sm" data-act="gCopy">📋 複製程式碼</button></div></div>`;
  },

  fileName(b) {
    const d = new Date(b.at), p = x => String(x).padStart(2, '0'), name = String(b.config.className || '').replace(/[\\/:*?"<>|\s]/g, '');
    return `寫作教練備份_${name ? name + '_' : ''}${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.json`;
  },

  async backup(btn) {
    const label = btn.textContent; btn.disabled = true; btn.textContent = '備份中…';
    try {
      const { backup } = await API.call('t_backup', { pin: Teacher.pin }), name = this.fileName(backup);
      const url = URL.createObjectURL(new Blob([JSON.stringify(backup)], { type: 'application/json' })), a = document.createElement('a');
      a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 60000);
      this.last = { stamp: backup.stamp, name };
      toast('✅ 已下載備份檔', 3500);
    } catch (e) { toast('⚠ 備份失敗：' + e.message, 5000); }
    btn.disabled = false; btn.textContent = label;
    if ($('#rsBox')) this.drawSteps();
  },

  /* ---------- 重置：下載備份 → 確認檔案 → 輸入「重置」 ---------- */
  openReset() {
    if (Teacher.dirty()) return toast('設定有修改還沒儲存，請先按「儲存設定」', 4000);
    this.last = null;
    $('#modal').innerHTML = `<div class="modal-box" id="rsBox"><div class="btn-row" style="justify-content:space-between"><h2 style="margin:0">重置，換新的班</h2><button class="btn plain sm" data-act="tClose">取消</button></div>
      <div class="rs-two"><div><b>會清空</b><ul><li>全班的作文和寫作歷程</li><li>老師的審核紀錄</li><li>作品牆和貼紙</li><li>班級名稱、指派的題目</li></ul></div>
        <div><b>會保留</b><ul><li>教師密碼、AI 金鑰</li><li>AI 開關、老師審核開關</li><li>年段、座號人數</li><li>學生連結和 QR code</li></ul></div></div>
      <p class="small muted">請等全班都停筆再重置。前一班還開著的網頁，之後寫的內容不會再存進來。</p>
      <ol class="rs-steps"><li id="rs1"></li><li id="rs2"><label class="tog"><input type="checkbox" id="rsSeen"> 我已經在「下載」資料夾看到這個檔案</label></li>
        <li id="rs3">輸入「重置」兩個字：<input type="text" id="rsWord" autocomplete="off" aria-label="輸入重置兩個字"></li></ol>
      <div class="btn-row"><button class="btn danger" data-act="cReset" id="rsGo" disabled>清空這一班的資料</button></div></div>`;
    $('#modal').hidden = false; this.drawSteps();
  },
  drawSteps() {
    const has = !!this.last;
    $('#rs1').innerHTML = has ? `✅ 已下載備份：<b>${esc(this.last.name)}</b>` : '<button class="btn sm" data-act="cBackup">⬇ 先下載備份</button>';
    if (!has) { $('#rsSeen').checked = false; $('#rsWord').value = ''; }
    $('#rsSeen').disabled = $('#rsWord').disabled = !has;
    $('#rs2').classList.toggle('off', !has); $('#rs3').classList.toggle('off', !has);
    $('#rsGo').disabled = !(has && $('#rsSeen').checked && $('#rsWord').value.trim() === '重置');
  },
  async reset(btn) {
    if (!this.last) return;
    btn.disabled = true; btn.textContent = '清空中…';
    try {
      const r = await API.call('t_reset', { pin: Teacher.pin, stamp: this.last.stamp });
      this.last = null; await this.refresh(r.config);
      $('#modal').hidden = true; toast('✅ 已重置，可以設定新的班級了', 4500);
      const f = $('#cfName'); if (f) f.focus();
    } catch (e) { toast('⚠ 沒有重置：' + e.message, 6000); btn.textContent = '清空這一班的資料'; this.last = null; this.drawSteps(); }
  },

  /* ---------- 還原 ---------- */
  async restore(file) {
    let b;
    try { b = JSON.parse(await file.text()); } catch (e) { return toast('⚠ 讀不懂這個檔案，請選擇之前下載的備份檔', 5000); }
    if (!b || b.app !== 'writing-coach' || b.kind !== 'class-backup') return toast('⚠ 這不是寫作引導小教練的備份檔', 5000);
    if (!!b.demo !== API.demo) return toast(b.demo ? '⚠ 這是示範模式的備份，只能在示範模式還原' : '⚠ 這是正式班級的備份，請先連線並登入再還原', 5000);
    const works = b.demo ? Object.keys(b.data.works) : b.sheets.works;
    if (!confirm(`要還原「${b.config.className || '沒有班級名稱'}」的備份嗎？\n備份時間：${new Date(b.at).toLocaleString('zh-TW')}\n寫作紀錄：${works.length} 份\n\n目前的班級名稱和題目會換成備份的內容。`)) return;
    try { const r = await API.call('t_restore', { pin: Teacher.pin, backup: b }); await this.refresh(r.config); toast('✅ 已還原備份', 4000); }
    catch (e) { toast('⚠ 沒有還原：' + e.message, 6000); }
  },

  async refresh(config) {
    App.cfg = config; App.state = null; LS.del('wc_current'); tidyDrafts();
    Teacher.setCfg(config); Insight.aid = ''; await Teacher.load(true); Teacher.draw();
  },

  /* ---------- 示範模式：資料在這台電腦 ---------- */
  offline(action, p) {
    const cfg = () => Object.assign({ className: '', band: 'mid', seats: 28, assignments: [], gate: true, aiCoach: true }, LS.get('wc_demo_config', { className: '示範班級' }));
    const data = () => ({ works: LS.get('wc_demo_works', {}), reviews: LS.get('wc_demo_reviews', {}), wall: LS.get('wc_demo_wall', {}) });
    const stamp = () => { const s = JSON.stringify([data(), cfg()]); let h = 5381; for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(36) + '-' + s.length; };
    if (action === 't_backup') return { ok: true, backup: { app: 'writing-coach', kind: 'class-backup', v: 1, demo: true, at: new Date().toISOString(), config: cfg(), data: data(), stamp: stamp() } };
    if (action === 't_reset') {
      if (p.stamp !== stamp()) throw new Error('備份之後又有新的資料，請再下載一次備份');
      ['wc_demo_works', 'wc_demo_reviews', 'wc_demo_wall', 'wc_my_stickers'].forEach(k => LS.del(k));
      Object.keys(localStorage).filter(k => k.startsWith('wc_state_demo_')).forEach(k => localStorage.removeItem(k));
      LS.set('wc_demo_config', Object.assign(cfg(), { className: '', assignments: [] }));
    } else {
      if (Object.keys(data().works).length) throw new Error('目前還有學生資料，請先備份並重置，再還原');
      const d = p.backup.data; LS.set('wc_demo_works', d.works); LS.set('wc_demo_reviews', d.reviews); LS.set('wc_demo_wall', d.wall); LS.set('wc_demo_config', p.backup.config);
    }
    return { ok: true, config: cfg() };
  },
};

document.addEventListener('input', e => { if (e.target.id === 'rsSeen' || e.target.id === 'rsWord') ClassData.drawSteps(); });
document.addEventListener('change', e => { if (e.target.id === 'cFile' && e.target.files[0]) { const f = e.target.files[0]; e.target.value = ''; ClassData.restore(f); } });
