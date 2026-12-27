# ph-pagibig-loan 知識庫

## 🎯 願景、憲法與真人原話
- **產品定位**：菲律賓 Pag-IBIG Fund（HDMF）房貸按重定價期間試算 + MP2 五年免稅複利股息試算，屬 **(A) 類硬法規地區限定 App**（`data-region="PH"`）。
- **真人最高原則（2026-12-27）**：「真人比評審團更貴。減少真人的介入」——出廠前必在 AI 內部完成「硬防線全綠 ⇄ 獨立唯讀評審團 2.1 雙端截圖打分（≥ 90 分且零 P0/P1）」閉環。

## 💡 給人看的技術真相與決策依據
- **為何用整數分（Centavos）計算**：Philippine Peso 有 centavos（1 PHP = 100 centavos），月付與年度攤還表若直接浮點相加易產生尾差，因此全引擎於 `calc.js` 統一採整數分，最後一期自動校正餘額至 0，確保 `sum(principal) === loanCentavos` 與 `totalPrincipal + totalDividend === totalValue` 精確守恆。
- **為何 MP2 月存採 6.5 個月權重（ADB）**：Pag-IBIG MP2 依每月實際在戶月份按比例配息（月初／截止日前入帳全年 12 期為 `(12+11+...+1)/12 = 6.5` 個月平均餘額），並非對全年新存入總額乘滿 1 年，如此較貼近實際配息節奏。
- **為何 Beta 期採單語 `[en]` 並隱藏 `#language`**：依 `languages.md` 與 `R127`，菲律賓官方與金融文件通用英文，Beta 期單語豁免可省維護成本且確保手機 `390×844` 頂列保持單行 ≤ 56px；轉正式版前再補齊 18 語系 UI。

## ⭐ 核心決策與踩坑解法
- `LAW_META` 設 `reviewDue: '2027-03-31'`（配合每年 Q1 Pag-IBIG 公布前年度 MP2 股息率週期），並以 `Date.UTC()` 比對逾期後顯示黃條而不封鎖試算（R130）。
- 全域 `[hidden] { display: none !important; }`（不鎖在 `@media screen` 內），避免 `@media print` 印出隱藏中的表單面板或警示橫幅；另在 `@media screen and (max-width: 959px)` 以 `.panel:not(.is-active)` 切換手機 3 分頁，防止 `.card { display: grid }` 覆蓋 `.panel` 顯隱。
- 單欄 Grid 全面加 `grid-template-columns: minmax(0, 1fr)`、`<input size="1">` 與 `min-width: 0`（R170），防止數字輸入框撐破手機版面；`#toast` 改錨定頂部安全區並設 `#undoBtn` 44×44px（R137/R099）。

## 📥 近期收件區
- 2026-12-27：v001 · Beta 通過硬防線（`verify.mjs` 21/21、`stability-lint --strict` 0 err/0 warn、`stability-smoke` 8/8）與評審團 2.1 第二輪複驗（**94/100**，零 P0/P1），完成本機 commit 與登記，待 GH 發布員統一建倉與上架。
