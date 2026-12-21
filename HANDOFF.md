# 交接筆記 (HANDOFF)

> 收工時 Claude 更新這裡；開工時 Claude 先讀這裡。跟程式碼一起 git 同步。

## 最後更新
- 時間：2026-12-21
- 機器：桌機（Desktop\claude code\writing-coach）
- 版本：v1.00（首版）
- 線上版：https://calvincat-ship-it.github.io/writing-coach/ （GitHub Pages，main 分支根目錄；repo calvincat-ship-it/writing-coach，公開）

## 緣起
- 用於碩士課程「資訊科技於學校管理之研究」期末報告（2026-12-22）。參考一位同學給高職生用的《技職寫作小幫手》（Google Sites 嵌入單一 HTML、無後端、假資料儀表板），改成國小中高年級版。
- 使用者指定：文體照國小課綱、刪除「科系」選項（國小作文由導師教）、真的接 AI 且金鑰由老師提供、真的收回全班作文與寫作紀錄、三環節各分「自己想／AI 評論（可略過）／AI 分析」、寫作室採「AI 依架構提問 → 學生回答 → AI 引導擴寫 → AI 覺得夠了提醒送稿紙」。
- 報告簡報另存 NAS：`02_其他資料\研究所作業\資訊科技於學校管理之研究\期末報告_寫作引導小教練\`。

## 目前狀態
- 學生端：開始頁（座號＋題目）、①題目分析（點字圈關鍵詞）、②文體選擇（課綱文體卡＋應用文子類）、③文章架構（依文體段落規劃）、④寫作室（逐段提問擴寫、代寫攔截、提示鈕、整理成段送稿紙、稿紙可回段落再擴寫、AI 回饋、繳交、下載）、⑤完成頁。
- 老師專區（`#teacher`）：連線後端、教師密碼、班級與題目設定、全班概況與進度表、單一學生詳細紀錄。
- 後端 `Code.gs`：以 node 模擬 Google 服務跑過 21 項檢查（設定、密碼鎖、存檔更新、AI 請求格式、拒答、Gemini 備援、限流）全過。
- **尚未用真的金鑰實測 AI**（需老師部署 Apps Script 並貼金鑰後才能測）。
- 2026-12-21 已推上 GitHub 並開 Pages，線上版首頁確認可開（示範模式）。報告簡報首頁與結語的 QR code 指向線上版。

## 換機（筆電第一次接手）
- 筆電原本沒有這個 repo，sync-start 只會 pull 已存在的 repo，所以第一次要先 clone：
  `cd "$env:USERPROFILE\Desktop\claude code"; git clone https://github.com/calvincat-ship-it/writing-coach.git`
  之後就跟其他專案一樣由 sync-start／sync-end 同步。
- 本機預覽：repo 內有 `.claude/launch.json`（`writing-coach`，port 5178），在 Claude Code 開啟 repo 資料夾即可用；需要 node。
- 期末報告不在這個 repo，在 NAS（Synology Drive 自動同步），筆電路徑 `C:\Users\user\SynologyDrive\02_其他資料\研究所作業\資訊科技於學校管理之研究\期末報告_寫作引導小教練\`，看那裡的 HANDOFF.md。

## 下一步
- 使用者部署 Apps Script 並貼上金鑰後，實測各環節的 AI 回應品質（尤其寫作室的 ready 判斷與不代寫）。
- 視實測結果調整提示詞。

## 待決問題
- 無。
