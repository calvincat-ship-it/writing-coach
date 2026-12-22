# 寫作引導小教練 — 專案規則

國小中、高年級作文引導網頁。學生依「題目分析 → 文體選擇 → 文章架構 → 寫作室」完成作文；每個環節都分「學生自己想 → AI 評論（可略過）→ AI 分析」。前端放 GitHub Pages，後端是老師自己 Google 試算表裡的 Apps Script（存 AI 金鑰、收作品與歷程）。沒有後端網址時是離線示範模式。

## 檔案
- `index.html`、`style.css`、`js/data.js`（課綱文體、段落架構、題庫）、`js/kid.js`（國小版視覺元件：小教練鉛筆角色 SVG、各站圖示顏色、句型提示 STARTERS、擴寫靈感 IDEAS、故事山／漢堡段落圖、彩帶；在 app.js 之前載入）、`js/revise.js`（寫完後的「自己檢查一下」修改檢核表與修改前後對照）、`js/review.js`（老師審核：學生每一站送老師、老師評分意見、同意才能下一站；用送出次數 round 判斷待審，不靠時間）、`js/wall.js`（班級作品牆 `#wall` 與示範模式資料）、`js/insight.js`（老師專區「寫作歷程分析」、示範班級資料；在 app.js 之前載入）、`js/docx.js`（純前端 .docx 產生器：全班作文彙整、單一學生；在 app.js 之前載入）、`js/guide.js`（老師專區「使用說明」：如何部署、如何操作；改按鈕名稱或流程時，這裡和 `backend/部署說明.md` 要一起改；在 app.js 之前載入）、`js/qr.js`（QR code 產生器與老師專區的學生連結、QR；不可改用外部 QR 服務，後端網址會外流；在 app.js 之前載入）、`js/classdata.js`（設定區「換班與備份」：備份、重置、還原與示範模式版本；在 app.js 之前載入）、`js/app.js`（學生端、老師專區、離線示範引擎、有效操作時間記錄）
- `tests/gs_review_test.js`：以 node 模擬試算表測後端老師審核與班級設定（`node tests/gs_review_test.js backend/Code.gs`）
- `tests/gs_wall_test.js`：以 node 模擬 Google 服務測後端作品牆（`node tests/gs_wall_test.js backend/Code.gs`）
- `tests/gs_class_test.js`：以 node 模擬試算表測換班的備份、重置、還原（`node tests/gs_class_test.js backend/Code.gs`）
- `tests/ai_eval.mjs`：真 AI 實測腳本（需老師部署後端；每次呼叫都會產生 AI 費用，目前暫停使用）
- `backend/Code.gs`（Apps Script 後端：選單、doPost、AI 呼叫、提示詞）、`backend/部署說明.md`
- `serve.js`：本機預覽（port 5178，根目錄 `.claude/launch.json` 的 `writing-coach`）

## 開發原則
- 學生端畫面加 `#app.kid`（國小版樣式都寫在 style.css 最後一段 `.kid` 底下）；老師專區不加，維持原樣。句型提示不算學生自己的字（`ownChars`）。
- **提示詞只放後端**（`Code.gs` 的 `TASKS`），前端只送 `{task, data}`；新增 AI 環節時，前端 `Offline.ai` 也要補一份規則版，示範模式才不會壞。
- **呼叫 AI 前一律先看 `aiOff()`**：老師關閉 AI 或沒有金鑰時，不可呼叫後端 `ai`，改用 `Offline.ai` 或隱藏按鈕（`askAI` 已處理）。
- **AI 不代寫**：提示詞禁止產生可照抄的句子；前端 `CHEAT_WORDS` 攔截代寫要求並計數。
- **老師專區分五區**（`Teacher.ZONES`，網址 `#teacher/settings` 等）：首頁（登入前唯一看得到的）、設定、審核、分析監控、作品。新功能放進對應的區，不要再堆在同一頁。換區只重畫、不重新登入，設定區未儲存的修改會保留。
- **自動更新**（`Teacher.tick()`）：只有審核區、分析監控區每 30 秒讀一次；視窗開著、正在選題目、網頁在背景時不讀也不重畫。讀取用 `seq` 擋掉過期的回應；密碼錯誤就停（`autoStop`），不可重試，否則後端 `checkPin_` 會鎖住 10 分鐘。
- **審核編號 n**：1～4＝四站，41 起＝寫作室第 1 段起（`gateKeys(st)` 列出全部，`gateName(n)` 取名稱）。每一段審核要後端 `BACKEND_VER >= PARA_VER`，舊後端自動退回整篇才審。送出一律用 `sendGate()`，次數才會比之前的審核多。
- **班級代號 epoch**（`試算表代號:第幾次換班`，後端 `epoch_()`）：每次重置換新。學生草稿的 localStorage 鍵含代號（一律用 `stateKey()`），後端 `save`／`ai` 用 `checkEpoch_` 擋下前一班；新增會寫入學生資料的動作時也要檢查。寫進儲存格的學生文字用 `text_()`，避免「=」開頭變成公式。
- **學生只用座號**，不收姓名。測試資料不可含真實學生或老師姓名。
- 文體與課綱代碼以教育部（2018）《十二年國民基本教育課程綱要 國民中小學暨普通型高級中等學校 語文領域－國語文》原文為準：議論文本第三學習階段才加入，中年級不提供。
- Claude 預設模型 `claude-opus-5-5`（老師可在試算表選單改 `claude-haiku-5-5` 省錢）；呼叫格式見 `callClaude_`（`output_config.format` json_schema、不送 thinking／temperature、opus-5／sonnet-5-5／fable-5 開 `fallbacks:'default'`）。
- 改 `Code.gs` 後，老師端要「管理部署作業 → 新版本」才會生效。

## 版本規則
- 版本號 `vNN.MM`（`js/app.js` 的 `APP_VERSION`，`index.html` 的 `?v=` 快取參數一起改；`Code.gs` 的 `BACKEND_VER` 有升時，`js/app.js` 的 `BACKEND_LATEST` 也要改，老師專區首頁會顯示兩者）。小改直接 bump minor；大改先與使用者確認。

## 自動推送
每次「驗證通過」的變更後，立即 `git add -A && git commit && git push`，不需再次確認。

## 跨裝置交接 (HANDOFF)
本專案在兩台機器（筆電 / 桌機，同帳號）之間接續開發。
- **開工**（使用者說「開工」時）：先自動執行 `& "$env:USERPROFILE\claude-sync\_cross-device\sync-start.ps1"`（git pull 拉下另一台最新程式碼＋全域記憶），再讀根目錄 `HANDOFF.md`，掌握上一台做到哪、下一步、待決問題。
- **收工**（使用者說「收工」時）依序：
  1. **更新 memory**：先**列出**本次 session 值得長期記住的項目（架構變動、決策、新版本、踩雷點）給使用者**確認後再寫入**對應記憶檔（`~/.claude/.../memory/`，即 claude-sync repo），必要時更新 `MEMORY.md` 索引；沒有值得記的就明說「本次無新記憶」並跳過。
  2. **更新 `HANDOFF.md`**（最後更新時間/機器、做到哪、下一步、待決問題）。
  3. **自動執行** `& "$env:USERPROFILE\claude-sync\_cross-device\sync-end.ps1"`（commit + push 所有專案與全域記憶，含未完成 WIP）。

  此為使用者預先授權的固定流程，不需再逐次確認。
