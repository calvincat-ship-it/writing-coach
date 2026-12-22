/* 寫作引導小教練：老師專區「使用說明」（如何部署、如何操作）
   - 整區可折疊，兩個部分也可以分開折疊；展開狀態記在這台電腦（wc_guide）
   - 登入前就看得到，還沒部署的老師也能照著做
   - 內容和 backend/部署說明.md 一致；按鈕改名時兩邊都要改
   在 app.js 之前載入；函式執行時才用到 app.js 的全域。 */

const GUIDE_CODE_PAGE = 'https://github.com/calvincat-ship-it/writing-coach/blob/main/backend/Code.gs';

const Guide = {
  // 沒按過就用預設：整區收起；還沒連線先展開「如何部署」，已連線先展開「如何操作」
  isOpen(k) {
    const s = LS.get('wc_guide', {});
    return k in s ? s[k] : { all: false, deploy: API.demo, use: !API.demo }[k];
  },
  part(k, title, note, body) {
    return `<details class="g-part" data-guide="${k}" ${this.isOpen(k) ? 'open' : ''}><summary><b>${title}</b><span class="small muted">${note}</span></summary><div class="g-text">${body}</div></details>`;
  },

  card() {
    return `<details class="card guide" data-guide="all" ${this.isOpen('all') ? 'open' : ''}>
      <summary><h2>📘 使用說明</h2><span class="small muted">如何部署、如何操作</span></summary>
      ${this.part('deploy', '🔧 如何部署', '約 10 分鐘，只要做一次', this.deployHTML())}
      ${this.part('use', '👩‍🏫 如何操作', '上課前、上課中、下課後', this.useHTML())}</details>`;
  },

  deployHTML() {
    return `<p>部署後，全班的作文和審核紀錄會存進你自己的 Google 試算表。只想先試用的話不用部署，直接用示範模式就好，資料只留在這台電腦。</p>
      <h3>先準備</h3>
      <ul><li>一個 Google 帳號，建議用個人 Gmail。學校帳號可能不開放給沒有登入的學生使用。</li>
        <li>AI 金鑰（選用）：在 Claude Console 或 Google AI Studio 建立，會依用量計費。沒有金鑰也能上課。</li></ul>
      <h3>步驟</h3>
      <ol>
        <li><b>新增 Google 試算表</b>：打開 <a href="https://sheets.new" target="_blank" rel="noopener">sheets.new</a>，取一個名字。不能用 Excel，也不能用上傳的 .xlsx 檔，裡面都沒有 Apps Script。</li>
        <li><b>貼上程式碼</b>：在試算表選「擴充功能 → Apps Script」，把原本的內容全部刪掉，貼上小教練的程式碼，再按 Ctrl＋S 儲存。
          <div class="btn-row"><button class="btn sm" data-act="gCopy">📋 複製程式碼</button><a class="btn plain sm" href="${GUIDE_CODE_PAGE}" target="_blank" rel="noopener">開啟程式碼</a></div></li>
        <li><b>設定密碼</b>：回到試算表重新整理，上方會多出「寫作教練」選單。點「② 設定教師密碼」，設 4 碼以上的密碼。
          <div class="g-tip">第一次點選單時 Google 會要求授權：選自己的帳號 →「進階」→「前往（不安全）」→「允許」，然後再點一次選單。</div></li>
        <li><b>設定 AI 金鑰（選用）</b>：點「① 設定 AI 金鑰」貼上。金鑰只存在你的 Apps Script 裡，學生看不到。想省錢，可以在「（選用）指定 AI 模型」輸入 <code>claude-haiku-5-5</code>。</li>
        <li><b>部署</b>：回到 Apps Script，右上角「部署 → 新增部署作業」，齒輪選「網頁應用程式」。執行身分選「我」，誰可以存取選「所有人」，按「部署」後複製網址（結尾是 <code>/exec</code>）。</li>
        <li><b>連線</b>：把網址貼到這一頁最上面的「後端網址」，按「連線」，再輸入教師密碼。</li>
      </ol>
      <h3>遇到問題</h3>
      <ul>
        <li><b>找不到「Apps Script」</b>：開到的是 Excel 檔，請從 sheets.new 重新建一份。</li>
        <li><b>沒有「所有人」可以選</b>：學校帳號有限制，請改用個人 Gmail 重做一次。</li>
        <li><b>學生看到「連不上老師的後端」</b>：檢查存取權是不是「所有人」、網址結尾是不是 <code>/exec</code>。</li>
        <li><b>程式碼有更新</b>：貼上新的程式碼並儲存，再到「部署 → 管理部署作業 → 鉛筆圖示」，版本選「新版本」後部署。網址不會變，學生連結不用重發。</li>
        <li><b>換一個班</b>：新增一份試算表，把上面的步驟再做一次。</li>
      </ul>`;
  },

  useHTML() {
    return `<h3>上課前</h3>
      <ol>
        <li><b>決定要不要用 AI</b>：用「🤖 AI」卡片的開關，按下去就會儲存。關閉後不會呼叫 AI，也不會計費，寫作室改由內建規則提問。</li>
        <li><b>設定班級和題目</b>：在「班級與題目設定」填班級名稱、年段、座號人數，從題庫加入或自己出題，最後按「儲存設定」。沒有指派題目時，學生會看到題庫裡這個年段的題目。</li>
        <li><b>決定要不要每站審核</b>：勾選「老師審核」，學生每一站都要等你同意才能往下走。不勾選，學生就能自己一路寫完。</li>
        <li><b>讓學生進入</b>：連線後，最上面會自動產生「學生 QR code」。按「🔍 放大給全班掃」投影出來，學生用平板的相機掃描就能進入；按「⬇ 下載圖片」可以印出來或貼到簡報。也可以複製「學生連結」，貼到 Google Classroom。</li>
      </ol>
      <h3>上課中</h3>
      <ol>
        <li><b>學生寫作</b>：學生選座號和題目，依序完成 ① 題目分析、② 文體選擇、③ 文章架構、④ 作文。每一站都先自己想，再看需不需要請小教練幫忙。</li>
        <li><b>老師審核</b>：學生送出後會排在「📮 等老師審核」。按「審核」看內容，給星星和意見，再選「✅ 同意」或「🔁 請學生再修改」。請學生修改時一定要寫意見。</li>
        <li><b>看最新狀況</b>：按「↻ 重新整理」。學生那邊可以按「🔄 看看老師看完了沒」。</li>
      </ol>
      <h3>下課後</h3>
      <ul>
        <li><b>看歷程</b>：「📊 寫作歷程分析」有每一站花的時間、教學提醒和需要關心的同學。在「全班寫作進度」按「查看」，可以看一位學生的完整紀錄。</li>
        <li><b>作品牆</b>：在「全班寫作進度」按「☆ 放上去」，已繳交的作文就會出現在班級作品牆，同學可以送貼紙。</li>
        <li><b>匯出</b>：「📄 匯出全班作文（Word）」和「⬇ 下載歷程資料（CSV）」。原始資料都在你的試算表。</li>
      </ul>
      <h3>請留意</h3>
      <ul>
        <li>學生只用座號。請提醒學生，作文裡不要寫自己或同學的全名、地址和電話。AI 開啟時，學生寫的內容會送到 AI 供應商處理。</li>
        <li>改了 AI 開關或班級設定後，已經打開網頁的學生要重新整理才會生效。</li>
        <li>學生連結可以給全班，教師密碼不要給學生。</li>
        <li>想先練習，可以在示範模式按「載入示範班級資料」，裡面是 28 位虛構學生的紀錄。</li>
      </ul>`;
  },

  async copyCode() {
    try {
      const r = await fetch('backend/Code.gs', { cache: 'no-cache' }), t = r.ok ? await r.text() : '';
      if (!t.includes("APP_ID = 'writing-coach'")) throw new Error('讀不到程式碼');
      await navigator.clipboard.writeText(t);
      toast('✅ 已複製程式碼，到 Apps Script 貼上就好', 4000);
    } catch (e) { toast('⚠ 沒辦法自動複製，請按「開啟程式碼」自己複製', 5000); }
  },
};

// 記住展開或收起（鍵盤操作 summary 也會觸發 click）；此時 open 還是點之前的狀態
document.addEventListener('click', e => {
  const sm = e.target.closest('summary'), d = sm && sm.parentElement;
  if (d && d.dataset.guide) LS.set('wc_guide', Object.assign(LS.get('wc_guide', {}), { [d.dataset.guide]: !d.open }));
});
