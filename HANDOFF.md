# 交接筆記 (HANDOFF)

> 收工時 Claude 更新這裡；開工時 Claude 先讀這裡。跟程式碼一起 git 同步。

## 最後更新
- 時間：2026-12-22 上午
- 機器：桌機
- 版本：**v1.54**（v1.51～v1.54 都是 12-22 在桌機本機 commit；使用者說**先不推上線**，線上仍是 v1.50，推之前要再問；換機前沒推的話另一台會看不到）
- 線上版：https://calvincat-ship-it.github.io/writing-coach/ （main 分支根目錄；repo calvincat-ship-it/writing-coach，公開）

## 緣起
- 用於碩士課程「資訊科技於學校管理之研究」期末報告（2026-12-22）。參考一位同學給高職生用的《技職寫作小幫手》，改成國小中高年級版。
- 報告簡報在 NAS：`02_其他資料\研究所作業\資訊科技於學校管理之研究\期末報告_寫作引導小教練\`（已依 v1.50 重寫為 27 頁，看那裡的 HANDOFF.md）。

## 版本沿革（12-21 一天內）
- v1.00 首版（桌機）：四環節＋Apps Script 後端（Claude／Gemini）＋示範模式。
- v1.10 老師專區「寫作歷程分析」：有效操作時間（兩次操作間隔 ≤2 分鐘才計入）、進度分布、各站平均時間、教學提醒、需要關心的同學、熱圖、CSV；示範班級 28 人。
- v1.20 匯出全班作文 Word（`js/docx.js` 純前端產生）。
- v1.30 國小版介面（`js/kid.js`；學生端 `#app.kid`，樣式在 style.css 最後的 `.kid` 段；老師專區不變）。
- v1.40 🔊 朗讀（speechSynthesis）、🎤 語音輸入（SpeechRecognition）、🔍 自己檢查一下（`js/revise.js`）、📚 班級作品牆（`js/wall.js`，`#wall`）。
- v1.50 老師審核（`js/review.js`）：學生每站「📮 送給老師看」，老師給 ⭐1～5＋意見，同意才前進；以送出次數 round 判斷待審。班級設定可開關「老師審核」「AI 小教練」。
- v1.51 連上後端但沒有設定 AI 金鑰時（`noKey()`）：寫作室改用 `Offline.ai` 的內建規則提問，不呼叫後端 AI；「🌟 請小教練看作文」不顯示。已用真的 `Code.gs` 跑在模擬 Google 服務上，從第一站走到交作文（AI 呼叫 0 次），有金鑰與示範模式的行為不變。
- v1.52 老師專區最上面加 AI 總開關（`Teacher.aiCard`、`tAi`，按下即存，沿用設定裡的 `aiCoach`，`Code.gs` 不用改），取代班級設定裡的小勾選框。`noKey()` 改成 `aiOff()`：老師關閉 AI 或沒有金鑰，全站都不呼叫 AI。v1.50 的勾選框只關前三站，寫作室與看作文仍會呼叫 AI。開關只在前端判斷，已開著的學生頁面要重新整理才生效。
- v1.53 老師專區加「📘 使用說明」（`js/guide.js`）：整區可折疊，分「如何部署」「如何操作」，登入前就看得到；展開狀態存 `wc_guide`。「📋 複製程式碼」直接讀網站上的 `backend/Code.gs`。
- v1.54 老師專區依學生連結自動產生 QR code（`js/qr.js`）：小圖、「🔍 放大給全班掃」、「⬇ 下載圖片」。QR 在瀏覽器裡產生，不呼叫外部網站；已用 segno 逐格比對、zxing-cpp 實際解碼（版本 1～40 全過）。本機預覽時學生連結與 QR 會指向線上版。還沒用真的平板掃過。

## 目前狀態
- **老師 12-22 已部署後端並設定 AI 金鑰**（真的 AI 品質、費用與試算表寫入都還沒有實測回報）。
- 測試一律不呼叫真的 AI：使用者 12-21 決定報告不花太多錢、AI 先不接（費用粗估：Opus 5.5 全班一篇約 11～28 美元；Haiku 5.5 不到 1 美元）。`tests/ai_eval.mjs` 是真 AI 實測腳本（每次呼叫都會花費，使用前要先徵得同意）。
- 後端 `Code.gs` 有作品牆（wall／t_wall／sticker）與老師審核（status／t_reviews／t_review、「老師審核」工作表），只用 node 模擬測過：`node tests/gs_wall_test.js backend/Code.gs`、`node tests/gs_review_test.js backend/Code.gs`（全過）。**老師 12-22 已部署，審核與作品牆尚未在真的 Google 環境測過。**
- 示範模式（無後端）全部功能在瀏覽器測過，桌機與手機寬度皆可。

## 換機
- 第一次接手要先 clone：`cd "$env:USERPROFILE\Desktop\claude code"; git clone https://github.com/calvincat-ship-it/writing-coach.git`（筆電 12-21 已 clone）。
- 本機預覽：repo 內 `.claude/launch.json`（`writing-coach`，port 5178），或 `node serve.js`；需要 node。

## 下一步
- 後端已部署（`Code.gs` 內容從 v1.50 起沒有變，不用重貼）。接著要在真的後端實測：AI 開關、老師審核、作品牆。
- 若要接 AI：先用 Haiku 5.5 實測品質與費用（徵得同意），再考慮「AI 先初審、老師一鍵確認」以減輕審核負擔（28 人 × 4 站 ≈ 112 次／篇）。

## 待決問題
- 無。
